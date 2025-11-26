from collections import deque
import json
from FindTemp import find_temp_flie


def trace_up_down_stream(event_information, target_node):
    with open('./data/topology_mini_pro.json', 'r') as file:
        topology_data = json.load(file)  # 读取并解析 JSON 文件

    flie_name = find_temp_flie(event_information)
    if flie_name:
        with open(f'./data/resim/{flie_name}.json', 'r') as file:
            event_data = json.load(file)
    else:
        with open(f'./data/riskevents/{event_information["event_name"]}.json', 'r') as file:
            event_data = json.load(file)
    
    results = {
        "nodes": {},
        "links": {},
        "subcatchments": {}
    }
    flow_benchmark = 0.125

    links = topology_data["links"]
    nodes = topology_data["nodes"]
    subs = topology_data["subcatchments"]

    risk_time_idxs = [
        i for i, v in enumerate(event_data["nodes"][target_node]["depth"]["value"])
        if v >= 0.98 * nodes[target_node]["depth"]
    ]

    # 记录下游的相关节点
    down_queue = deque([target_node])
    # 记录最深的节点
    depths = {target_node: 0}
    # 初始化最深节点和最大深度
    deepest_nodes = [target_node]
    max_depth = 0

    while down_queue:
        current_node = down_queue.popleft()
        current_depth = depths[current_node]
        for link in nodes[current_node]["out_link"]:
            flow = sum(event_data["links"][link]["flow"]["value"][i] for i in risk_time_idxs) / len(risk_time_idxs)
            next_node = links[link]["to_node"]

            if next_node not in depths and flow < 0:
                # 设置下一个节点的深度
                depths[next_node] = current_depth + 1
                down_queue.append(next_node)

                if depths[next_node] > max_depth:
                    max_depth = depths[next_node]
                    deepest_nodes = [next_node]
                elif depths[next_node] == max_depth:
                    deepest_nodes.append(next_node)

    queue = deque([deepest_nodes[0]])
    arrive_target_node = False
    visited_node = set()
    visited_link = set()

    while queue:
        current_node = queue.popleft()
        if current_node in visited_node:
            continue

        visited_node.add(current_node)
        if current_node == target_node:
            arrive_target_node = True

        current_total_inflow = 0
        current_total_outflow = 0
        current_total_lateral_inflow = 0
        current_total_link_inflow = 0
        k_outflow = 1
        k_inflow = 1

        for idx in risk_time_idxs:
            current_total_inflow += event_data["nodes"][current_node]["lateral_inflow"]["value"][idx]
            current_total_lateral_inflow += event_data["nodes"][current_node]["lateral_inflow"]["value"][idx]

        # in_link
        for link in nodes[current_node]["in_link"]:
            flow = sum(event_data["links"][link]["flow"]["value"][i] for i in risk_time_idxs)
            previous_node = links[link]["from_node"]
            if flow >= 0:
                if not (len(nodes[previous_node]["in_link"]) == 0 and len(nodes[previous_node]["subcatchment"]) == 0):
                    current_total_inflow += flow
            else:
                if link in results["links"]:
                    r = (results["links"][link]["flow_value"] * flow_benchmark * len(risk_time_idxs)) / flow
                    k_outflow = max(r, 1)
                current_total_outflow -= flow

        # out_link
        for link in nodes[current_node]["out_link"]:
            flow = sum(event_data["links"][link]["flow"]["value"][i] for i in risk_time_idxs)
            if flow > 0:
                if link in results["links"]:
                    r = (results["links"][link]["flow_value"] * flow_benchmark * len(risk_time_idxs)) / flow
                    k_outflow = max(r, 1)
                current_total_outflow += flow
            else:
                current_total_inflow -= flow

        current_total_link_inflow = current_total_inflow - current_total_lateral_inflow

        current_total_inflow /= len(risk_time_idxs)
        current_total_lateral_inflow /= len(risk_time_idxs)
        current_total_link_inflow /= len(risk_time_idxs)
        current_total_outflow /= len(risk_time_idxs)

        k_current_total_outflow = k_outflow * current_total_outflow
        k_current_total_inflow = current_total_inflow

        if k_current_total_inflow < k_current_total_outflow and current_total_inflow != 0:
            k_inflow = k_current_total_outflow / k_current_total_inflow
            k_current_total_inflow = k_current_total_outflow

        total_outflow_value = k_current_total_outflow / flow_benchmark
        total_inflow_value = k_current_total_inflow / flow_benchmark

        results["nodes"][current_node] = {
            "total_inflow_value": total_inflow_value,
            "total_outflow_value": total_outflow_value,
            "lon_lat": nodes[current_node]["lon_lat"]
        }

        # subcatchments
        total_runoff = 0
        for sub in nodes[current_node]["subcatchment"]:
            for idx in risk_time_idxs:
                total_runoff += event_data["subs"][sub]["runoff"]["value"][idx]

        for sub in nodes[current_node]["subcatchment"]:
            runoff = sum(event_data["subs"][sub]["runoff"]["value"][i] for i in risk_time_idxs)
            results["subcatchments"][sub] = {
                "outlet": current_node,
                "flow_value": (runoff / total_runoff) * ((k_inflow * current_total_lateral_inflow) / flow_benchmark) if total_runoff != 0 else 0,
                "lon_lat": subs[sub]["lon_lat"]
            }

        # 遍历上游link
        for link in nodes[current_node]["in_link"]:
            if link in visited_link:
                continue
            visited_link.add(link)

            flow = sum(event_data["links"][link]["flow"]["value"][i] for i in risk_time_idxs) / len(risk_time_idxs)
            flow_value = flow / flow_benchmark
            previous_node = links[link]["from_node"]

            if len(nodes[previous_node]["in_link"]) == 0 and len(nodes[previous_node]["subcatchment"]) == 0:
                visited_node.add(previous_node)
                # visited_link.add(link)
            else:
                flow_value *= k_inflow if flow >= 0 else k_outflow
                results["links"][link] = {
                    "flow_value": flow_value,
                    "from_node": previous_node,
                    "to_node": current_node
                }

                if arrive_target_node and flow < 0:
                    results["nodes"][previous_node] = {
                        "lon_lat": nodes[previous_node]["lon_lat"]
                    }
                else:
                    queue.append(previous_node)

        # 遍历下游link
        if current_node not in deepest_nodes:
            for link in nodes[current_node]["out_link"]:
                if link in visited_link:
                    continue
                visited_link.add(link)

                flow = sum(event_data["links"][link]["flow"]["value"][i] for i in risk_time_idxs) / len(risk_time_idxs)
                flow_value = (flow / flow_benchmark) * (k_inflow if flow < 0 else k_outflow)
                next_node = links[link]["to_node"]

                results["links"][link] = {
                    "flow_value": flow_value,
                    "from_node": current_node,
                    "to_node": next_node
                }
                queue.append(next_node)
        else:
            for link in nodes[current_node]["out_link"]:
                flow = sum(event_data["links"][link]["flow"]["value"][i] for i in risk_time_idxs) / len(risk_time_idxs)
                flow_value = (flow / flow_benchmark) * (k_inflow if flow < 0 else k_outflow)
                next_node = links[link]["to_node"]

                results["nodes"][next_node] = {
                    "lon_lat": nodes[next_node]["lon_lat"]
                }
                results["links"][link] = {
                    "flow_value": flow_value,
                    "from_node": current_node,
                    "to_node": next_node
                }

    return results


# # 前端传过来的event_information格式
# event_information = {
#     "event_name": "event139",
#     "changedInfo": []
# }

# results = trace_up_down_stream(event_information, "G60R303")
# print(results)

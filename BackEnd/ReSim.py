from pyswmm import Simulation, Subcatchments, Links, Nodes
from collections import defaultdict
import json
import pandas as pd
import time
from datetime import datetime


risk_events = {
    'event81': ['2011-06-08T15:45:00', '2011-06-09T06:23:00'],
    'event93': ['2011-06-22T18:42:00', '2011-06-22T21:50:00'],
    'event94': ['2011-06-29T21:59:00', '2011-06-30T10:13:00'],
    'event100': ['2011-07-08T04:50:00', '2011-07-08T09:54:00'],
    'event106': ['2011-07-14T03:56:00', '2011-07-14T11:05:00'],
    'event139': ['2011-08-14T12:14:00', '2011-08-14T21:00:00'],
    'event174': ['2011-09-04T16:09:00', '2011-09-04T20:17:00'],
    'event175': ['2011-09-04T22:11:00', '2011-09-05T02:24:00'],
    'event210': ['2011-10-06T07:09:00', '2011-10-06T10:56:00'],
    'event257': ['2011-12-08T15:43:00', '2011-12-08T23:45:00'],
}

def doSim(input_file):
    with Simulation(input_file) as sim:
        # 存储每个时间步的subcatchments的径流量和links的流量
        results = defaultdict(lambda: defaultdict(lambda: defaultdict(lambda: defaultdict(float))))

        # 初始化感兴趣的对象
        subcatchments = {sub.subcatchmentid: sub for sub in Subcatchments(sim)}
        nodes = {node.nodeid: node for node in Nodes(sim)}
        links = {link.linkid: link for link in Links(sim)}

        first_step = True
        for step in sim:

            # 加载subcatchments以及links对象
            if first_step: 
                start_time = sim.start_time
                first_step = False

            end_time = sim.current_time

            if (end_time - start_time).total_seconds() >= 300:
                current_time = f"{sim.current_time.year}-{sim.current_time.month}-{sim.current_time.day}-{sim.current_time.hour}-{sim.current_time.minute}"
                results[current_time] = {"subcatchments": {}, "nodes": {}, "links": {}}

                # 更新感兴趣对象的数据
                for sub_id, subcatchment in subcatchments.items():
                    results[current_time]["subcatchments"][sub_id] = {"runoff": subcatchment.runoff}

                for node_id, node in nodes.items():
                    results[current_time]["nodes"][node_id] = {
                        "depth": node.depth,
                        "lateral_inflow": node.lateral_inflow,
                        "total_inflow": node.total_inflow,
                        "total_outflow": node.total_outflow
                    }

                for link_id, link in links.items():
                    results[current_time]["links"][link_id] = {
                        "depth": link.depth,
                        "flow": link.flow
                    }
                start_time = end_time
        return results


def findLinkName(from_node):
    with open('./data/topology_mini_pro.json', 'r', encoding='utf-8') as file:
        topology_data = json.load(file)
            
    outlet = topology_data["nodes"][from_node]
    for key,value in topology_data["links"].items():
        if value["from_node"] == from_node and value["to_node"] == outlet:
            return key
        
    return None

def changeInpFile(inp_file_path, eventName, changedInfo):
    with open(f"{inp_file_path}", "r") as file:
        lines = file.readlines()

    # 修改日期和时间
    start_datetime = datetime.fromisoformat(risk_events[eventName][0])
    end_datetime = datetime.fromisoformat(risk_events[eventName][1])

    # 格式化日期和时间
    start_date = start_datetime.strftime('%m/%d/%Y')
    start_time = start_datetime.strftime('%H:%M:%S')
    end_date = end_datetime.strftime('%m/%d/%Y')
    end_time = end_datetime.strftime('%H:%M:%S')

    cnt = 0

    for j in range(len(lines)):
            if lines[j].startswith('START_DATE'):
                lines[j] = f"START_DATE           {start_date}\n"
                cnt += 1
            elif lines[j].startswith('START_TIME'):
                lines[j] = f"START_TIME           {start_time}\n"
                cnt += 1
            elif lines[j].startswith('REPORT_START_DATE'):
                lines[j] = f"REPORT_START_DATE    {start_date}\n"
                cnt += 1
            elif lines[j].startswith('REPORT_START_TIME'):
                lines[j] = f"REPORT_START_TIME    {start_time}\n"
                cnt += 1            
            elif lines[j].startswith('END_DATE'):
                lines[j] = f"END_DATE             {end_date}\n"
                cnt += 1
            elif lines[j].startswith('END_TIME'):
                lines[j] = f"END_TIME             {end_time}\n"
                cnt += 1
            if cnt == 6:
                break

    for item in changedInfo:
        type, name, attribute, changeValue = item

        if type == "Subcatchment" or type == "Imperviousness":
            in_subcatchments = False
            for i, line in enumerate(lines):
                if line.strip() == '[SUBCATCHMENTS]':
                    in_subcatchments = True
                    continue  # 跳过这一行，开始处理后续内容

                # 查找 [SUBCATCHMENTS] 结束标记
                if in_subcatchments and line.startswith('['):
                    break  # 如果遇到新的部分（如 [SUBAREAS]），退出

                # 如果在 [SUBCATCHMENTS] 部分并且找到目标行，修改其 Outlet
                if in_subcatchments:
                    parts = line.split()
                    if len(parts) > 3 and parts[0] == name:  # 确保该行是目标行
                        if attribute == "current_outlet":
                            # 修改该行的 Outlet
                            parts[2] = changeValue
                        if attribute == "current_imperviousness":
                            # 修改该行的不透水率
                            parts[4] = str(changeValue)
                        lines[i] = ' '.join(parts) + '\n'  # 更新该行

        elif type == "Conduit" or "Pump" or "Orifice" or "Weir":
            in_xsections = False
            for i, line in enumerate(lines):
                if line.strip() == '[XSECTIONS]':
                    in_xsections = True
                    continue

                if in_xsections and line.startswith('['):
                    break

                if in_xsections:
                    parts = line.split()
                    if len(parts) > 3 and parts[0] == name:
                        parts[2] = str(changeValue)
                        lines[i] = ' '.join(parts) + '\n'

        elif type == "Junction":
            in_junctions = False
            for i, line in enumerate(lines):
                if line.strip() == '[CONDUITS]':
                    in_junctions = True
                    continue

                if in_junctions and line.startswith('['):
                    break

                if in_junctions:
                    parts = line.split()
                    link_name = findLinkName(name)
                    if len(parts) > 3 and link_name is not None and parts[0] == link_name:
                        parts[0] = f"{name}_{changeValue}"
                        parts[2] = str(changeValue)
                        lines[i] = ' '.join(parts) + '\n'
            
            for i, line in enumerate(lines):
                if line.strip() == '[XSECTIONS]':
                    in_junctions = True
                    continue

                if in_junctions and line.startswith('['):
                    break

                if in_junctions:
                    parts = line.split()
                    link_name = findLinkName(name)
                    if len(parts) > 3 and link_name is not None and parts[0] == link_name:
                        parts[0] = f"{name}_{changeValue}"
                        lines[i] = ' '.join(parts) + '\n'
            
        elif type == "StorageUnit":
            in_storage = False
            for i, line in enumerate(lines):
                if line.strip() == '[STORAGE]':
                    in_storage = True
                    continue

                if in_storage and line.startswith('['):
                    break

                if in_storage:
                    parts = line.split()
                    if len(parts) > 3 and parts[0] == name:
                        parts[2] = str(changeValue)
                        lines[i] = ' '.join(parts) + '\n'

    with open(f"{inp_file_path}", "w") as file:
        file.writelines(lines)

def getItems(changedInfo):
    nodes = []
    links = []
    subs = []

    with open('./data/geojson_var.json', 'r', encoding='utf-8') as file:
        data = json.load(file)
        for node in data["nodes"]["features"]:
            nodes.append(node["properties"]["name"])
        for link in data["links"]["features"]:
            links.append(link["properties"]["name"])
        for sub in data["subcatchments"]["features"]:
            subs.append(sub["properties"]["name"])
    
    # print(len(nodes), len(links), len(subs))

    for item in changedInfo:
        if item[0] == "Junction":
            deletedLinkName = findLinkName(item[1])
            if deletedLinkName is not None:
                links.remove(deletedLinkName)
                addedLinkName = f"{item[1]}_{item[3]}"
                links.append(addedLinkName)

    # print(len(nodes), len(links), len(subs))
    return nodes, links, subs

def optimize_eventData(eventData, eventName, changedInfo): 
    time_series = []
    for current_time, time_data in eventData.items():
        time_series.append(datetime.strptime(current_time, "%Y-%m-%d-%H-%M").isoformat())

    nodes, links, subs = getItems(changedInfo)

    sub_results = {}
    for sub in subs:
        result = {
            "runoff": {
                "value": []
            }
        }
        for current_time, time_data in eventData.items():
            result["runoff"]["value"].append(time_data["subcatchments"][sub]["runoff"])
        result["runoff"]["max_value"] = max(result["runoff"]["value"])
        result["runoff"]["min_value"] = min(result["runoff"]["value"])
        sub_results[sub] = result

    link_results = {}
    for link in links:
        result = {
            "width": {
                "value": []
            },
            "flow": {
                "value": []
            }
        }
        for current_time, time_data in eventData.items():
            result["width"]["value"].append(time_data["links"][link]["depth"])
            result["flow"]["value"].append(time_data["links"][link]["flow"])
        result["width"]["max_value"] = max(result["width"]["value"])
        result["width"]["min_value"] = min(result["width"]["value"])
        result["flow"]["max_value"] = max(result["flow"]["value"])
        result["flow"]["min_value"] = min(result["flow"]["value"])
        link_results[link] = result

    node_results = {}
    for node in nodes:
        result = {
            "depth": {
                "value": []
            },
            "lateral_inflow": {
                "value": []
            },
            "total_inflow": {
                "value": []
            },
            "total_outflow": {
                "value": []
            },
        }
        for current_time, time_data in eventData.items():
            result["depth"]["value"].append(time_data["nodes"][node]["depth"])
            result["lateral_inflow"]["value"].append(time_data["nodes"][node]["lateral_inflow"])
            result["total_inflow"]["value"].append(time_data["nodes"][node]["total_inflow"])
            result["total_outflow"]["value"].append(time_data["nodes"][node]["total_outflow"])
        result["depth"]["max_value"] = max(result["depth"]["value"])
        result["depth"]["min_value"] = min(result["depth"]["value"])
        result["lateral_inflow"]["max_value"] = max(result["lateral_inflow"]["value"])
        result["lateral_inflow"]["min_value"] = min(result["lateral_inflow"]["value"])
        result["total_inflow"]["max_value"] = max(result["total_inflow"]["value"])
        result["total_inflow"]["min_value"] = min(result["total_inflow"]["value"])
        result["total_outflow"]["max_value"] = max(result["total_outflow"]["value"])
        result["total_outflow"]["min_value"] = min(result["total_outflow"]["value"])
        node_results[node] = result    


    # 遍历数据并提取日期和depth
    results = {
        "begin_end": risk_events[eventName],
        "time_series": time_series,
        "subs": sub_results,
        "links": link_results,
        "nodes": node_results
    }

    return results

def getRiskValue(event_data, changedInfo):
    with open('./data/topology_mini_pro.json', 'r', encoding='utf-8') as file:
        topology_data = json.load(file)

    # 根据changedInfo修改outlet以及depth
    for item in changedInfo:
        if item[0] == "Subcatchment" and item[2] == "current_outlet":
            topology_data["subcatchments"][item[1]]["outlet"] = item[3]
        if item[0] == "Conduit":
            topology_data["links"][item[1]]["width"] = item[3]
        if item[0] == "Junction":
            deletedLinkName = findLinkName(item[1])
            if deletedLinkName is not None:
                addedLinkName = f"{item[1]}_{item[3]}"
                topology_data["links"][addedLinkName] = topology_data["links"].pop(deletedLinkName)


    risk_results = {
        "nodes": {},
        "links": {},
        "subs": {}
    }

    time_count = len(event_data["time_series"])

    for link_name, link_value in event_data["links"].items():
        if link_name == "G60R303_G60R302_l1":
            riskValue = len([x for x in link_value["width"]["value"] if x >= 0.8 * float(topology_data["links"][link_name]["width"])])
            risk_results["links"][link_name] = riskValue / time_count
        elif topology_data["links"][link_name]["type"] == "Conduit":
            riskValue = len([x for x in link_value["width"]["value"] if x >= 0.9 * float(topology_data["links"][link_name]["width"])])
            risk_results["links"][link_name] = riskValue / time_count
    
    for node_name, node_value in event_data["nodes"].items():
        if topology_data["nodes"][node_name]["type"] == "Junction" or topology_data["nodes"][node_name]["type"] == "StorageUnit":
            riskValue = len([x for x in node_value["depth"]["value"] if x >= 0.98 * float(topology_data["nodes"][node_name]["depth"])])
            risk_results["nodes"][node_name] = riskValue / time_count

    for sub_name, sub_value in topology_data["subcatchments"].items():
        outlet = sub_value["outlet"]
        risk_results["subs"][sub_name] = risk_results["nodes"][outlet]

    return risk_results

def resetInf():
    origin_inf = './swmm/ChangeBellinge0.inp'
    with open(f"{origin_inf}", "r") as file:
        lines = file.readlines()

    with open("./swmm/ChangeBellinge.inp", "w") as file:
        file.writelines(lines)
    
def getAllSim(eventName, changedInfo):
    # 记录开始时间
    start_time = time.time()

    # 根据前端返回的修改内容修改文件
    inp_file_path = './swmm/ChangeBellinge.inp'
    changeInpFile(inp_file_path, eventName, changedInfo)
    eventData = doSim(inp_file_path)
    results = optimize_eventData(eventData, eventName, changedInfo)

    # 存储运行结果
    with open('./data/temp.json', 'r') as file:
        secret_key = json.load(file)

    new_key = f"resim{len(secret_key) + 1}"
    secret_key[new_key] = {"event_name": eventName, "changedInfo": changedInfo}
    with open('./data/temp.json', 'w') as file:
        json.dump(secret_key, file, indent=4)
    
    with open(f"./data/resim/{new_key}.json", "w") as json_file:
        json.dump(results, json_file, indent=4)

    risk_results = getRiskValue(results, changedInfo)
    # 记录结束时间
    end_time = time.time()
    elapsed_time = end_time - start_time  # 计算运行时间，单位为秒
    
    print(f"Function executed successfully in {elapsed_time:.2f} seconds!")
    resetInf()

    return results, risk_results

"""
./data/rain_combined_2011.csv lists all 280 rainfall events in 2011;
running this script batch-runs SWMM simulations for all listed events and saves the outputs to ./data/riskevents/.

Currently, ./data/riskevents/ only caches a few highest-risk events: ("event81", "event93", "event94", "event100", "event102", "event106", "event139", "event174", "event175", "event210", "event257");
if you need additional events, please run the script as needed.
"""

from pyswmm import Simulation, Subcatchments, Links, Nodes
from collections import defaultdict
import json
import pandas as pd
from datetime import datetime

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

def getItems():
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
    
    return nodes, links, subs


def extract_begin_end_pd(eventName: str):
    idx = int(eventName[5:])          # "event" 长度是 5

    df = pd.read_csv('./data/rain_combined_2011.csv')
    row = df.iloc[idx]

    start = pd.to_datetime(
        f"{row['START_DATE']} {row['START_TIME']}",
        format="%m/%d/%Y %H:%M:%S"
    )
    end = pd.to_datetime(
        f"{row['END_DATE']} {row['END_TIME']}",
        format="%m/%d/%Y %H:%M:%S"
    )

    return [start.strftime("%Y-%m-%dT%H:%M:%S"), end.strftime("%Y-%m-%dT%H:%M:%S")]


def optimize_eventData(eventData, eventName): 
    time_series = []
    for current_time, time_data in eventData.items():
        time_series.append(datetime.strptime(current_time, "%Y-%m-%d-%H-%M").isoformat())

    nodes, links, subs = getItems()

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
        "begin_end": extract_begin_end_pd(eventName),
        "time_series": time_series,
        "subs": sub_results,
        "links": link_results,
        "nodes": node_results
    }

    return results


def getOneSim(eventName):
    df = pd.read_csv('./data/rain_combined_2011.csv')
    idx = int(eventName[5:])          # "event" 长度是 5
    
    row = df.iloc[idx]
    start_date = row['START_DATE']
    start_time = row['START_TIME']
    report_start_date = row['REPORT_START_DATE']
    report_start_time = row['REPORT_START_TIME']
    end_date = row['END_DATE']
    end_time = row['END_TIME']

    # 打开 .inp 文件并修改指定位置的内容
    inp_file_path = './swmm/ChangeBellinge.inp'
    with open(inp_file_path, 'r') as file:
        lines = file.readlines()

    # 找到要修改的行并替换相应内容
    cnt = 0
    for j in range(len(lines)):
        if lines[j].startswith('START_DATE'):
            lines[j] = f"START_DATE           {start_date}\n"
            cnt += 1
        elif lines[j].startswith('START_TIME'):
            lines[j] = f"START_TIME           {start_time}\n"
            cnt += 1
        elif lines[j].startswith('REPORT_START_DATE'):
            lines[j] = f"REPORT_START_DATE    {report_start_date}\n"
            cnt += 1
        elif lines[j].startswith('REPORT_START_TIME'):
            lines[j] = f"REPORT_START_TIME    {report_start_time}\n"
            cnt += 1            
        elif lines[j].startswith('END_DATE'):
            lines[j] = f"END_DATE             {end_date}\n"
            cnt += 1
        elif lines[j].startswith('END_TIME'):
            lines[j] = f"END_TIME             {end_time}\n"
            cnt += 1
        if cnt == 6:
            break

    # 保存修改后的内容回到文件
    with open(inp_file_path, 'w') as file:
        file.writelines(lines)

    eventData = doSim(inp_file_path)
    results = optimize_eventData(eventData, eventName)


    with open(f"./data/riskevents/{eventName}.json", "w") as json_file:
        json.dump(results, json_file, indent=4)

    return results
    
def getAllSim():
    # 读取CSV文件
    df = pd.read_csv('./data/rain_combined_2011.csv')

    for i in range(len(df)):
        print(i)
        row = df.iloc[i]  
        start_date = row['START_DATE']
        start_time = row['START_TIME']
        report_start_date = row['REPORT_START_DATE']
        report_start_time = row['REPORT_START_TIME']
        end_date = row['END_DATE']
        end_time = row['END_TIME']

        # 打开 .inp 文件并修改指定位置的内容
        inp_file_path = './swmm/ChangeBellinge.inp'
        with open(inp_file_path, 'r') as file:
            lines = file.readlines()

        # 找到要修改的行并替换相应内容
        cnt = 0
        for j in range(len(lines)):
            if lines[j].startswith('START_DATE'):
                lines[j] = f"START_DATE           {start_date}\n"
                cnt += 1
            elif lines[j].startswith('START_TIME'):
                lines[j] = f"START_TIME           {start_time}\n"
                cnt += 1
            elif lines[j].startswith('REPORT_START_DATE'):
                lines[j] = f"REPORT_START_DATE    {report_start_date}\n"
                cnt += 1
            elif lines[j].startswith('REPORT_START_TIME'):
                lines[j] = f"REPORT_START_TIME    {report_start_time}\n"
                cnt += 1            
            elif lines[j].startswith('END_DATE'):
                lines[j] = f"END_DATE             {end_date}\n"
                cnt += 1
            elif lines[j].startswith('END_TIME'):
                lines[j] = f"END_TIME             {end_time}\n"
                cnt += 1
            if cnt == 6:
                break

        # 保存修改后的内容回到文件
        with open(inp_file_path, 'w') as file:
            file.writelines(lines)

        eventData = doSim(inp_file_path)
        results = optimize_eventData(eventData, f"event{i}")


        with open(f"./data/riskevents/event{i}.json", "w") as json_file:
            json.dump(results, json_file, indent=4)
        
    print("successfully!")

# getAllSim()

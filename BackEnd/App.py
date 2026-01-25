from flask import Flask, request, jsonify
from flask_cors import CORS
import threading
from pathlib import Path
import json
import os
from datetime import datetime
from Functions import calculateArrows
from ReSim import getAllSim, getRiskValue
from FindTemp import find_temp_flie
from GetRiskEvent import getRiskEvent
from InitialSim import getOneSim

app = Flask(__name__)
CORS(app, origins="*", methods=["GET", "POST", "OPTIONS"], allow_headers=["Content-Type", "Authorization"])

# 全局仿真锁
sim_lock = threading.Lock()

@app.route('/get_geojson', methods=['GET'])
def get_geojson():
    try:
        with open('./data/geojson_var.json', 'r') as file:
            topology = json.load(file)  # 读取并解析 JSON 文件
            arrows = calculateArrows(topology)
        node_total_max = max(item["properties"]["riskDuration"]["total"] for item in topology["nodes"]["features"]  if item["properties"]["type"] == "Junction" or item["properties"]["type"] == "StorageUnit")
        link_total_max = max(item["properties"]["riskDuration"]["total"] for item in topology["links"]["features"]  if item["properties"]["type"] == "Conduit")
        sub_total_max = max(item["properties"]["riskDuration"]["total"] for item in topology["subcatchments"]["features"])

        node_event_max = 0
        link_event_max = 0
        sub_event_max = 0
        for item in topology["nodes"]["features"]:
            if item["properties"]["type"] == "Junction" or item["properties"]["type"] == "StorageUnit":
                temp_max = max([value for key, value in item["properties"]["riskDuration"].items() if key != "total"])
                node_event_max = temp_max if temp_max > node_event_max else node_event_max
        for item in topology["links"]["features"]:
            if item["properties"]["type"] == "Conduit":
                temp_max = max([value for key, value in item["properties"]["riskDuration"].items() if key != "total"])
                link_event_max = temp_max if temp_max > link_event_max else link_event_max
        for item in topology["subcatchments"]["features"]:
            temp_max = max([value for key, value in item["properties"]["riskDuration"].items() if key != "total"])
            sub_event_max = temp_max if temp_max > sub_event_max else sub_event_max


        return jsonify({
            "topology": topology,
            "arrows":arrows,
            "node_total_max": node_total_max,
            "link_total_max": link_total_max,
            "sub_total_max": sub_total_max,
            "node_event_max": node_event_max,
            "link_event_max": link_event_max,
            "sub_event_max": sub_event_max
        })
    except FileNotFoundError:
        return jsonify({"error": "File not found"}), 404  # 如果文件没有找到，返回错误
    except json.JSONDecodeError:
        return jsonify({"error": "Failed to decode JSON"}), 500  # 如果解析 JSON 失败，返回错误



@app.route('/get_topology', methods=['GET'])
def get_topology():
    try:
        with open('./data/topology_mini_pro.json', 'r') as file:
            topology_data = json.load(file)  # 读取并解析 JSON 文件

        return jsonify(topology_data)
    except FileNotFoundError:
        return jsonify({"error": "File not found"}), 404
    except json.JSONDecodeError:
        return jsonify({"error": "Failed to decode JSON"}), 500
    

@app.route('/get_event/<name>', methods=['GET'])
def get_events_by_name(name):
    try:
        path = os.path.join('./data/riskevents', f'{name}.json')
        if not os.path.exists(path):
            event = getOneSim(name)

        with open(path, 'r', encoding='utf-8') as file:
            event = json.load(file)

        return jsonify(event)
    except FileNotFoundError:
        return jsonify({"error": "File not found"}), 404
    except json.JSONDecodeError:
        return jsonify({"error": "Failed to decode JSON"}), 500
    
@app.route('/get_riskevents', methods=['POST'])
def get_riskevents():
    try:
        nodes = request.get_json()
        risk_events = getRiskEvent(nodes)
        return jsonify(risk_events)
    except FileNotFoundError:
        return jsonify({"error": "File not found"}), 404
    except json.JSONDecodeError:
        return jsonify({"error": "Failed to decode JSON"}), 500
    
@app.route('/change_property', methods=['POST'])
def change_property():
    # 尝试非阻塞获取锁；如果失败说明已有仿真在运行
    acquired = sim_lock.acquire(blocking=False)
    if not acquired:
        return jsonify({
            "error": "simulation_running",
            "message": "A simulation is already in progress."
        }), 409
    # print(acquired)

    try:
        data = request.get_json()  # 获取请求体中的 JSON 数据
        # print(data)
        event_name = data["eventName"]
        changedInfo = data["changedInf"]
        file_name = find_temp_flie({"event_name": event_name, "changedInfo": changedInfo})

        if file_name :
            with open(f"./data/resim/{file_name}.json", "r") as file:
                event_data = json.load(file)
            risk_results = getRiskValue(event_data, changedInfo)
        else:
            event_data, risk_results = getAllSim(data["eventName"], data["changedInf"])

        return jsonify({"event_data": event_data, "risk_results": risk_results})

    except FileNotFoundError:
        return jsonify({"error": "File not found"}), 404
    except json.JSONDecodeError:
        return jsonify({"error": "Failed to decode JSON"}), 500
    except Exception as e:
        # 防御性：防止异常导致锁不释放
        print("Simulation error:", e)
        return jsonify({"error": "Simulation error"}), 500
    finally:
        # 无论成功失败都释放锁
        sim_lock.release()
        # print(acquired)
   
    
if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=4000)

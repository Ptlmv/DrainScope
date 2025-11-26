import json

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

def getRiskEvent(nodes):
    with open('./data/nodes_risk.json', 'r', encoding='utf-8') as file:
        nodes_result = json.load(file)

    nodes_num = len(nodes)

    events = {}
    for event_name in risk_events:
        total_risk = 0
        for node in nodes:
            total_risk += nodes_result[node][event_name]
        events[event_name] = total_risk / nodes_num
    
    # print(events)
    sorted_events = sorted(events, key=lambda k: events[k], reverse=True)[:3]

    results = {}
    for index, event in enumerate(sorted_events, start=1):  # 从1开始编号
        results[event] = {
            "begin_end": risk_events[event],
            "value_series": getValueSeries(event, nodes),
            "riskRank": index  # 赋值索引
        }
    
    return results

def getValueSeries(event, nodes):
    values = []

    start_time = risk_events[event][0]
    end_time = risk_events[event][1]

    region = ''
    if 'G60R303' in nodes:
        region = 'rg5427'
    elif 'G73R453' in nodes:
        region = 'rg5425'
    else:
        return []
    
    with open('./swmm/rg_2011_mul3.dat', 'r', encoding='utf-8') as file:
        lines = file.readlines()
        for line in lines:
            line_list = line.strip().split()
            if (line_list[0] == region):
                year = line_list[1]
                month = line_list[2].zfill(2)  # 补零到两位
                day = line_list[3].zfill(2)    # 补零到两位
                hour = line_list[4].zfill(2)   # 补零到两位
                minute = line_list[5].zfill(2) # 补零到两位
                time = f'{year}-{month}-{day}T{hour}:{minute}:00'
                if (time >= start_time and time <= end_time):
                    values.append({
                        "time":time,
                        "value":float(line_list[6])
                    })

    return values

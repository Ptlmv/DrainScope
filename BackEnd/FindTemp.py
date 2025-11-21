import json

def find_temp_flie(info):
    with open('./data/temp.json', 'r') as file:
        secret_key = json.load(file)

    for key, value in secret_key.items():
        if value["event_name"] == info["event_name"] and {tuple(item) for item in value["changedInfo"]} == {tuple(item) for item in info["changedInfo"]}:
            return key

    return None
import copy

def calculateArrows(topology):
    arrows = copy.deepcopy(topology['links'])
    for feature in arrows['features']:
        coords = feature['geometry']['coordinates']
        # 获取两个点的坐标
        point1 = coords[0]  # 第一个点
        point2 = coords[1]  # 第二个点

        x_diff = (point2[0] - point1[0]) / 3
        y_diff = (point2[1] - point1[1]) / 3
        
        coords[0] = [point1[0] + x_diff, point1[1] + y_diff]
        coords[1] = [point2[0] - x_diff, point2[1] - y_diff]

    return arrows
// 右键框选区域相关代码
import { ConvexHullGenerator } from '@/types/ConvexHullGenerator';
import L from 'leaflet';
import { ref } from 'vue'
import type { Ref } from 'vue';
import {useEventData,useSelectedRegionData, useSolutionData } from '@/stores/dataStore'

// 右键框选区域图层
const selectedRegionLayer = ref<L.Polyline | null>(null)
const convexHullLayer = ref<L.Polygon | null>(null)

//右键框选区域数据
let startPoint: L.LatLng | null = null

// 处理右键框选事件
export const handleMapContextMenu = (map: L.Map,geoJsonNodes:Ref<GeoJSON.FeatureCollection>, e: L.LeafletMouseEvent) => {
    e.originalEvent.preventDefault() // 阻止默认的右键菜单

    const selectedRegionData = useSelectedRegionData() 

    if (startPoint && selectedRegionLayer.value) { // 添加当前点进去
        selectedRegionLayer.value.addLatLng(e.latlng)

        // 检查是否有交叉
        if (isPolylineClose(selectedRegionLayer.value.getLatLngs() as L.LatLng[])) {
            mapContextMenuEnd(map, geoJsonNodes,selectedRegionData)
        }

        return
    }

    // 已经框选完毕，清空所有数据，重新开始框选
    if (convexHullLayer.value) {
        map!.removeLayer(selectedRegionLayer.value as unknown as L.Layer) // 移除当前的区域
        selectedRegionLayer.value = null // 清空

        selectedRegionData.selectedPoints = []
        selectedRegionData.selectedPointsName = []
        selectedRegionData.isSelectedEnd = false

        map!.removeLayer(convexHullLayer.value as unknown as L.Layer)// 移除凸包区域
        convexHullLayer.value = null // 清空凸包引用
        selectedRegionData.convexHullPoints = []

        // 清理已经有的方案数据和事件数据
        useSolutionData().clearData()
        useEventData().clearData()
    }

    startPoint = e.latlng
    selectedRegionLayer.value = L.polyline([[startPoint.lat, startPoint.lng], [startPoint.lat, startPoint.lng]], {
        color: "red",
        weight: 2,
        opacity: 0.5,
        pane: 'selectedRegionPane'
    }).addTo(map!)

    map!.on('mousemove', handleMapMouseMove) // 添加鼠标移动事件监听器
}

// 判断两条线段是否相交
const isTwoLinesIntersected = (startPoint1: L.LatLng, endPoint1: L.LatLng, startPoint2: L.LatLng, endPoint2: L.LatLng) => {
    const x1 = startPoint1.lng
    const y1 = startPoint1.lat
    const x2 = endPoint1.lng
    const y2 = endPoint1.lat
    const x3 = startPoint2.lng
    const y3 = startPoint2.lat
    const x4 = endPoint2.lng
    const y4 = endPoint2.lat

    const denominator = ((y4 - y3) * (x2 - x1)) - ((x4 - x3) * (y2 - y1))
    if (denominator === 0) {
        return null // 线段平行或共线
    }

    const ua = (((x4 - x3) * (y1 - y3)) - ((y4 - y3) * (x1 - x3))) / denominator
    const ub = (((x2 - x1) * (y1 - y3)) - ((y2 - y1) * (x1 - x3))) / denominator

    if (ua >= 0 && ua <= 1 && ub >= 0 && ub <= 1) {
        const intersectionPoint = L.latLng((y1 + (ua * (y2 - y1))), (x1 + (ua * (x2 - x1))))
        return intersectionPoint
    }

    return null
}
// 检查折线是否闭合
const isPolylineClose = (latLngs: L.LatLng[]) => {
    if (latLngs.length < 5) {
        return false
    }

    const n = latLngs.length
    for (let i = 0; i < n - 4; i++) {
        const intersectedPoint = isTwoLinesIntersected(latLngs[i], latLngs[i + 1], latLngs[n - 3], latLngs[n - 2])
        if (intersectedPoint) {
            let newLatLngs = [intersectedPoint].concat(latLngs.slice(i + 1, n - 2))
            newLatLngs.push(intersectedPoint)
            selectedRegionLayer.value?.setLatLngs(newLatLngs)// 更新当前选择区域

            return true
        }
    }
    return false
}

// 处理移动鼠标事件
const handleMapMouseMove = (e: L.LeafletMouseEvent) => {
    if (selectedRegionLayer.value && startPoint) {
        const latLngs = selectedRegionLayer.value.getLatLngs()
        latLngs[latLngs.length - 1] = e.latlng
        selectedRegionLayer.value.setLatLngs(latLngs) // 更新当前所指位置
    }
}
// 框选结束
const mapContextMenuEnd = (map:L.Map, geoJsonNodes:Ref<GeoJSON.FeatureCollection>,selectedRegionData:any) => {
    getselectedPoints(geoJsonNodes, selectedRegionData)//计算出所有框选的点
    if (selectedRegionData.selectedPoints.length < 3) {
        return
    }
    // selectedRegionData.convexHullPoints = convexHull(selectedRegionData.selectedPoints)//使用凸包算法
    const convexHullGenerator = new ConvexHullGenerator(0.00015)
    // 先计算基础凸包
    const basicHull = convexHullGenerator.computeConvexHull(selectedRegionData.selectedPoints);
    // 然后生成平滑凸包
    selectedRegionData.convexHullPoints = convexHullGenerator.generateSmoothHull(basicHull);

    renderConvexHullRegion(map,selectedRegionData)//渲染凸包区域
    selectedRegionData.getSelectedPointsRiskEvents()//获取当前框选区域的风险事件

    map!.removeLayer(selectedRegionLayer.value as unknown as L.Layer) // 移除当前区域
    startPoint = null // 清空起始点

    selectedRegionData.isSelectedEnd = true

    map!.off('mousemove', handleMapMouseMove) // 移除鼠标移动事件监听器
}
// 获取框选的点
const getselectedPoints = (geoJsonNodes:Ref<GeoJSON.FeatureCollection>, selectedRegionData:any) => {
    // 获取多边形顶点坐标
    const latLngs: L.LatLng[] = selectedRegionLayer.value!.getLatLngs() as L.LatLng[];
    const polygonPoints = latLngs.map((latLng: any) => ({
        lat: latLng.lat,
        lng: latLng.lng
    }));
    // 射线法判断点是否在多边形内部
    const isPointInPolygon = (point: any, vs: any[]) => {
        let lat = point.lat, lng = point.lng;
        let inside = false;
        for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
            let xi = vs[i].lat, yi = vs[i].lng;
            let xj = vs[j].lat, yj = vs[j].lng;
            let intersect = ((yi > lng) !== (yj > lng))
                && (lat < (xj - xi) * (lng - yi) / (yj - yi) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    };

    // 遍历所有节点，判断是否在多边形范围内
    geoJsonNodes.value.features.forEach((feature) => {
        const geometry: any = feature.geometry;
        const lat: number = geometry.coordinates[1];
        const lng: number = geometry.coordinates[0];
        const name: string = feature.properties!.name;
        const point = { lat: lat, lng: lng };

        if (isPointInPolygon(point, polygonPoints)) {
            selectedRegionData.selectedPoints.push(point)
            selectedRegionData.selectedPointsName.push(name)
        }
    });
}

// 渲染凸包区域
const renderConvexHullRegion = (map:L.Map, selectedRegionData:any) => {
    if (!map) return

    // 清除现有图层
    if (convexHullLayer.value) {
        map.removeLayer(convexHullLayer.value as unknown as L.Layer)
    }

    // 渲染凸包区域
    const convexHullPoints = selectedRegionData.convexHullPoints
    convexHullLayer.value = L.polygon(convexHullPoints, {
        color: "red",
        weight: 2,
        opacity: 0.5,
        fillOpacity: 0,
        pane: 'selectedRegionPane',
        interactive: false,  // 禁用交互事件
    }).addTo(map!)
}

<!-- 地图视图 -->
<template>
    <div class="map-container" ref="mapContainer">
        <!-- 地图模式改变按钮 -->
        <div class="map-buttons-container1">
            <div class="mode-buttons-container">
                <!-- 观察模式 -->
                <button class="mode-button" :class="{ 'mode-button-active': modeData.mode === 'Observer' }"
                    @click="changeMode('Observer')">
                    O
                </button>
                <!-- 修改模式 -->
                <button class="mode-button" :class="{ 'mode-button-active': modeData.mode === 'Modify' }"
                    @click="changeMode('Modify')">
                    M
                </button>
            </div>
            <!-- 定位当前位置按钮 -->
            <button v-if="lastZoomLevel !== 14" class="map-button" @click="handleLocateButtonClick">
                <i class="iconfont icon-dingwei"></i>
            </button>
        </div>
        <div class="map-buttons-container2">
            <!-- 事件选择下拉框 -->
            <select class="select-container" v-model="modeData.observerStyle"
                :class="{ 'select-container-hide': modeData.mode === 'Modify' }">
                <option v-for="event in eventList" :value="event">{{ event }}</option>
            </select>
            <!-- 开始模拟按钮 -->
            <button class="simulate-button"
                :class="{ 'simulate-button-disabled': solutionData.isSimulating, 'simulate-button-show': canSimulate }"
                :disabled="solutionData.isSimulating" ref="simulateButtonRef" @click="handleSimulateButtonClick">
                Simulate
            </button>
            <!-- 禁用模拟提示 -->
            <div ref="tooltipRef" class="d3-tooltip"></div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch, computed, render } from 'vue'
import { useGeoData, useEventData, useModeData, useModifyData, useMapLocationData, useMapHighlightData, useSelectedRegionData, useSolutionData } from '@/stores/dataStore'
import { useTopologyData } from '@/stores/handleTopology'
import L from 'leaflet'
import axios from 'axios'
import 'leaflet/dist/leaflet.css'
import 'leaflet-polylinedecorator'
import 'leaflet-arrowheads'
import * as d3 from 'd3'

import { handleMapContextMenu } from './components/SelectRegion'

const geoData = useGeoData()
const eventData = useEventData()
const modeData = useModeData()
const modifyData = useModifyData()
const mapLocationData = useMapLocationData()
const selectedRegionData = useSelectedRegionData()
const topologyData = useTopologyData()
const mapHighlightData = useMapHighlightData()
const solutionData = useSolutionData()

let isSyncing = false // 状态标识

const simulateButtonRef = ref(null)
const tooltipRef = ref(null)
let tooltip = null

// 是否允许模拟（用于控制按钮可用性）
const canSimulate = computed(() => modifyData.hasChangedProperty() && eventData.activeEventName && modeData.mode === 'Modify')

// 改变地图模式
const changeMode = (newMode: string) => {
    modeData.changeMode(newMode)
    modifyData.clearData()
}

// 事件列表
const eventList = ["total", "event81", "event93", "event94", "event100", "event102", "event106", "event139", "event174", "event175", "event210", "event257"]
// 别名列表
const renamelist = [
    "G73R640_7970", "G73R460_8278", "G73R450_8272", "G73R440_8271",
    "G73R451_8273", "G73R455_8277", "G73R454_8276", "G73R452_8274",
    "G73R453_8275", "G73R430_8270", "G73F430_8243", "G73F420_8242",
    "G73F410_8241", "G73F400_8240"
]

// 地图容器
const mapContainer = ref<HTMLElement | null>(null)
const map = ref<L.Map>()
// 地图数据
const geoJsonSubNodes = ref<GeoJSON.FeatureCollection>({
    type: 'FeatureCollection',
    features: [],
})
const geoJsonDitches = ref<GeoJSON.FeatureCollection>({
    type: 'FeatureCollection',
    features: [],
})
const geoJsonNodes = ref<GeoJSON.FeatureCollection>({
    type: 'FeatureCollection',
    features: [],
})
const geoJsonLinks = ref<GeoJSON.FeatureCollection>({
    type: 'FeatureCollection',
    features: [],
})
const geoJsonArrows = ref<GeoJSON.FeatureCollection>({
    type: 'FeatureCollection',
    features: [],
})
const geoJsonSubs = ref<GeoJSON.FeatureCollection>({
    type: 'FeatureCollection',
    features: [],
})

const nodeTotalMax = ref(0.01)
const linkTotalMax = ref(0.01)
const nodeEventMax = ref(0.01)
const linkEventMax = ref(0.01)
const subTotalMax = ref(0.01)
const subEventMax = ref(0.01)

const subnodesLayer = ref<L.GeoJSON | null>(null)
const ditchesLayer = ref<L.GeoJSON | null>(null)
const nodesLayer = ref<L.GeoJSON | null>(null)
const linksLayer = ref<L.GeoJSON | null>(null)
const subsLayer = ref<L.GeoJSON | null>(null)
const arrowsLayer = ref<L.GeoJSON | null>(null)
const renameLablesLayer = ref<L.LayerGroup | null>(null)
const modifyTooltipsLayer = ref<L.LayerGroup | null>(null)

// 地图缩放数据
const lastZoomLevel = ref<number>(14)
const zoomFactor = ref<number>(1)

// 节点颜色映射
let nodeTotalColorScale = d3.scaleLog<string>()
let nodeEventColorScale = d3.scaleLog<string>()
let lineTotalColorScale = d3.scaleLog<string>()
let lineEventColorScale = d3.scaleLog<string>()
let subTotalColorScale = d3.scaleLog<string>()
let subEventColorScale = d3.scaleLog<string>()
let subHighlightTotalColorScale = d3.scaleLog<string>()
let subHighlightEventColorScale = d3.scaleLog<string>()
// 节点半径参数映射
let riskValueRadiusFactorTotalScale = d3.scaleLog<number>()
let riskValueRadiusFactorEventScale = d3.scaleLog<number>()

// 节点样式
const pointStyle = (feature: GeoJSON.Feature, isHighLight: boolean, isInitialOutlet: boolean = false) => {
    if (feature.properties?.type === "Junction" || feature.properties?.type === "storageunit") {
        const riskValue =
            solutionData.solutionIdx > 0 && modeData.observerStyle !== "total"
                ? solutionData.getRiskValue(feature.properties.name, "node")
                : feature.properties?.riskDuration[modeData.observerStyle]
        const riskColor = riskValue == 0 ? "white"
            : (modeData.observerStyle == "total"
                ? nodeTotalColorScale(riskValue)
                : nodeEventColorScale(riskValue))
        // zoom小于等于14时，需要根据风险值调整半径大小
        let radiusFactor = 1
        if (map.value.getZoom() <= 15) {
            if (modeData.observerStyle == "total") {
                radiusFactor = riskValue <= 30 ? 0.3 : riskValueRadiusFactorTotalScale(riskValue)
            } else {
                radiusFactor = riskValue <= 0.05 ? 0.3 : riskValueRadiusFactorEventScale(riskValue)
            }

        }
        let borderColor = ' gray'
        if (isInitialOutlet || feature.properties!.name === eventData.selectedNodeName) {
            borderColor = '#00868B'
        } else if (modeData.mode === "Modify" || solutionData.isMouseHover) {// 处于修改模式或悬浮
            if (feature.properties.initial_depth != feature.properties.current_depth) {// 且与初始值不同
                borderColor = 'red'
            }
        }
        // 样式为圆点
        return {
            radius: radiusFactor * (feature.properties!.name === eventData.selectedNodeName ? 1.8 : 1) * (isHighLight ? 8 : 5) * zoomFactor.value,
            fillColor: riskColor,  //填充颜色
            color: borderColor,  //边框颜色
            weight: (isHighLight ? 3 : 2) * zoomFactor.value,  //边框宽度
            opacity: 0.8,  //边框透明度
            fillOpacity: 1,  //填充透明度
        }
    }

    // 样式为小正方形
    return {
        fillColor: 'white',
        color: 'gray',
        weight: (isHighLight ? 2 : 1) * zoomFactor.value,
        opacity: 0.8,
        fillOpacity: 1,
        width: (isHighLight ? 16 : 10) * zoomFactor.value, // 矩形边长
        height: (isHighLight ? 16 : 10) * zoomFactor.value, // 矩形边长
    }
}

// 连线样式
const lineStyle = (feature: GeoJSON.Feature, isHighLight: boolean) => {
    if (feature.properties?.type === "Conduit") {
        let isChanged = false
        if (feature.properties?.initial_to_node && feature.properties?.initial_to_node != feature.properties?.to_node) {
            isChanged = true
        }

        const riskValue =
            solutionData.solutionIdx > 0 && modeData.observerStyle !== "total"
                ? solutionData.getRiskValue(feature.properties.name, "link")
                : feature.properties?.riskDuration[modeData.observerStyle]
        const riskColor = riskValue == 0 ? "white"
            : (modeData.observerStyle == "total"
                ? lineTotalColorScale(riskValue)
                : lineEventColorScale(riskValue))
        return {
            color: ((modeData.mode === "Modify" || solutionData.isMouseHover) &&
                (feature.properties.initial_width != feature.properties.current_width || isChanged))
                ? 'red' : riskColor,
            weight: (isHighLight ? 8 : 5) * zoomFactor.value,
            opacity: 0.8,
            zIndex: 99
        }
    }

    return {
        color: "white",
        weight: (isHighLight ? 8 : 5) * zoomFactor.value,
        opacity: 0.8,
        zIndex: 99
    }
}

const ditchStyle = (feature: GeoJSON.Feature, isHighLight: boolean) => {
    let isChanged = false
    if (feature.properties?.initial_to_node && feature.properties?.initial_to_node != feature.properties?.to_node) {
        isChanged = true
    }
    return {
        color: ((modeData.mode === "Modify" || solutionData.isMouseHover) && isChanged) ? "red" : "gray",// 是修改了子汇水区出口的连线显示为红色
        // weight: (isHighLight ? 8 : 5) * zoomFactor.value,
        weight: (isHighLight ? 4 : 2.5) * zoomFactor.value,
        opacity: (isHighLight ? 1 : 0.6),
        dashArray: '5, 10',
        zIndex: 99
    }
}

// 连线箭头样式
const arrowStyle = (feature: GeoJSON.Feature, isHighLight: boolean) => {
    // if (feature.properties?.type === "Conduit") {
    //     return {
    //         color: 'gray',
    //         weight: (isHighLight ? 4 : 2.5) * zoomFactor.value,
    //         opacity: 0.5,
    //         zIndex: 99
    //     }
    // }

    let riskValue = 0
    if (feature.properties?.type === "Conduit") {
        riskValue = solutionData.solutionIdx > 0 && modeData.observerStyle !== "total"
            ? solutionData.getRiskValue(feature.properties.name, "link")
            : feature.properties?.riskDuration[modeData.observerStyle]
    }

    return {
        color: (modeData.observerStyle == "total"
            ? (riskValue > 300 ? 'white' : 'gray')
            : (riskValue > 0.18 ? 'white' : 'gray')),
        weight: (isHighLight ? 4 : 2.5) * zoomFactor.value,
        opacity: 0.8,
        zIndex: 99
    }
}

// 子汇水区样式
const polygonStyle = (feature: GeoJSON.Feature, isHighLight: boolean) => {
    let riskValue = 1
    if (feature.properties) {
        riskValue =
            solutionData.solutionIdx > 0 && modeData.observerStyle !== "total"
                ? solutionData.getRiskValue(feature.properties.name, "subcatchment")
                : feature.properties?.riskDuration[modeData.observerStyle]
    }

    if (isHighLight) {
        const riskColor = riskValue == 0 ? "white"
            : (modeData.observerStyle == "total"
                ? subHighlightTotalColorScale(riskValue)
                : subHighlightEventColorScale(riskValue))
        return {
            color: (modeData.mode === "Modify" || solutionData.isMouseHover) &&
                (feature.properties?.initial_imperviousness != feature.properties?.current_imperviousness) // 绿地覆盖率不同
                ? 'red' : 'gray',      // 边框颜色
            weight: 6 * zoomFactor.value,           // 边框宽度
            opacity: 1,          // 边框透明度
            // fillColor: 'black', // 填充颜色
            fillColor: riskColor, // 填充颜色
            fillOpacity: 0.3,     // 填充透明度
            zIndex: 1
        }
    }

    const riskColor = riskValue == 0 ? "white"
        : (modeData.observerStyle == "total"
            ? subTotalColorScale(riskValue)
            : subEventColorScale(riskValue))
    return {
        color: (modeData.mode === "Modify" || solutionData.isMouseHover) &&
            (feature.properties?.initial_imperviousness != feature.properties?.current_imperviousness) // 绿地覆盖率不同
            ? 'red' : 'gray',      // 边框颜色
        weight: 1 * zoomFactor.value,           // 边框宽度
        opacity: 1,          // 边框透明度
        // fillColor: d3.interpolateBlues(0.3), // 填充颜色
        fillColor: riskColor, // 填充颜色
        fillOpacity: 0.3,     // 填充透明度
        zIndex: 1
    }
}

// 子汇水区节点的样式
const subNodeStyle = (feature: GeoJSON.Feature, isHighLight: boolean) => {
    // 样式为小正方形
    return {
        fillColor: (isHighLight ? '#eee' : 'white'),
        color: 'gray',
        weight: (isHighLight ? 2 : 1) * zoomFactor.value,
        opacity: (isHighLight ? 1 : 0.8),
        fillOpacity: 0.3,
        width: (isHighLight ? 16 : 10) * zoomFactor.value, // 矩形边长
        height: (isHighLight ? 16 : 10) * zoomFactor.value, // 矩形边长
    }
}

// 高亮子汇水区出口样式
const subOutletMouseOverChangeHilight = (targetLayer: L.Polyline, feature: GeoJSON.Feature) => {
    const outletName = modeData.mode == "Observer" ? feature.properties?.initial_outlet : feature.properties?.current_outlet
    nodesLayer.value?.eachLayer((nodeLayer: L.Layer) => {
        if (nodeLayer instanceof L.CircleMarker || nodeLayer instanceof L.Rectangle) {
            const nodeFeature = nodeLayer.feature
            if (nodeFeature && nodeFeature.properties.name === outletName) {
                nodeLayer.setStyle(pointStyle(nodeFeature, true))
            }
        }

    })
}
// 恢复子汇水区出口样式
const subOutletMouseOutChangeHilight = (targetLayer: L.Polyline, feature: GeoJSON.Feature) => {
    const outletName = modeData.mode == "Observer" ? feature.properties?.initial_outlet : feature.properties?.current_outlet
    nodesLayer.value?.eachLayer((nodeLayer: L.Layer) => {
        if (nodeLayer instanceof L.CircleMarker || nodeLayer instanceof L.Rectangle) {
            const nodeFeature = nodeLayer.feature
            if (nodeFeature && nodeFeature.properties.name === outletName) {
                nodeLayer.setStyle(pointStyle(nodeFeature, false))
            }
        }
    })
}

// 子汇水区移入时改变样式
const subMouseOverChangeHilight = (targetLayer: L.Polyline, feature: GeoJSON.Feature) => {
    // 高亮区域样式
    targetLayer.setStyle(polygonStyle(feature, true))

    // 高亮出口样式
    subOutletMouseOverChangeHilight(targetLayer, feature)

    // 高亮对应子汇水区连线
    ditchesLayer.value?.eachLayer((ditchLayer: any) => {
        const ditchFeature = ditchLayer.feature
        if (ditchFeature && ditchFeature.properties.from_node == feature.properties!.name) {
            ditchLayer.setStyle(ditchStyle(ditchFeature, true))
        }
    })
}
// 子汇水区移出时改变样式
const subMouseOutChangeHilight = (targetLayer: L.Polyline, feature: GeoJSON.Feature) => {
    // 恢复区域样式
    targetLayer.setStyle(polygonStyle(feature, false))

    // 恢复出口样式
    subOutletMouseOutChangeHilight(targetLayer, feature)


    // 恢复对应子汇水区连线
    ditchesLayer.value?.eachLayer((ditchLayer: any) => {
        const ditchFeature = ditchLayer.feature
        if (ditchFeature && ditchFeature.properties.from_node == feature.properties!.name) {
            ditchLayer.setStyle(ditchStyle(ditchFeature, false))
        }
    })

    if (modeData.mode === "Modify" && feature.properties && feature.properties.initial_outlet != feature.properties.current_outlet) {//修改模式下 恢复原有子汇水区出口
        const outletName = feature.properties?.initial_outlet
        nodesLayer.value?.eachLayer((nodeLayer: L.Layer) => {
            if (nodeLayer instanceof L.CircleMarker || nodeLayer instanceof L.Rectangle) {
                const nodeFeature = nodeLayer.feature
                if (nodeFeature && nodeFeature.properties.name === outletName) {
                    nodeLayer.setStyle(pointStyle(nodeFeature, false))
                }
            }
        })
    }
}

// 子汇水区连线移入时改变样式
const ditchMouseOverChangeHilight = (targetLayer: L.Polyline, feature: GeoJSON.Feature) => {
    // 高亮线段样式
    targetLayer.setStyle(ditchStyle(feature, true))
}
// 子汇水区连线移出时改变样式
const ditchMouseOutChangeHilight = (targetLayer: L.Polyline, feature: GeoJSON.Feature) => {
    // 恢复原始线段样式
    targetLayer.setStyle(ditchStyle(feature, false))
}

// 连线移入时改变样式
const linkMouseOverChangeHilight = (targetLayer: L.Polyline, feature: GeoJSON.Feature) => {
    // 高亮线段样式
    targetLayer.setStyle(lineStyle(feature, true))
}
// 连线移出时改变样式
const linkMouseOutChangeHilight = (targetLayer: L.Polyline, feature: GeoJSON.Feature) => {
    // 恢复原始线段样式
    targetLayer.setStyle(lineStyle(feature, false))
}

// 节点移入时改变样式
const nodeMouseOverChangeHilight = (targetLayer: L.Polyline, feature: GeoJSON.Feature) => {
    const nodeName = feature.properties?.name

    // 关联相关的subs
    subsLayer.value?.eachLayer((subLayer: L.Layer) => {
        if (subLayer instanceof L.Polygon) {
            const subFeature = subLayer.feature
            if (subFeature) {
                const outletName = modeData.mode == "Observer" ? subFeature.properties?.initial_outlet : subFeature.properties?.current_outlet
                // 如果找到相关子汇水区，修改其样式
                if (outletName === feature.properties?.name) {
                    subLayer.setStyle(polygonStyle(subFeature, true))
                }
            }
        }
    })

    // 关联相关的links
    linksLayer.value?.eachLayer((linkLayer: L.Layer) => {
        if (linkLayer instanceof L.Polyline) {
            const linkFeature = linkLayer.feature
            if (linkFeature && (linkFeature.properties?.from_node == nodeName || linkFeature.properties?.to_node == nodeName)) {
                linkLayer.setStyle(lineStyle(linkFeature, true))
            }
        }
    })

    nodesLayer.value?.eachLayer((nodeLayer: L.Layer) => {
        if (nodeLayer instanceof L.CircleMarker || nodeLayer instanceof L.Rectangle) {
            const nodeFeature = nodeLayer.feature
            if (nodeFeature && nodeFeature.properties?.name == nodeName) {
                nodeLayer.setStyle(pointStyle(nodeFeature, true))
            }
        }
    })
}
// 节点移出时改变样式
const nodeMouseOutChangeHilight = (targetLayer: L.Polyline, feature: GeoJSON.Feature) => {
    const nodeName = feature.properties?.name

    // 关联相关的subs
    subsLayer.value?.eachLayer((subLayer: L.Layer) => {
        if (subLayer instanceof L.Polygon) {
            const subFeature = subLayer.feature
            if (subFeature) {
                // 如果找到相关子汇水区，修改其样式
                subLayer.setStyle(polygonStyle(subFeature, false))
            }
        }
    })

    // 关联相关的links
    linksLayer.value?.eachLayer((linkLayer: L.Layer) => {
        if (linkLayer instanceof L.Polyline) {
            const linkFeature = linkLayer.feature
            if (linkFeature) {
                linkLayer.setStyle(lineStyle(linkFeature, false))
            }
        }
    })

    nodesLayer.value?.eachLayer((nodeLayer: L.Layer) => {
        if (nodeLayer instanceof L.CircleMarker || nodeLayer instanceof L.Rectangle) {
            const nodeFeature = nodeLayer.feature
            if (nodeFeature) {
                nodeLayer.setStyle(pointStyle(nodeFeature, false))
            }
        }
    })
}

// 渲染子汇水区图层
let subClickTimer = null;
const renderSubsLayers = () => {
    if (!map.value) return

    // 清除现有图层
    if (subsLayer.value) {
        map.value.removeLayer(subsLayer.value as unknown as L.Layer)
    }

    subsLayer.value = L.geoJSON(geoJsonSubs.value, {
        style: (feature) => {
            if (feature?.geometry.type == 'Polygon') {
                return polygonStyle(feature, false)
            }
            return {}
        },
        onEachFeature: (feature, layer) => {
            // 子汇水区单击事件
            layer.on('click', function (e) {
                clearTimeout(subClickTimer);

                subClickTimer = setTimeout(() => {
                    if (modeData.mode === "Modify") {
                        if (!modifyData.data) {
                            // 弹出属性卡片
                            modifyData.setData(feature.properties, "imperviousness", [e.originalEvent.clientX, e.originalEvent.clientY], e.target, feature);
                        }
                    }
                }, 300); // 300毫秒内没有再次点击则认为是单击
            });

            // 子汇水区双击事件
            layer.on('dblclick', function (e) {
                clearTimeout(subClickTimer); // 双击时清除定时器

                if (modeData.mode === "Modify") {
                    if (!modifyData.data) {
                        // 弹出属性卡片
                        modifyData.setData(feature.properties, "subcatchments", [e.originalEvent.clientX, e.originalEvent.clientY], e.target, feature);
                    }
                }
            });

            // 子汇水区鼠标移入移出事件
            layer.on('mouseover', (e) => {
                if (modifyData.data) { // 已选中其他
                    return;
                }
                subMouseOverChangeHilight(e.target, feature);
            });

            // 子汇水区鼠标移出事件
            layer.on('mouseout', (e) => {
                if (modifyData.data) {
                    return;
                }
                subMouseOutChangeHilight(e.target, feature);
            });
        }
    }).addTo(map.value);
}

// 渲染子汇水区节点图层
const renderSubNodesLayers = () => {
    if (!map.value) return

    // 清除现有图层
    if (subnodesLayer.value) {
        map.value.removeLayer(subnodesLayer.value as unknown as L.Layer)
    }

    subnodesLayer.value = L.geoJSON(geoJsonSubNodes.value, {
        pointToLayer: (feature, latlng) => {
            // 返回正方形样式
            const size1 = 0.0001 / Math.pow(zoomFactor.value, 1.5) // 以经纬度为单位的小边长，适配地理坐标
            const size2 = 0.00017 / Math.pow(zoomFactor.value, 1.5) // 以经纬度为单位的小边长，适配地理坐标
            const bounds = L.latLngBounds(
                L.latLng(latlng.lat - size1 / 2, latlng.lng - size2 / 2),
                L.latLng(latlng.lat + size1 / 2, latlng.lng + size2 / 2)
            )
            const style = subNodeStyle(feature, false)
            const marker = L.rectangle(bounds, style)
            return marker
        },
        onEachFeature: (feature, layer) => {
            layer.on('mouseover', (e) => {
                if (modifyData.data) {
                    return
                }
                e.target.setStyle(subNodeStyle(feature, true))
            })
            layer.on('mouseout', (e) => {
                if (modifyData.data) {
                    return
                }
                e.target.setStyle(subNodeStyle(feature, false))
            })
        }
    }).addTo(map.value)

}

// 渲染线段图层
const renderLinksLayers = () => {
    if (!(map.value)) return

    // 清除现有图层
    if (linksLayer.value) {
        map.value.removeLayer(linksLayer.value as unknown as L.Layer)
    }

    linksLayer.value = L.geoJSON(geoJsonLinks.value, {
        style: (feature) => {
            if (feature?.geometry.type == 'LineString') {
                return lineStyle(feature, false)
            }
            return {}
        },
        onEachFeature: (feature, layer) => {
            // 连线鼠标移入事件
            layer.on('mouseover', (e) => {
                if (modifyData.data) {//已选中其他
                    return
                }

                linkMouseOverChangeHilight(e.target, feature)
            })
            // 连线鼠标移出事件
            layer.on('mouseout', (e) => {
                if (modifyData.data) {
                    return
                }

                linkMouseOutChangeHilight(e.target, feature)
            })
            // 连线单击事件
            layer.on('click', function (e) {
                if (modeData.mode === "Observer") {//观察者模式
                    topologyData.isGetResults = false
                    const linkName = feature.properties?.name
                    // eventData.setActiveEventName(linkName)
                } else {//修改模式
                    if (modifyData.data) {//已选中其他
                        return
                    }
                    modifyData.setData(feature.properties, "link", [e.originalEvent.clientX, e.originalEvent.clientY], e.target, feature)
                }
            })
        }
    }).addTo(map.value)
}

// 渲染箭头图层
const renderArrowsLayers = (isRenderArrows: boolean = true) => {
    if (!map.value) return

    // 清除现有图层
    if (arrowsLayer.value) {
        map.value.removeLayer(arrowsLayer.value as unknown as L.Layer)
    }

    if (!isRenderArrows) {
        return
    }

    arrowsLayer.value = L.geoJSON(geoJsonArrows.value, {
        style: (feature: GeoJSON.Feature) => {
            if (feature?.geometry.type == 'LineString') {
                return arrowStyle(feature, false)
            }
            return {}
        },
        arrowheads: {
            fill: true,
            size: `${3 * zoomFactor.value}px`,
            opacity: 0.8
        },
        onEachFeature: (feature: GeoJSON.Feature, layer: L.Layer) => {
            // 箭头鼠标移入事件
            layer.on('mouseover', (e) => {
                if (modifyData.data) {//已选中其他
                    return
                }
                // 查找对应的链接
                if (feature.properties && feature.properties.name) {
                    const linkName = feature.properties.name // 获取与箭头对应的链接名
                    linksLayer.value?.eachLayer((linkLayer) => {
                        if (linkLayer instanceof L.Polyline) {
                            const linkFeature = linkLayer.feature
                            if (linkFeature && linkFeature.properties.name === linkName) {
                                linkLayer.setStyle(lineStyle(linkFeature, true))
                            }
                        }
                    })
                }
            })
            // 箭头鼠标移出事件
            layer.on('mouseout', (e) => {
                if (modifyData.data) {//已选中其他
                    return
                }
                // 查找对应的链接
                if (feature.properties && feature.properties.name) {
                    const linkName = feature.properties.name // 获取与箭头对应的链接名
                    linksLayer.value?.eachLayer((linkLayer) => {
                        if (linkLayer instanceof L.Polyline) {
                            const linkFeature = linkLayer.feature
                            if (linkFeature && linkFeature.properties.name === linkName) {
                                linkLayer.setStyle(lineStyle(linkFeature, false))
                            }
                        }
                    })
                }
            })
            // 箭头单击事件
            layer.on('click', function (e) {
                if (feature.properties && feature.properties.name) {
                    if (modeData.mode === "Observer") {//观察者模式
                        topologyData.isGetResults = false
                        const linkName = feature.properties.name // 获取与箭头对应的链接名
                        // eventData.setActiveEventName(linkName)
                    } else {//修改模式
                        if (modifyData.data) {//已选中其他
                            return
                        }
                        const linkName = feature.properties.name // 获取与箭头对应的链接名
                        linksLayer.value?.eachLayer((linkLayer) => {// 遍历link层
                            if (linkLayer instanceof L.Polyline) {
                                const linkFeature = linkLayer.feature
                                if (linkFeature && linkFeature.properties.name === linkName) {
                                    modifyData.setData(linkFeature.properties, "link", [e.originalEvent.clientX, e.originalEvent.clientY], linkLayer, linkFeature)
                                }
                            }
                        })
                    }
                }
            })
        }
    } as any).addTo(map.value)
}

// 渲染节点图层
let nodeClickTimer = null;
const renderNodesLayers = () => {
    if (!map.value) return
    // 清除现有图层
    if (nodesLayer.value) {
        map.value.removeLayer(nodesLayer.value as unknown as L.Layer)
    }

    nodesLayer.value = L.geoJSON(geoJsonNodes.value, {
        pointToLayer: (feature, latlng) => {
            let marker
            if (feature.properties?.type === "Junction" || feature.properties?.type === "storageunit") {
                const style = pointStyle(feature, false) as L.CircleMarkerOptions
                marker = L.circleMarker(latlng, style)
            } else {
                // 返回正方形样式
                const size = 0.00003 // 以经纬度为单位的小边长，适配地理坐标
                const bounds: L.LatLngBoundsExpression = [
                    [latlng.lat - size / 2, latlng.lng - size / 2],
                    [latlng.lat + size / 2, latlng.lng + size / 2],
                ]
                const style = pointStyle(feature, false)
                marker = L.rectangle(bounds, style)
            }

            // 节点鼠标移入事件
            marker.on('mouseover', function (e) {
                const targetLayer = e.target
                if (modifyData.data) {//已选中其他
                    if (modifyData.type === "subcatchments" && modifyData.data.current_outlet != feature.properties?.name
                        || (modifyData.type === "node_next" && modifyData.data.name != feature.properties?.name)
                    ) {
                        // 高亮区域样式
                        targetLayer.setStyle(pointStyle(feature, true))
                    }
                    return
                }
                nodeMouseOverChangeHilight(targetLayer, feature)
            }
            )

            // 节点鼠标移出事件
            marker.on('mouseout', function (e) {
                const targetLayer = e.target
                if (modifyData.data) {
                    if (modifyData.type === "subcatchments" && modifyData.data.current_outlet != feature.properties?.name
                        || (modifyData.type === "node_next" && modifyData.data.name != feature.properties?.name)
                    ) {
                        // 高亮区域样式
                        targetLayer.setStyle(pointStyle(feature, false))
                    }
                    return
                }

                nodeMouseOutChangeHilight(targetLayer, feature)
            })

            // 节点单击事件
            marker.on('click', function (e) {
                clearTimeout(nodeClickTimer);

                nodeClickTimer = setTimeout(() => {
                    if (modeData.mode === "Observer") {//观察者模式
                        const nodeName = feature.properties?.name
                        if (selectedRegionData.selectedPointsName.includes(nodeName)) { // 当前点击的点在框选区域中时，才执行选中效果
                            topologyData.isGetResults = false
                            eventData.setSelectedNodeName(nodeName)
                        }
                    } else {//修改模式

                        if (modifyData.data) {
                            // 如果当前已经选中了子汇水区，则修改子汇水区的出口
                            if (modifyData.type === "subcatchments" && modifyData.data.current_outlet != feature.properties?.name) {
                                // 恢复原始出口的样式
                                subOutletMouseOutChangeHilight(modifyData.targetLayer, modifyData.geoJSONFeature!)
                                // 修改值
                                modifyData.data.current_outlet = feature.properties?.name
                                // 高亮新出口的样式
                                subOutletMouseOverChangeHilight(modifyData.targetLayer, modifyData.geoJSONFeature!)

                                // 修改对应ditch
                                ditchesLayer.value?.eachLayer((ditchLayer) => {
                                    if (ditchLayer instanceof L.Polyline) {
                                        const ditchFeature = ditchLayer.feature
                                        if (ditchFeature && ditchFeature.properties.from_node === modifyData.data.name) {
                                            if (!ditchFeature.properties.initial_to_node) { // 初始值未保存时，保存初始值
                                                ditchFeature.properties.initial_to_node = ditchFeature.properties.to_node
                                            }
                                            ditchFeature.properties.to_node = feature.properties?.name
                                            ditchFeature.geometry.coordinates[1] = feature.geometry.coordinates

                                            renderDitchesLayers()
                                        }
                                    }
                                })

                                modifyData.updateSubOutlet()
                                modifyData.clearData()
                                return
                            }

                            // 如果当前已经选中了节点，则修改该节点的下游节点
                            if (modifyData.type === "node_next" && modifyData.data.current_outlet != feature.properties?.name) {
                                modifyData.data.current_outlet = feature.properties?.name

                                // 修改对应link
                                linksLayer.value?.eachLayer((linkLayer) => {
                                    if (linkLayer instanceof L.Polyline) {
                                        const linkFeature = linkLayer.feature
                                        if (linkFeature && linkFeature.properties.from_node === modifyData.data.name) {
                                            if (!linkFeature.properties.initial_to_node) { // 初始值未保存时，保存初始值
                                                linkFeature.properties.initial_to_node = linkFeature.properties.to_node
                                            }
                                            linkFeature.properties.to_node = feature.properties?.name
                                            linkFeature.geometry.coordinates[1] = feature.geometry.coordinates
                                        }
                                    }
                                })

                                // 修改对应arrow
                                arrowsLayer.value?.eachLayer((arrowLayer) => {
                                    if (arrowLayer instanceof L.Polyline) {
                                        const arrowFeature = arrowLayer.feature
                                        if (arrowFeature && arrowFeature.properties.from_node === modifyData.data.name) {
                                            if (!arrowFeature.properties.initial_to_node) { // 初始值未保存时，保存初始值
                                                arrowFeature.properties.initial_to_node = arrowFeature.properties.to_node
                                            }
                                            arrowFeature.properties.to_node = feature.properties?.name

                                            // 计算新的箭头坐标
                                            const point1 = modifyData.geoJSONFeature.geometry.coordinates
                                            const point2 = feature.geometry.coordinates
                                            const x_diff = (point2[0] - point1[0]) / 3
                                            const y_diff = (point2[1] - point1[1]) / 3
                                            const arrowNode1 = [point1[0] + x_diff, point1[1] + y_diff]
                                            const arrowNode2 = [point2[0] - x_diff, point2[1] - y_diff]

                                            if (!arrowFeature.geometry.initial_coordinates) {
                                                arrowFeature.geometry.initial_coordinates = arrowFeature.geometry.coordinates
                                            }
                                            arrowFeature.geometry.coordinates = [arrowNode1, arrowNode2]
                                        }
                                    }
                                })

                                // 重新渲染这几个图层
                                renderLinksLayers()
                                renderNodesLayers()
                                renderArrowsLayers()

                                // 更细数据
                                modifyData.updateNodeNext()
                                modifyData.clearData()
                                return
                            }

                            return
                        } else {
                            modifyData.setData(feature.properties, "node", [e.originalEvent.clientX, e.originalEvent.clientY], e.target, feature)
                        }
                    }
                }, 300); // 300毫秒内没有再次点击则认为是单击
            })

            // 节点双击事件
            marker.on('dblclick', function (e) {
                clearTimeout(nodeClickTimer); // 双击时清除定时器

                if (modeData.mode === "Modify") {
                    if (!modifyData.data) {
                        // 弹出属性卡片
                        modifyData.setData(feature.properties, "node_next", [e.originalEvent.clientX, e.originalEvent.clientY], e.target, feature);
                    }
                }
            });

            return marker
        }
    }).addTo(map.value)
}

// 渲染子汇水区节点到出口节点连线图层
const renderDitchesLayers = () => {
    if (!map.value) return

    // 清除现有图层
    if (ditchesLayer.value) {
        map.value.removeLayer(ditchesLayer.value as unknown as L.Layer)
    }

    ditchesLayer.value = L.geoJSON(geoJsonDitches.value, {
        style: (feature: GeoJSON.Feature) => {
            if (feature) {
                return ditchStyle(feature, false)
            }
            return {}
        },
        arrowheads: (lastZoomLevel.value > 15) ? {
            fill: true,
            size: `${Math.max(3, 3 * Math.pow(zoomFactor.value, 1.5))}px`, // 箭头大小
            opacity: 1, // 箭头透明度
            positions: 'end', // 箭头位置
            dashArray: null,
            offsets: { end: `${5 * zoomFactor.value}px` }
        } : undefined, // 不渲染箭头
        onEachFeature: (feature: GeoJSON.Feature, layer: L.Layer) => {
            // 连线鼠标移入事件
            layer.on('mouseover', (e) => {
                if (modifyData.data) {
                    return
                }
                e.target.setStyle(ditchStyle(feature, true))
            })
            // 连线鼠标移出事件
            layer.on('mouseout', (e) => {
                if (modifyData.data) {
                    return
                }
                e.target.setStyle(ditchStyle(feature, false))
            })
        }
    } as any).addTo(map.value)
}

// 渲染所有图层
const renderGeoJsonLayers = () => {
    if (!map.value) return

    renderSubsLayers()

    renderLinksLayers()

    // 地图缩放大于15时，渲染箭头
    if (lastZoomLevel.value > 15) {
        renderArrowsLayers(true)
    } else {
        renderArrowsLayers(false)
    }

    renderDitchesLayers()

    renderSubNodesLayers()
    renderNodesLayers()

    // 渲染修改提示
    renderModifyTooltips()
}

// 在地图上渲染对应桑基图节点和子汇水区的别名
const renderSelectedRegionName = (isRender: boolean = true) => {
    if (!map.value || lastZoomLevel.value < 17) return

    // 清除现有图层
    if (renameLablesLayer.value) {
        map.value.removeLayer(renameLablesLayer.value as unknown as L.Layer)
    }

    // 已经渲染了则不再渲染
    if (!isRender) {
        return
    }

    // 创建一个新的 LayerGroup 来存储所有的桑基图节点和子汇水区别名
    renameLablesLayer.value = L.layerGroup()

    let idx = 0
    // 遍历每个节点进行渲染
    for (; idx < selectedRegionData.selectedPoints.length; idx++) {
        const nodeName = selectedRegionData.selectedPointsName[idx]
        if (nodeName === "G60K309" || nodeName === "G60R308" || nodeName === "G60K311"
            || nodeName === "G73R440" || nodeName === "G73R451" || nodeName === "G73R452" || nodeName === "G73R455" || nodeName === "G73R460" || nodeName === "G73F400") {//特殊情况
            continue
        }
        const nodePos = Object.entries(geoJsonNodes.value.features)[geoData.name2IndexMap.nodes.get(nodeName) as number][1].geometry as GeoJSON.Point
        const divIcon = L.marker([nodePos.coordinates[1], nodePos.coordinates[0]], {
            icon: L.divIcon({
                className: "rename-label",
                iconSize: [40, 20], // 设置图标的宽度和高度
                iconAnchor: [20, -10],// 设置图标的偏移量
                html: "<div style='font-size:15px'>" + nodeName + "</div>"
            })
        })
        renameLablesLayer.value.addLayer(divIcon) // 将每个 marker 添加到 LayerGroup 中
    }
    //特殊情况
    if (selectedRegionData.selectedPointsName.indexOf("G73R454") !== -1) {
        const nodeName = "G73F161"
        const node = Object.entries(geoJsonNodes.value.features)[geoData.name2IndexMap.nodes.get(nodeName) as number][1] as GeoJSON.Feature<GeoJSON.Point>
        const divIcon = L.marker([node.geometry.coordinates[1], node.geometry.coordinates[0]], {
            icon: L.divIcon({
                className: "rename-label",
                iconSize: [40, 20], // 设置图标的宽度和高度
                iconAnchor: [20, -10],// 设置图标的偏移量
                html: "<div style='font-size:15px'>" + nodeName + "</div>"
            })
        })
        renameLablesLayer.value.addLayer(divIcon) // 将每个 marker 添加到 LayerGroup 中
    }
    //特殊情况
    if (selectedRegionData.selectedPointsName.indexOf("G60R303") !== -1) {
        const nodeName = "G60R302"
        const node = Object.entries(geoJsonNodes.value.features)[geoData.name2IndexMap.nodes.get(nodeName) as number][1] as GeoJSON.Feature<GeoJSON.Point>
        const divIcon = L.marker([node.geometry.coordinates[1], node.geometry.coordinates[0]], {
            icon: L.divIcon({
                className: "rename-label",
                iconSize: [40, 20], // 设置图标的宽度和高度
                iconAnchor: [20, -10],// 设置图标的偏移量
                html: "<div style='font-size:15px'>" + nodeName + "</div>"
            })
        })
        renameLablesLayer.value.addLayer(divIcon) // 将每个 marker 添加到 LayerGroup 中
    }
    // 遍历每个子汇水区进行渲染
    for (const subcatchment of geoJsonSubs.value.features) {
        if (selectedRegionData.selectedPointsName.indexOf(subcatchment.properties!.current_outlet) !== -1) {
            const key = subcatchment.properties!.name
            const index = renamelist.indexOf(key)
            const name = index !== -1 ? `C${index + 1}` : key
            const subNodeIndex = geoData.name2IndexMap.subcatchments.get(key) as number
            const subNode = Object.entries(geoJsonSubNodes.value.features)[subNodeIndex][1] as GeoJSON.Feature<GeoJSON.Point>
            const divIcon = L.marker([subNode.geometry.coordinates[1], subNode.geometry.coordinates[0]], {
                icon: L.divIcon({
                    className: "rename-label",
                    iconSize: [40, 20], // 设置图标的宽度和高度
                    iconAnchor: [10, -10],// 设置图标的偏移量，相对于图标的左上角
                    html: "<div style='font-size:15px'>" + name + "</div>"
                })
            })
            renameLablesLayer.value.addLayer(divIcon) // 将每个 marker 添加到 LayerGroup 中
        }
    }

    // 将 LayerGroup 添加到地图上
    renameLablesLayer.value.addTo(map.value)
}

// 在地图上为所有修改过的要素渲染小提示
const renderModifyTooltips = () => {
    if (!map.value) return
    // 仅在修改模式或悬浮状态显示
    if (modeData.mode !== 'Modify' && !solutionData.isMouseHover) {
        if (modifyTooltipsLayer.value) {
            map.value.removeLayer(modifyTooltipsLayer.value as unknown as L.Layer)
            modifyTooltipsLayer.value = null
        }
        return
    }

    // 清除旧图层
    if (modifyTooltipsLayer.value) {
        map.value.removeLayer(modifyTooltipsLayer.value as unknown as L.Layer)
    }
    modifyTooltipsLayer.value = L.layerGroup()

    const coordsSet = new Set<string>() // 用于存储已添加提示的坐标

    const addTooltipAt = (coords: number[], html: string) => {
        const [lng, lat] = coords
        const coordsKey = `${lng},${lat}`
        const content = `<div class="modify-tooltip-inner">${html}</div>`
        const marker = L.marker([lat, lng], {
            interactive: false,
            icon: L.divIcon({
                className: 'modify-tooltip',
                iconSize: [140, 60],
                iconAnchor: coordsSet.has(coordsKey) ? [-5, -45] : [-5, -5],
                html: content
            })
        })
        modifyTooltipsLayer.value!.addLayer(marker)
        coordsSet.add(coordsKey)
    }

    let changedProperties = {
        subs: new Map(),
        imperviousness: new Map(),
        links: new Map(),
        nodes: new Map(),
        nextNodes: new Map(),
    };

    // 悬浮的情况
    if (solutionData.isMouseHover) {
        const currentChangedProperties = solutionData.getSolutionChangedPropertiesByIdx(solutionData.mouseHoverIndex)
        currentChangedProperties.forEach(([type, name, attribute, value]) => {
            if (type === "Junction" || type === "storageunit") {
                if (attribute === "current_depth") {
                    changedProperties.nodes.set(`${type}.${name}`, { [attribute]: value })
                } else if (attribute === "current_outlet") {
                    changedProperties.nextNodes.set(`${type}.${name}`, { [attribute]: value })
                }
            } else if (type === "Conduit") {
                changedProperties.links.set(`${type}.${name}`, { [attribute]: value })
            } else if (type === "Subcatchment") {
                if (attribute === "current_outlet") {
                    changedProperties.subs.set(`${type}.${name}`, { [attribute]: value })
                } else if (attribute === "current_imperviousness") {
                    changedProperties.imperviousness.set(`${type}.${name}`, { [attribute]: value })
                }
            }
        });
    } else {
        changedProperties = modifyData.changedProperties
    }

    // node 属性变化 depth
    changedProperties.nodes.forEach((value: any, fullKey: string) => {
        const nodeName = fullKey.split('.')[1]
        const theValue = Object.values(value)[0]

        const nodeIdx = geoData.name2IndexMap.nodes.get(nodeName) as number
        const node = geoData.data.topology.nodes.features[nodeIdx]

        const diffHtml = `Depth: ${node.properties.initial_depth} → ${theValue}`
        const coords = node.geometry.coordinates

        addTooltipAt(coords, diffHtml)
    })

    // node 属性变化 next_node
    changedProperties.nextNodes.forEach((value: any, fullKey: string) => {
        const nodeName = fullKey.split('.')[1]
        const theValue = Object.values(value)[0]

        const nodeIdx = geoData.name2IndexMap.nodes.get(nodeName) as number
        const node = geoData.data.topology.nodes.features[nodeIdx]

        const toNodeName = geoData.name2IndexMap.node2NextNode.get(nodeName)

        const diffHtml = `Downstream junction: </br>${toNodeName} → ${theValue}`
        const coords = node.geometry.coordinates

        addTooltipAt(coords, diffHtml)
    })

    // link 属性变化 diameter
    changedProperties.links.forEach((value: any, fullKey: string) => {
        const linkName = fullKey.split('.')[1]
        const theValue = Object.values(value)[0]

        const linkIdx = geoData.name2IndexMap.links.get(linkName) as number
        const link = geoData.data.topology.links.features[linkIdx]

        const diffHtml = `Diameter: ${link.properties.initial_width} → ${theValue}`
        const coords = [
            (link.geometry.coordinates[0][0] + link.geometry.coordinates[1][0]) / 2,
            (link.geometry.coordinates[0][1] + link.geometry.coordinates[1][1]) / 2
        ]

        addTooltipAt(coords, diffHtml)
    })

    // sub 属性变化 imperviousness
    changedProperties.imperviousness.forEach((value: any, fullKey: string) => {
        const subName = fullKey.split('.')[1]
        const theValue = Object.values(value)[0]

        const subIdx = geoData.name2IndexMap.subcatchments.get(subName) as number
        const sub = geoData.data.topology.subcatchments.features[subIdx]
        const subNode = geoData.data.topology.subnodes.features[subIdx]

        const diffHtml = `Impervious area percentage: ${sub.properties.initial_imperviousness} → ${theValue}`
        const coords = subNode.geometry.coordinates

        addTooltipAt(coords, diffHtml)
    })

    // sub 属性变化 outlet
    changedProperties.subs.forEach((value: any, fullKey: string) => {
        const subName = fullKey.split('.')[1]
        const theValue = Object.values(value)[0]

        const subIdx = geoData.name2IndexMap.subcatchments.get(subName) as number
        const sub = geoData.data.topology.subcatchments.features[subIdx]
        const subNode = geoData.data.topology.subnodes.features[subIdx]

        const diffHtml = `Downstream junction: ${sub.properties.initial_outlet} → ${theValue}`
        const coords = subNode.geometry.coordinates

        addTooltipAt(coords, diffHtml)
    })

    // 添加到地图
    modifyTooltipsLayer.value.addTo(map.value)
}

// 挂载时初始化地图
onMounted(() => {
    initMap()
})

// 初始化地图
const initMap = async () => {
    if (!mapContainer.value) return
    // 初始化 Leaflet 地图 [55.343095, 10.318332], 15  [51.505, -0.09], 13
    map.value = L.map(mapContainer.value, { zoomControl: false }).setView([55.343095, 10.318332], 14)

    // 禁用双击放大
    map.value.doubleClickZoom.disable()

    // 创建自定义的 pane
    map.value.createPane('selectedRegionPane')
    map.value.getPane('selectedRegionPane')!.style.zIndex = '650' // 确保这个 pane 在其他层之上
    map.value.getPane('selectedRegionPane')!.style.pointerEvents = 'none'  // 禁用鼠标事件

    //白色背景
    L.tileLayer('https://api.mapbox.com/styles/v1/zikunrain/cl09ejle0003v14mglm1p9x13/tiles/256/{z}/{x}/{y}@2x?access_token=pk.eyJ1IjoiemlrdW5yYWluIiwiYSI6ImNqeWE2dXJ1djBibmIzY21mMWl5MDljc2wifQ.NMe8T_yYFKIsraDJV4tIPw', {
        maxZoom: 19,
    }).addTo(map.value)

    // 从后端请求地图数据
    await getDataFromBackend()

    // 渲染地图图层
    renderGeoJsonLayers()

    // 如果有坐标，则移动
    if (mapLocationData.mapBounds) {
        map.value.fitBounds(mapLocationData.mapBounds)
    }

    // 绑定事件监听器
    map.value.on('zoomend', handleZoomEnd)
    map.value.on('moveend', handleMoveEnd)

    // 创建模拟中提示信息
    initSimulatingInfoTooltip()
}

// 从后端获取数据
const getDataFromBackend = async () => {
    try {
        // 请求地图数据
        const response1 = await axios.get('http://localhost:4000/get_geojson')
        geoData.setData(response1.data)
        if (geoData.data) {
            // 解析数据
            geoJsonNodes.value = geoData.data.topology.nodes
            geoJsonLinks.value = geoData.data.topology.links
            geoJsonSubs.value = geoData.data.topology.subcatchments
            geoJsonSubNodes.value = geoData.data.topology.subnodes
            geoJsonDitches.value = geoData.data.topology.ditches
            geoJsonArrows.value = geoData.data.arrows
            nodeTotalMax.value = geoData.data.node_total_max
            linkTotalMax.value = geoData.data.link_total_max
            subTotalMax.value = geoData.data.sub_total_max
            nodeEventMax.value = geoData.data.node_event_max
            linkEventMax.value = geoData.data.link_event_max
            subEventMax.value = geoData.data.sub_event_max

            nodeTotalColorScale.domain([30, nodeTotalMax.value])
                .range(["#ffffff", "#0F4C75"])
            nodeEventColorScale.domain([0.05, nodeEventMax.value])
                .range(["#ffffff", "#0F4C75"])
            lineTotalColorScale.domain([30, linkTotalMax.value])
                .range(["#ffffff", "#0F4C75"])
            lineEventColorScale.domain([0.05, linkEventMax.value])
                .range(["#ffffff", "#0F4C75"])
            subTotalColorScale.domain([30, subTotalMax.value])
                .range(["#c3e4f9", "#0F4C75"])
            subEventColorScale.domain([0.05, subEventMax.value])
                .range(["#c3e4f9", "#0F4C75"])
            subHighlightTotalColorScale.domain([30, subTotalMax.value])
                .range(["#c3e4f9", "#0F4C75"])
            subHighlightEventColorScale.domain([0.05, subEventMax.value])
                .range(["#c3e4f9", "#0F4C75"])
            riskValueRadiusFactorTotalScale.domain([30, nodeTotalMax.value])
                .range([0.3, 2])
            riskValueRadiusFactorEventScale.domain([0.05, nodeEventMax.value])
                .range([0.3, 2])
        }

        // 请求拓扑数据
        const response3 = await axios.get('http://localhost:4000/get_topology')
        topologyData.setTopologyData(response3.data)

    } catch (error) {
        console.error('Error fetching points data:', error)
    }
}

// 缩放事件监听器
const handleZoomEnd = () => {
    if (!map.value) return // 确保在处理事件时，map.value 仍然存在

    const currentZoom = map.value.getZoom()

    zoomFactor.value = Math.pow(currentZoom / 14, 2)
    // 重新渲染
    renderSubsLayers()
    renderLinksLayers()
    if (currentZoom > 15) {
        renderArrowsLayers(true)
    } else if (currentZoom <= 15 && lastZoomLevel.value > 15) {
        renderArrowsLayers(false)
    }
    renderDitchesLayers()
    renderSubNodesLayers()
    renderNodesLayers()
    if (selectedRegionData.isSelectedEnd) {
        if (currentZoom > 16) {
            renderSelectedRegionName(true)
        } else {
            renderSelectedRegionName(false)
        }
    }

    lastZoomLevel.value = currentZoom
}

const handleMoveEnd = () => {
    const newVal = map.value?.getBounds()
    if (newVal && !isSyncing) {
        isSyncing = true
        mapLocationData.setMapBounds(newVal)
        isSyncing = false
    }
}

// 模拟中提示信息
const initSimulatingInfoTooltip = () => {
    // 创建工具提示元素
    tooltip = d3.select(tooltipRef.value)
        .style("opacity", 0)
        .style("position", "absolute")
        .style("background-color", "rgba(0, 0, 0, 0.7)")
        .style("color", "#fff")
        .style("padding", "5px")
        .style("border-radius", "5px")
        .style("pointer-events", "none")
        .style("transform", "none")
        .style("white-space", "nowrap")
}

// 设置模拟按钮事件监听
const setupSimulateButtonEventListeners = () => {
    if (!simulateButtonRef.value) return

    const button = d3.select(simulateButtonRef.value)

    button.on('mouseenter', function (event) {
        if (solutionData.isSimulating) {
            showSimulateTooltip(event)
        }
    })

    button.on('mouseleave', () => {
        hideSimulateTooltip()
    })
}

// 移除事件监听
const removeSimulateButtonEventListeners = () => {
    if (simulateButtonRef.value) {
        hideSimulateTooltip()
        d3.select(simulateButtonRef.value).on('mouseenter', null).on('mouseleave', null)
    }
}

const updateSimulateTooltipPosition = () => {
    if (!tooltip || !simulateButtonRef.value) return

    const mapContainer = simulateButtonRef.value.closest('.map-container') // 替换为你的地图容器选择器
    const buttonRect = simulateButtonRef.value.getBoundingClientRect()
    const mapRect = mapContainer.getBoundingClientRect()

    // 计算相对于地图容器的位置
    const relativeLeft = buttonRect.left - mapRect.left
    const relativeTop = buttonRect.bottom - mapRect.top + 5

    tooltip
        .style("left", `${relativeLeft}px`)
        .style("top", `${relativeTop}px`)
        .style("transform", "translateX(-50%)")
}

// 显示 tooltip
const showSimulateTooltip = (event) => {
    if (!tooltip) return
    tooltip
        .html('⏳ Simulation in progress...')
        .style('opacity', 1)
    updateSimulateTooltipPosition()
}

// 隐藏 tooltip
const hideSimulateTooltip = () => {
    if (tooltip) {
        tooltip.style('opacity', 0)
    }
}

// 处理点击事件代码
// 点击定位按钮
const handleLocateButtonClick = () => {
    if (map.value) {
        map.value.setView([55.343095, 10.318332], 14)
        modeData.changeObserverStyle("total")
    }
}

// 开始模拟按钮
const handleSimulateButtonClick = () => {
    modifyData.simulate()
}

// 监听相关代码
{
    // 监听刷新key
    watch(() => solutionData.refreshKey, (newVal, oldVal) => {
        renderGeoJsonLayers()
    })

    // 监听模式，模式更改时，刷新目前修改过的属性的样式
    watch(() => modeData.mode, (newVal, oldVal) => {
        nodesLayer.value?.eachLayer((nodeLayer: L.Layer) => {
            if (nodeLayer instanceof L.CircleMarker || nodeLayer instanceof L.Rectangle) {
                const nodeFeature = nodeLayer.feature
                // if (nodeFeature && modifyData.changedProperties.nodes.has(nodeFeature.properties.type + "." + nodeFeature.properties.name)) {
                if (nodeFeature && modifyData.changedProperties.nodes.has(nodeFeature.properties.type + "." + nodeFeature.properties.name)) {
                    nodeLayer.setStyle(pointStyle(nodeFeature, false))
                }
            }
        })

        linksLayer.value?.eachLayer((linkLayer: L.Layer) => {
            if (linkLayer instanceof L.Polyline) {
                const linkFeature = linkLayer.feature
                const linkName = linkFeature.properties.type + "." + linkFeature.properties.name
                if (linkFeature && modifyData.changedProperties.links.has(linkName)) {
                    linkLayer.setStyle(lineStyle(linkFeature, false))
                }

                // 改变了当前节点的下个节点的情况
                const nodeNextName = "Junction." + linkFeature.properties.from_node
                if (linkFeature && modifyData.changedProperties.nextNodes.has(nodeNextName)) {
                    linkLayer.setStyle(lineStyle(linkFeature, false))
                }
            }
        })
        subsLayer.value?.eachLayer((subLayer: L.Layer) => {
            if (subLayer instanceof L.Polygon) {
                const subFeature = subLayer.feature
                const ImperviousnessName = "Subcatchment." + subFeature.properties.name
                if (subFeature && modifyData.changedProperties.imperviousness.has(ImperviousnessName)) {
                    subLayer.setStyle(polygonStyle(subFeature, false))
                }
            }
        })
        ditchesLayer.value?.eachLayer((ditchLayer: L.Layer) => {
            if (ditchLayer instanceof L.Polyline) {
                const ditchFeature = ditchLayer.feature
                const ditchName = "Subcatchment." + ditchFeature.properties.from_node
                if (ditchFeature && modifyData.changedProperties.subs.has(ditchName)) {
                    ditchLayer.setStyle(ditchStyle(ditchFeature, false))
                }
            }
        })

        renderModifyTooltips()
    })

    // 监听当前样式名字
    watch(() => modeData.observerStyle, (newVal, oldVal) => {
        renderGeoJsonLayers()
    })

    // 监听方案索引
    watch(() => solutionData.solutionIdx, (newVal, oldVal) => {
        renderGeoJsonLayers()
        topologyData.isGetResults = false
        eventData.setSelectedNodeName(null)
    })

    // 监听地图位置
    watch(() => mapLocationData.mapBounds, (newVal, oldVal) => {
        if (newVal && map.value && !isSyncing) {
            isSyncing = true
            map.value.fitBounds(newVal)
            isSyncing = false
        }
    })

    // 监听桑基图中高亮部分 将地图中对应部分也高亮
    watch(() => mapHighlightData.isHighlight, (newVal, oldVal) => {

        const highlightType = mapHighlightData.highlightType
        const highlightData = mapHighlightData.highlightData

        if (highlightType === "node") {
            nodesLayer.value?.eachLayer((nodeLayer: L.Layer) => {
                if (nodeLayer instanceof L.CircleMarker || nodeLayer instanceof L.Rectangle) {
                    const nodeFeature = nodeLayer.feature
                    if (nodeFeature && highlightData && nodeFeature.properties.name === highlightData[0]) {
                        nodeLayer.setStyle(pointStyle(nodeFeature, newVal))
                    }
                }
            })
        } else if (highlightType === "link") {
            linksLayer.value?.eachLayer((linkLayer: L.Layer) => {
                if (linkLayer instanceof L.Polyline) {
                    const linkFeature = linkLayer.feature
                    if (linkFeature && highlightData && linkFeature.properties.name === highlightData[0]) {
                        linkLayer.setStyle(lineStyle(linkFeature, newVal))
                    }
                }
            })
            arrowsLayer.value?.eachLayer((arrowLayer: L.Layer) => {
                if (arrowLayer instanceof L.Polyline) {
                    const arrowFeature = arrowLayer.feature
                    if (arrowFeature && highlightData && arrowFeature.properties.name === highlightData[0]) {
                        arrowLayer.setStyle(arrowStyle(arrowFeature, newVal))
                    }
                }
            })
            nodesLayer.value?.eachLayer((nodeLayer: L.Layer) => {
                if (nodeLayer instanceof L.CircleMarker || nodeLayer instanceof L.Rectangle) {
                    const nodeFeature = nodeLayer.feature
                    if (nodeFeature && highlightData && (nodeFeature.properties.name === highlightData[1] || nodeFeature.properties.name === highlightData[2])) {
                        nodeLayer.setStyle(pointStyle(nodeFeature, newVal))
                    }
                }
            })
        } else if (highlightType === "subcatchment") {
            subsLayer.value?.eachLayer((subLayer: L.Layer) => {
                if (subLayer instanceof L.Polygon) {
                    const subFeature = subLayer.feature
                    if (subFeature && highlightData && subFeature.properties.name === highlightData[0]) {
                        subLayer.setStyle(polygonStyle(subFeature, newVal))
                    }
                }
            })
            subnodesLayer.value?.eachLayer((subnodeLayer: L.Layer) => {
                if (subnodeLayer instanceof L.CircleMarker || subnodeLayer instanceof L.Rectangle) {
                    const subnodeFeature = subnodeLayer.feature
                    if (subnodeFeature && highlightData && subnodeFeature.properties.name === highlightData[1]) {
                        subnodeLayer.setStyle(pointStyle(subnodeFeature, newVal))
                    }
                }
            })
        } else if (highlightType === "ditch") {
            ditchesLayer.value?.eachLayer((ditchLayer: L.Layer) => {
                if (ditchLayer instanceof L.Polyline) {
                    const ditchFeature = ditchLayer.feature
                    if (ditchFeature && highlightData && ditchFeature.properties.from_node === highlightData[1] && ditchFeature.properties.to_node === highlightData[2]) {
                        ditchLayer.setStyle(ditchStyle(ditchFeature, newVal))
                    }
                }
            })
            subsLayer.value?.eachLayer((subLayer: L.Layer) => {
                if (subLayer instanceof L.Polygon) {
                    const subFeature = subLayer.feature
                    if (subFeature && highlightData && subFeature.properties.name === highlightData[1]) {
                        subLayer.setStyle(polygonStyle(subFeature, newVal))
                    }
                }
            })
            nodesLayer.value?.eachLayer((nodeLayer: L.Layer) => {
                if (nodeLayer instanceof L.CircleMarker || nodeLayer instanceof L.Rectangle) {
                    const nodeFeature = nodeLayer.feature
                    if (nodeFeature && highlightData && (nodeFeature.properties.name === highlightData[2])) {
                        nodeLayer.setStyle(pointStyle(nodeFeature, newVal))
                    }
                }
            })
        }
    })

    // 监听是否选择区域，在地图上渲染桑基图别名
    watch(() => selectedRegionData.isSelectedEnd, (newVal, oldVal) => {
        if (newVal && lastZoomLevel.value > 16) {
            renderSelectedRegionName(true)
        } else {
            renderSelectedRegionName(false)
        }
    })

    // 监听框选区域开关
    watch(() => selectedRegionData.isSelectRegion, (newVal, oldVal) => {
        if (newVal) {
            map.value!.on('contextmenu', (e: L.LeafletMouseEvent) => handleMapContextMenu(map.value, geoJsonNodes, e)) // 添加右键点击事件
        } else {
            map.value!.off('contextmenu', (e: L.LeafletMouseEvent) => handleMapContextMenu(map.value, geoJsonNodes, e)) // 移除右键点击事件
        }
    })

    // 监听修改属性的数据
    watch(() => modifyData.data, (newVal, oldVal) => {
        if (!newVal) {//清空时 恢复样式
            const targetLayer = modifyData.targetLayer
            const feature = modifyData.geoJSONFeature
            if (feature!.geometry.type === "Polygon") {
                subMouseOutChangeHilight(targetLayer, feature!)
            } else if (feature!.geometry.type === "LineString") {
                linkMouseOutChangeHilight(targetLayer, feature!)
            } else if (feature!.geometry.type === "Point") {
                nodeMouseOutChangeHilight(targetLayer, feature!)
            }
        }
        renderModifyTooltips()
    })

    // 监听按钮状态变化
    watch(() => solutionData.isSimulating, (newVal, oldVal) => {
        if (newVal) {
            // 按钮提示信息启用时的逻辑
            setupSimulateButtonEventListeners()
        } else {
            // 按钮禁用时的逻辑
            removeSimulateButtonEventListeners()
        }
    })

    // 监听选中节点
    watch(() => eventData.selectedNodeName, (newVal, oldVal) => {
        if (newVal) {
            nodesLayer.value?.eachLayer((nodeLayer: L.Layer) => {
                if (nodeLayer instanceof L.CircleMarker || nodeLayer instanceof L.Rectangle) {
                    const nodeFeature = nodeLayer.feature
                    nodeLayer.setStyle(pointStyle(nodeFeature, false))
                }
            })
        }
    })
}
</script>

<style scoped>
.map-buttons-container1 {
    position: absolute;
    top: 10px;
    left: 10px;
    display: flex;
    flex-direction: column;
    z-index: 1000;
}

.mode-buttons-container {
    display: flex;
    flex-direction: column;
    margin-bottom: 10px;
}

.mode-button {
    width: 30px;
    height: 30px;
    padding: 0;
    cursor: pointer;
    background-color: #fff;
    color: #000;
    border: 2px solid #bdc2c3;
}

.mode-button:first-child {
    border-radius: 4px 4px 0 0;
    border-bottom: 1px solid #bdc2c3;
}

.mode-button:last-child {
    border-radius: 0 0 4px 4px;
    border-top: 1px solid #bdc2c3;
}

.mode-button:hover {
    background-color: #f4f4f4
}

.mode-button-active {
    background-color: #757575;
    color: #2a313a;
}

.mode-button-active:hover {
    background-color: #757575;
    color: #2a313a;
}

.map-button {
    width: 30px;
    height: 30px;
    padding: 0;
    background-color: #fff;
    color: #000;
    border: 2px solid #bdc2c3;
    border-radius: 4px;
    cursor: pointer;
    z-index: 1000;
}

.map-button:hover {
    background-color: #f4f4f4
}

.map-buttons-container2 {
    position: absolute;
    top: 10px;
    left: 40px;
    display: flex;
    flex-direction: column;
    z-index: 1000;
}

.select-container {
    height: 30px;
    border: 2px solid #bdc2c3;
    border-radius: 4px;
}

.select-container-hide {
    opacity: 0;
}

.simulate-button {
    height: 30px;
    width: auto;
    border: 2px solid #bdc2c3;
    border-radius: 4px;
    background-color: #fff;
    color: #000;
    cursor: pointer;
    opacity: 0;
}

.simulate-button-show {
    opacity: 1;
}

.simulate-button:hover {
    background-color: #f4f4f4;
}

.simulate-button-disabled {
    color: #bbbec3;
}

.simulate-button-disabled:hover {
    background-color: #fff;
}
</style>

<style>
.modify-tooltip {
    background: transparent;
    /* leaflet divIcon 外层透明，真正的样式在 inner */
    pointer-events: none;
    /* 不拦截鼠标事件 */
}

.modify-tooltip-inner {
    font-size: 12px;
    line-height: 1.2;
    color: #ffffff;
    background: rgba(0, 0, 0, 0.5);
    width: auto;
    height: auto;
    padding: 5px;
    border-radius: 5px;
    text-align: center;
}
</style>
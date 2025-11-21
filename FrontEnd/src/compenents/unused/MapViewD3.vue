<template>
    <div class="map-container" ref="mapContainer">
    </div>
</template>

<script setup lang="ts">
    import {ref, onMounted, onBeforeUnmount} from 'vue'
    import * as d3 from 'd3'
    import L from 'leaflet'; // 引入 Leaflet
    import 'leaflet/dist/leaflet.css'; // Leaflet 样式

    // // 定义 props
    // const props = defineProps({
    //     nodes: {
    //         type: Object as () => Record<string, { lat: number, lng: number }>, // nodes 类型定义
    //         required: true,
    //     },
    //     links: {
    //         type: Object as () => Record<string, { from_node: string, to_node: string}>, // links 类型定义
    //         required: true,
    //     },
    // });

    // 定义 Node 和 Link 类型
    type Node = {
        type: string,
        id: string,
        longitude: number,
        latitude: number
    };

    type Link = {
        type: string,
        id: string,
        from_node: string,
        to_node: string,
    };

    // type Raingage = []

    type Polygons = {
        longitude: number,
        latitude: number
    }

    type Subcatchment = {
        id: string,
        polygons: Polygons
    }

    type DataResponse = {
        Nodes: Node[],
        Links: Link[],
        Raingages: string[],
        Subcatchments: Subcatchment[]
    };


    const mapContainer = ref<HTMLDivElement | null>(null);
    const map = ref<any>(null);
    const nodesData = ref<Record<string, { lat: number; lng: number }>>({})
    const linksData = ref<Record<string, { from_node: string, to_node: string }>>({})

    const initMap = async () => {
        if (!mapContainer.value) return;
        // 初始化 Leaflet 地图
        map.value = L.map(mapContainer.value).setView([55.343095, 10.318332], 14)

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
        }).addTo(map.value);

        // 动态创建SVG层
        const svgLayer = d3.select(map.value.getPanes().overlayPane).append('svg')
        // const svgLayer = d3.select(mapContainer.value).append('svg')
            // .style('position', 'absolute')
            .style('top', '0px')
            .style('left', '0px')
            .style('width', '100%')
            .style('height', '100%')
        const g = svgLayer.append('g').attr('class', 'leaflet-zoom-hide')

        const resizeSVG = () => {
            if (mapContainer.value) {
                const { width, height } = mapContainer.value.getBoundingClientRect();
                console.log(width, height)
                svgLayer
                    .style('width', `${width}px`)
                    .style('height', `${height}px`);
            }
        }
        // 初始化时调整 SVG 尺寸
        resizeSVG();

        // 从 Python 后端获取数据
        try {
            const response = await fetch('http://localhost:4000/get_geojson'); // 假设后端的 API 地址是这个
            if (response.ok) {
                // 获取并存储数据
                const data: DataResponse = await response.json()
                data.Nodes.forEach(node => {
                    nodesData.value[node.id] = { lat: node.latitude, lng: node.longitude }
                })
                data.Links.forEach(link => {
                    linksData.value[link.id] = { from_node: link.from_node, to_node: link.to_node }
                })
            } else {
                console.error('Failed to fetch points data:', response.status)
            }
        } catch (error) {
            console.error('Error fetching points data:', error)
        }

        // 绘制连线
        const drawLinks = () => {
            const links = d3.select(g.node()).selectAll('.link')
                .data(Object.values(linksData.value))
                .enter()
                .append('line')
                .attr('class', 'link')
                .attr('stroke', 'gray')
                .attr('stroke-width', 2)
                .attr('fill', 'none')
                .attr('opacity', 0.5)

            links.each(function (d) {
                const from = nodesData.value[d.from_node]
                const to = nodesData.value[d.to_node]

                const fromPoint = map.value!.latLngToLayerPoint([from.lat, from.lng])
                const toPoint = map.value!.latLngToLayerPoint([to.lat, to.lng])

                d3.select(this)
                    .attr('x1', fromPoint.x)
                    .attr('y1', fromPoint.y)
                    .attr('x2', toPoint.x)
                    .attr('y2', toPoint.y)
            });
        };

        // 绘制节点
        const drawNodes = () => {
            const nodes = d3.select(g.node()).selectAll('.node')
                .data(Object.values(nodesData.value))
                .enter()
                .append('circle')
                .attr('class', 'node')
                .attr('r', 5)
                .attr('fill', 'red')
                .attr('stroke', 'black')
                .attr('stroke-width', 1);

            nodes.each(function (d) {
                const point = map.value!.latLngToLayerPoint([d.lat, d.lng]);

                d3.select(this)
                    .attr('cx', point.x)
                    .attr('cy', point.y);
            });
        };

        // 初始化时绘制所有连线和节点
        drawLinks()
        drawNodes()

        // 更新函数：当地图移动或缩放时更新位置
        const updatePositions = () => {
            d3.select(g.node()).selectAll('.link').remove();
            d3.select(g.node()).selectAll('.node').remove();
            drawLinks()
            drawNodes()
        }

        // 在地图缩放或平移时更新节点和连线的位置
        map.value.on('moveend zoomend', updatePositions)

        // // 每次窗口尺寸改变时重新调整 SVG 尺寸
        // window.addEventListener('resize', resizeSVG);

    };

    onMounted(() => {

        // 初始化地图
        initMap();
    });


</script>

<style scoped>
.map-container {
    position: relative;
    width: 100%;
    height: 100vh;
}

</style>

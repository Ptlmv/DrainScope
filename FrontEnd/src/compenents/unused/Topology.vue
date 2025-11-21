<template>
  <div class="topology-container" ref="topologyContainer">

  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useTopologyData } from '@/stores/handleTopology'
import * as d3 from "d3";

const topologyData = useTopologyData()

const topologyContainer = ref(null)

let results: TraceResultType

let zoom = 1

let g: d3.Selection<SVGGElement, unknown, null, undefined>

const parentWidth = window.innerWidth * 0.83
const parentHeight = window.innerHeight * 0.41

// svg边距
const marginTop = 20
const marginRight = 20
const marginBottom = 20
const marginLeft = 20
// 四个角的点坐标
let minX = Number.MAX_SAFE_INTEGER
let maxX = Number.MIN_SAFE_INTEGER
let minY = Number.MAX_SAFE_INTEGER
let maxY = Number.MIN_SAFE_INTEGER

const originNodeRadius = 12
const originLinkCircleRadius = 6
const originSubcatchmentHalfWidth = 8
const originLinkWidth = 80
const originMarkWH = 8

// 定义圆弧
const arc = d3.arc()

// onMounted(() => {
//   results = topologyData.results

//   // 计算四个角的点坐标
//   for (let key in results.nodes) {
//     const x = results.nodes[key]['lon_lat'][0]
//     const y = results.nodes[key]['lon_lat'][1]
//     minX = Math.min(minX, x)
//     maxX = Math.max(maxX, x)
//     minY = Math.min(minY, y)
//     maxY = Math.max(maxY, y)
//   }
//   for (let key in results.subcatchments) {
//     const x = results.subcatchments[key]['lon_lat'][0]
//     const y = results.subcatchments[key]['lon_lat'][1]
//     minX = Math.min(minX, x)
//     maxX = Math.max(maxX, x)
//     minY = Math.min(minY, y)
//     maxY = Math.max(maxY, y)
//   }
//   topologyData.setMinMaxXY(minX, maxX, minY, maxY)

//   // const lonlatToXYZoom = 600000
//   // let width = (maxX - minX) * lonlatToXYZoom
//   // let height = (maxY - minY) * lonlatToXYZoom
//   let width, height
//   if (maxX - minX <= maxY - minY) {
//     width = parentWidth
//     height = (width - marginLeft - marginRight) * (maxY - minY) / (maxX - minX) + marginTop + marginBottom
//   } else {
//     height = parentHeight
//     width = (height - marginTop - marginBottom) * (maxX - minX) / (maxY - minY) + marginLeft + marginRight
//   }

//   // 绘制svg
//   const svg = d3.select(topologyContainer.value)
//     .append("svg")
//     .attr("width", parentWidth)
//     .attr("height", parentHeight)
//     .attr("viewBox", [0, 0, parentWidth, parentHeight])

//   g = svg.append("g")

//   // 渲染主要元素
//   renderTopology(width, height)

//   // 设置svg缩放
//   let d3Zoom = d3.zoom()
//     // 设置缩放范围
//     .scaleExtent([1, 3])
//     // 缩放事件回调函数，用于更新x和y轴比例尺并重新绘制图表
//     .on('start', () => { // zoom 事件发生前 将变小手
//       svg.style('cursor', 'pointer')
//     })
//     .on("zoom", function (event: any) {
//       if (zoom != event.transform.k) {//缩放
//         zoom = event.transform.k
//         const newWidth = width * event.transform.k
//         const newHeight = height * event.transform.k

//         // 重新渲染
//         renderTopology(newWidth, newHeight)

//         g.attr("transform", event.transform)
//       } else {//平移
//         g.attr("transform", event.transform)
//       }
//     })
//     .on('end', () => {
//       svg.style('cursor', 'default')
//     })

//   // 将zoom应用到svg元素
//   svg.call(d3Zoom as any)

// })

// const renderTopology = (width: number, height: number) => {
//   // 清空svg
//   g.selectAll("*").remove()

//   const nodeRadius = originNodeRadius / zoom
//   const linkCircleRadius = originLinkCircleRadius / zoom
//   const subcatchmentHalfWidth = originSubcatchmentHalfWidth / zoom

//   // 设置点到画布的映射
//   const xScale = d3.scaleLinear()
//     .domain([minX, maxX])
//     .range([marginLeft, width - marginRight])
//   const yScale = d3.scaleLinear()
//     .domain([minY, maxY])
//     .range([height - marginBottom, marginTop])

//   // 获取连线的角度（相对于y轴正方向）
//   const getLinkAngle = (lon_lat1: number[], lon_lat2: number[]): number => {
//     return Math.atan2(lon_lat1[0] - lon_lat2[0], lon_lat1[1] - lon_lat2[1])
//   }
//   // 从连线中获取对应节点的深度
//   const getNodeDepthFromLonLat = (nodeLonLat: number[]): number => {
//     for (let key in results.nodes) {
//       const node = results.nodes[key]
//       if (node['lon_lat'][0] === nodeLonLat[0] && node['lon_lat'][1] === nodeLonLat[1]) {
//         return node['depth'] ? node['depth'] : 0
//       }
//     }
//     return 0
//   }


//   // 设置svg的宽高  
//   g.attr("width", width)
//     .attr("height", height)
//     .attr("viewBox", [0, 0, width, height])


//   // 绘制节点之间的连线
//   g.selectAll("link")
//     .data(Object.values(topologyData.results.links))
//     .enter()
//     .append("line")
//     .attr("x1", (l) => xScale(l['lon_lat'][0][0]))
//     .attr("y1", (l) => yScale(l['lon_lat'][0][1]))
//     .attr("x2", (l) => xScale(l['lon_lat'][1][0]))
//     .attr("y2", (l) => yScale(l['lon_lat'][1][1]))
//     .attr("stroke", (l) => l.flow >= 0 ? "#fbc308" : "#821131")
//     .attr("stroke-width", (l) => originLinkWidth * Math.abs(l.flow) / zoom)

//   // 定义箭头标记(正向)
//   g.append('defs').append('marker')
//     .attr('id', 'arrow-positive')
//     .attr('viewBox', '0 -5 10 10')
//     .attr('refX', 0)
//     .attr('refY', 0)
//     .attr('markerWidth', originMarkWH / zoom)
//     .attr('markerHeight', originMarkWH / zoom)
//     .attr('orient', 'auto')
//     .append('path')
//     .attr('fill', '#fbc308')
//     .attr('d', 'M0,-5L10,0L0,5L0,0Z');

//   // 定义箭头标记(负向)
//   g.append('defs').append('marker')
//     .attr('id', 'arrow-negative')
//     .attr('viewBox', '0 -5 10 10')
//     .attr('refX', 0)
//     .attr('refY', 0)
//     .attr('markerWidth', originMarkWH / zoom)
//     .attr('markerHeight', originMarkWH / zoom)
//     .attr('orient', 'auto')
//     .append('path')
//     .attr('fill', '#821131')
//     .attr('d', 'M0,-5L10,0L0,5L0,0Z');

//   // 在连线中点绘制箭头
//   g.selectAll('.link-arrow')
//     .data(Object.values(results.links))
//     .enter()
//     .append('line')
//     // .attr('x1', (l) => l.flow >= 0 ? xScale(l.lon_lat[0][0]) : xScale(l.lon_lat[1][0]))
//     // .attr('y1', (l) => l.flow >= 0 ? yScale(l.lon_lat[0][1]) : yScale(l.lon_lat[1][1]))
//     .attr('x1', (l) => (xScale(l.lon_lat[0][0]) + xScale(l.lon_lat[1][0])) / 2 + ((l.flow > 0 ? Math.sign(l.lon_lat[0][0] - l.lon_lat[1][0]) : Math.sign(l.lon_lat[1][0] - l.lon_lat[0][0]))) * 0.01)
//     .attr('y1', (l) => (yScale(l.lon_lat[0][1]) + yScale(l.lon_lat[1][1])) / 2 - ((l.flow > 0 ? Math.sign(l.lon_lat[0][0] - l.lon_lat[1][0]) : Math.sign(l.lon_lat[1][0] - l.lon_lat[0][0]))) * 0.01 * (l.lon_lat[1][1] - l.lon_lat[0][1]) / (l.lon_lat[1][0] - l.lon_lat[0][0]))
//     .attr('x2', (l) => (xScale(l.lon_lat[0][0]) + xScale(l.lon_lat[1][0])) / 2)
//     .attr('y2', (l) => (yScale(l.lon_lat[0][1]) + yScale(l.lon_lat[1][1])) / 2)
//     .style('marker-end', (l) => `url(#arrow-${l.flow >= 0 ? 'positive' : 'negative'})`)
//     .style('stroke', (l) => l.flow >= 0 ? '#fbc308' : '#821131')
//     .style('stroke-width', (l) => {
//       const strokeWidth = originLinkWidth / 2 * Math.abs(l.flow) / zoom
//       return strokeWidth < 0.5 ? 0.5 : strokeWidth
//     });

//   // 绘制节点与子汇水区的连线
//   g.selectAll("subcatchment-link")
//     .data(Object.values(results.subcatchments))
//     .enter()
//     .append("line")
//     .attr("x1", (s) => xScale(s['lon_lat'][0]))
//     .attr("y1", (s) => yScale(s['lon_lat'][1]))
//     .attr("x2", (s) => xScale(results.nodes[s['outlet']]['lon_lat'][0]))
//     .attr("y2", (s) => yScale(results.nodes[s['outlet']]['lon_lat'][1]))
//     .attr("stroke", "#fbc308")
//     .attr("stroke-width", (s) => originLinkWidth * Math.abs(s.runoff) / zoom)

//   // 绘制子汇水区到节点的箭头
//   g.selectAll('.subcatchment-arrow')
//     .data(Object.values(results.subcatchments))
//     .enter()
//     .append('line')
//     .attr('x1', (s) => (xScale(s.lon_lat[0]) + xScale(results.nodes[s.outlet]['lon_lat'][0])) / 2 + Math.sign(s.lon_lat[0] - results.nodes[s.outlet]['lon_lat'][0]) * 0.01)
//     .attr('y1', (s) => (yScale(s.lon_lat[1]) + yScale(results.nodes[s.outlet]['lon_lat'][1])) / 2 - Math.sign(s.lon_lat[0] - results.nodes[s.outlet]['lon_lat'][0]) * 0.01 * (results.nodes[s.outlet]['lon_lat'][1] - s.lon_lat[1]) / (results.nodes[s.outlet]['lon_lat'][0] - s.lon_lat[0]))
//     .attr('x2', (s) => (xScale(s.lon_lat[0]) + xScale(results.nodes[s.outlet]['lon_lat'][0])) / 2)
//     .attr('y2', (s) => (yScale(s.lon_lat[1]) + yScale(results.nodes[s.outlet]['lon_lat'][1])) / 2)
//     .style('marker-end', 'url(#arrow-positive)')
//     .style('stroke', '#fbc308')
//     .style('stroke-width', (s) => {
//       const strokeWidth = originLinkWidth / 2 * Math.abs(s.runoff) / zoom
//       return strokeWidth < 0.5 ? 0.5 : strokeWidth
//     })


//   // 绘制点 外圈
//   g.selectAll("node-outer-circle")
//     .data(Object.values(results.nodes))
//     .enter()
//     .append("circle")
//     .attr("cx", (d) => xScale(d['lon_lat'][0]))
//     .attr("cy", (d) => yScale(d['lon_lat'][1]))
//     // .attr("r", (d) => nodeRadius * Math.sqrt(d.depth ? d.depth : 0))
//     .attr("r", (d) => nodeRadius)
//     .attr("stroke", "#fbc308")
//     .attr("stroke-width", 1 / zoom)
//     .attr("fill", "#fff")
//   // // 绘制点 内圈
//   // g.selectAll("node-inner-circle")
//   //   .data(Object.values(results.nodes).filter(d => d.per_depth !== 0))
//   //   .enter()
//   //   .append("circle")
//   //   .attr("cx", (d) => xScale(d['lon_lat'][0]))
//   //   .attr("cy", (d) => yScale(d['lon_lat'][1]))
//   // //.attr("r", (d) => ((d.per_depth ? d.per_depth : 0) * nodeRadius * Math.sqrt(d.depth ? d.depth : 0)))
//   //   .attr("r", (d) => ((d.per_depth ? d.per_depth : 0) * nodeRadius))
//   //   .attr("stroke", "#fbc308")
//   //   .attr("stroke-width", 1)
//   //   .attr("fill", "#fff")
//   // 绘制内圈扇形 流入
//   g.selectAll('.node-in-arc')
//     .data(Object.values(results.nodes).filter(d => d.per_depth !== 0))
//     .enter()
//     .append('path')
//     .attr('d', d => {
//       return arc({
//         startAngle: d.per_total_inflow ? -Math.PI * 2 * d.per_total_inflow : 0,
//         endAngle: 0,
//         innerRadius: 0,
//         // outerRadius: (d.per_depth ? d.per_depth : 0) * nodeRadius * Math.sqrt(d.depth ? d.depth : 0)
//         outerRadius: (d.per_depth ? d.per_depth : 0) * nodeRadius
//       })
//     })
//     .attr('transform', d => `translate(${xScale(d['lon_lat'][0])},${yScale(d['lon_lat'][1])})`)
//     .attr('fill', '#6f918d')
//   // 绘制内圈扇形 流出
//   g.selectAll('.node-out-arc')
//     .data(Object.values(results.nodes).filter(d => d.per_depth !== 0))
//     .enter()
//     .append('path')
//     .attr('d', d => {
//       return arc({
//         startAngle: 0,
//         endAngle: d.per_total_outflow ? Math.PI * 2 * d.per_total_outflow : 0,
//         innerRadius: 0,
//         // outerRadius: (d.per_depth ? d.per_depth : 0) * nodeRadius * Math.sqrt(d.depth ? d.depth : 0)
//         outerRadius: (d.per_depth ? d.per_depth : 0) * nodeRadius
//       })
//     })
//     .attr('transform', d => `translate(${xScale(d['lon_lat'][0])},${yScale(d['lon_lat'][1])})`)
//     .attr('fill', '#956c68')


//   // 绘制子汇水区
//   g.selectAll("subcatchment")
//     .data(Object.values(results.subcatchments))
//     .enter()
//     .append("rect")
//     .attr("x", (s) => xScale(s['lon_lat'][0]) - subcatchmentHalfWidth)
//     .attr("y", (s) => yScale(s['lon_lat'][1]) - subcatchmentHalfWidth)
//     .attr("width", subcatchmentHalfWidth * 2)
//     .attr("height", subcatchmentHalfWidth * 2)
//     .attr("stroke", "#808080")
//     .attr("stroke-width", 1 / zoom)
//     .attr("fill", "#808080")


//   // 绘制连线入口外圆
//   g.selectAll('.link-in-circle')
//     .data(Object.values(results.links).filter(l => l.per_inflow != -1))
//     .enter()
//     .append('circle')
//     .attr('cx', l => {
//       if (l.flow < 0) {// 逆流
//         // return xScale(l.lon_lat[0][0]) + Math.sin(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[0])) + linkCircleRadius)
//         return xScale(l.lon_lat[0][0]) + Math.sin(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius + linkCircleRadius)
//       } else {
//         // return xScale(l.lon_lat[1][0]) + Math.sin(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[1])) + linkCircleRadius)
//         return xScale(l.lon_lat[1][0]) + Math.sin(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius + linkCircleRadius)
//       }
//     })
//     .attr('cy', l => {
//       if (l.flow < 0) {
//         // return yScale(l.lon_lat[0][1]) - Math.cos(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[0])) + linkCircleRadius)
//         return yScale(l.lon_lat[0][1]) - Math.cos(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius + linkCircleRadius)
//       } else {
//         // return yScale(l.lon_lat[1][1]) - Math.cos(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[1])) + linkCircleRadius)
//         return yScale(l.lon_lat[1][1]) - Math.cos(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius + linkCircleRadius)
//       }
//     })
//     .attr('r', linkCircleRadius)
//     .attr('fill', '#fff')
//     .attr('stroke', '#6f918d')
//     .attr('stroke-width', 1 / zoom)
//   // 绘制连线入口圆弧
//   g.selectAll('.link-in-arc')
//     .data(Object.values(results.links).filter(l => l.flow !== 0 && l.per_inflow != -1))
//     .enter()
//     .append('path')
//     .attr('d', l => {
//       return arc({
//         startAngle: (l.flow > 0 ? getLinkAngle(l['lon_lat'][0], l['lon_lat'][1]) : getLinkAngle(l['lon_lat'][1], l['lon_lat'][0])) - l.per_inflow * Math.PI,
//         endAngle: (l.flow > 0 ? getLinkAngle(l['lon_lat'][0], l['lon_lat'][1]) : getLinkAngle(l['lon_lat'][1], l['lon_lat'][0])) + l.per_inflow * Math.PI,
//         innerRadius: 0,
//         outerRadius: linkCircleRadius
//       })
//     })
//     .attr('transform', l => {
//       if (l.flow < 0) {
//         // return `translate(${xScale(l.lon_lat[0][0]) + Math.sin(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[0])) + linkCircleRadius)},${yScale(l.lon_lat[0][1]) - Math.cos(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[0])) + linkCircleRadius)})`
//         return `translate(${xScale(l.lon_lat[0][0]) + Math.sin(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius + linkCircleRadius)},${yScale(l.lon_lat[0][1]) - Math.cos(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius + linkCircleRadius)})`
//       } else {
//         // return `translate(${xScale(l.lon_lat[1][0]) + Math.sin(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[1])) + linkCircleRadius)},${yScale(l.lon_lat[1][1]) - Math.cos(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[1])) + linkCircleRadius)})`
//         return `translate(${xScale(l.lon_lat[1][0]) + Math.sin(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius + linkCircleRadius)},${yScale(l.lon_lat[1][1]) - Math.cos(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius + linkCircleRadius)})`
//       }
//     })
//     .attr('fill', '#6f918d')
//     .attr('stroke-width', 1 / zoom)

//   // 绘制连线出口外圆
//   g.selectAll('.link-in-circle')
//     .data(Object.values(results.links).filter(l => l.per_outflow != -1))
//     .enter()
//     .append('circle')
//     .attr('cx', l => {
//       if (l.flow < 0) {
//         // return xScale(l.lon_lat[1][0]) + Math.sin(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[1])) + linkCircleRadius)
//         return xScale(l.lon_lat[1][0]) + Math.sin(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius + linkCircleRadius)
//       } else {
//         // return xScale(l.lon_lat[0][0]) + Math.sin(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius * Math. sqrt(getNodeDepthFromLonLat(l.lon_lat[0])) + linkCircleRadius)
//         return xScale(l.lon_lat[0][0]) + Math.sin(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius + linkCircleRadius)
//       }
//     })
//     .attr('cy', l => {
//       if (l.flow < 0) {
//         // return yScale(l.lon_lat[1][1]) - Math.cos(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[1])) + linkCircleRadius)
//         return yScale(l.lon_lat[1][1]) - Math.cos(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius + linkCircleRadius)
//       } else {
//         // return yScale(l.lon_lat[0][1]) - Math.cos(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[0])) + linkCircleRadius)
//         return yScale(l.lon_lat[0][1]) - Math.cos(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius + linkCircleRadius)
//       }
//     })
//     .attr('r', linkCircleRadius)
//     .attr('fill', '#fff')
//     .attr('stroke', '#956c68')
//     .attr('stroke-width', 1 / zoom)
//   // 绘制连线出口圆弧
//   g.selectAll('.link-out-arc')
//     .data(Object.values(results.links).filter(l => l.flow !== 0 && l.per_outflow != -1))
//     .enter()
//     .append('path')
//     .attr('d', l => arc({
//       startAngle: (l.flow > 0 ? getLinkAngle(l['lon_lat'][1], l['lon_lat'][0]) : getLinkAngle(l['lon_lat'][0], l['lon_lat'][1])) - l.per_outflow * Math.PI,
//       endAngle: (l.flow > 0 ? getLinkAngle(l['lon_lat'][1], l['lon_lat'][0]) : getLinkAngle(l['lon_lat'][0], l['lon_lat'][1])) + l.per_outflow * Math.PI,
//       innerRadius: 0,
//       outerRadius: linkCircleRadius
//     }))
//     .attr('transform', l => {
//       if (l.flow < 0) {
//         // return `translate(${xScale(l.lon_lat[1][0]) + Math.sin(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[1])) + linkCircleRadius)},${yScale(l.lon_lat[1][1]) - Math.cos(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[1])) + linkCircleRadius)})`
//         return `translate(${xScale(l.lon_lat[1][0]) + Math.sin(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius + linkCircleRadius)},${yScale(l.lon_lat[1][1]) - Math.cos(getLinkAngle(l.lon_lat[0], l.lon_lat[1])) * (nodeRadius + linkCircleRadius)})`
//       } else {
//         // return `translate(${xScale(l.lon_lat[0][0]) + Math.sin(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[0])) + linkCircleRadius)},${yScale(l.lon_lat[0][1]) - Math.cos(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(l.lon_lat[0])) + linkCircleRadius)})`
//         return `translate(${xScale(l.lon_lat[0][0]) + Math.sin(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius + linkCircleRadius)},${yScale(l.lon_lat[0][1]) - Math.cos(getLinkAngle(l.lon_lat[1], l.lon_lat[0])) * (nodeRadius + linkCircleRadius)})`
//       }
//     })
//     .attr('fill', '#956c68')
//     .attr('stroke-width', 1 / zoom)


//   // 绘制子汇水区到节点连线入口外圆
//   g.selectAll('.subcatchment-out-circle')
//     .data(Object.values(results.subcatchments))
//     .enter()
//     .append('circle')
//     .attr('cx', s => {
//       const lon_lat1 = s['lon_lat']
//       const lon_lat2 = results.nodes[s['outlet']]['lon_lat']
//       // return xScale(lon_lat2[0]) + Math.sin(getLinkAngle(lon_lat1, lon_lat2)) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(lon_lat2)) + linkCircleRadius)
//       return xScale(lon_lat2[0]) + Math.sin(getLinkAngle(lon_lat1, lon_lat2)) * (nodeRadius + linkCircleRadius)
//     })
//     .attr('cy', s => {
//       const lon_lat1 = s['lon_lat']
//       const lon_lat2 = results.nodes[s['outlet']]['lon_lat']
//       // return yScale(lon_lat2[1]) - Math.cos(getLinkAngle(lon_lat1, lon_lat2)) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(lon_lat2)) + linkCircleRadius)
//       return yScale(lon_lat2[1]) - Math.cos(getLinkAngle(lon_lat1, lon_lat2)) * (nodeRadius + linkCircleRadius)
//     })
//     .attr('r', linkCircleRadius)
//     .attr('fill', '#fff')
//     .attr('stroke', '#6f918d')
//     .attr('stroke-width', 1 / zoom)
//   // 绘制子汇水区到节点连线入口圆弧
//   g.selectAll('.subcatchment-out-arc')
//     .data(Object.values(results.subcatchments))
//     .enter()
//     .append('path')
//     .attr('d', s => {
//       const lon_lat1 = s['lon_lat']
//       const lon_lat2 = results.nodes[s['outlet']]['lon_lat']
//       return arc({
//         startAngle: getLinkAngle(lon_lat1, lon_lat2) - s.per_inflow * Math.PI,
//         endAngle: getLinkAngle(lon_lat1, lon_lat2) + s.per_inflow * Math.PI,
//         innerRadius: 0,
//         outerRadius: linkCircleRadius
//       })
//     })
//     .attr('transform', s => {
//       const lon_lat1 = s['lon_lat']
//       const lon_lat2 = results.nodes[s['outlet']]['lon_lat']
//       // return `translate(${xScale(lon_lat2[0]) + Math.sin(getLinkAngle(lon_lat1, lon_lat2)) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(lon_lat2)) + linkCircleRadius)},${yScale(lon_lat2[1]) - Math.cos(getLinkAngle(lon_lat1, lon_lat2)) * (nodeRadius * Math.sqrt(getNodeDepthFromLonLat(lon_lat2)) + linkCircleRadius)})`
//       return `translate(${xScale(lon_lat2[0]) + Math.sin(getLinkAngle(lon_lat1, lon_lat2)) * (nodeRadius + linkCircleRadius)},${yScale(lon_lat2[1]) - Math.cos(getLinkAngle(lon_lat1, lon_lat2)) * (nodeRadius + linkCircleRadius)})`
//     })
//     .attr('fill', '#6f918d')
// }

</script>

<style scoped>
.topology-container {
  width: 100%;
  height: auto;
}
</style>
<!-- 桑基图 -->
<template>
  <div class="sankey-container" ref="sankeyContainer"></div>
</template>

<script setup lang='ts'>
import { ref, reactive, onMounted } from 'vue'
import * as d3 from 'd3'
import * as d3Sankey from 'd3-sankey'
import { useTopologyData } from '@/stores/handleTopology'
import { useEventData, useMapHighlightData } from '@/stores/dataStore'

const eventData = useEventData()
const topologyData = useTopologyData()
const mapHighlightData = useMapHighlightData()

// 特殊节点数据
const area2 = ["G73R440", "G73R450", "G73R451", "G73R452", "G73R453", "G73R454", "G73R460"]
const area1 = ["G60K009", "G60K309", "G60R011", "G60R302", "G60R303", "G60R304", "G60R307", "G60R308"]
const renamelist = [
  "G73R640_7970", "G73R460_8278", "G73R450_8272", "G73R440_8271",
  "G73R451_8273", "G73R455_8277", "G73R454_8276", "G73R452_8274",
  "G73R453_8275", "G73R430_8270", "G73F430_8243", "G73F420_8242",
  "G73F410_8241", "G73F400_8240"
]

let results: TraceResultType

const sankeyContainer = ref(null)

const margin = { top: 30, right: 20, bottom: 10, left: 30 }
const width = window.innerWidth * 0.66 - margin.left - margin.right
const height = window.innerHeight * 0.465 - margin.top - margin.bottom
const leftArrowOffset = 15
const bottomArrowOffset = 65
const topOffset = 60
const nodePadding = 10
const nodeWidth = 15

// 桑基图数据
const data = ref<SankeyData>({
  "nodes": [
  ],
  "links": [
  ]
})

// 节点颜色
const nodeColor = (type: string, name: string): string => {
  if (name === eventData.selectedNodeName) {//选定节点
    return "rgba(0, 134, 139, 0.8)"
  } else if (type === "node") {// 节点
    return "#fff"
  } else if (type === "subcatchment") { // 子汇水区
    return "rgba(211, 228, 235, 0.5)"
  }
  return "000"
}
// 节点鼠标移入颜色
const nodeMouseOverColor = (type: string, name: string): string => {
  if (name === eventData.selectedNodeName) {//选定节点
    return "#00868B"
  } else if (type === "node") {// 节点
    return "#eee"
  } else if (type === "subcatchment") { // 子汇水区
    return "#D3E4EB"
  }
  return "000"
}
// 连线颜色
const linkColor = (type: string): string => {
  if (type === "forward") {// 正流
    return "#D3E4EB"
  } else if (type === "backward") { // 逆流
    return "#F6ADAD"
  } else if (type === "virtual") {  // 虚拟连线
    return "#D9D9D9"
  } else if (type === "sub") { // 子汇水区流向出口
    return "#D3E4EB"
  }
  return "000"
}

// 预处理数据
const calData = () => {
  // 设置0号虚拟节点
  data.value.nodes.push({
    "name": "virtual",
    "index": 0,
    "type": "virtual",
    "isBackwardTaget": false
  })

  // 处理每个节点数据
  for (let key in results.nodes) {
    const node = results.nodes[key]
    // 对应节点数据
    data.value.nodes.push({
      "name": key,
      "index": data.value.nodes.length,
      "type": "node",
      "isBackwardTaget": false
    })
    const inflow = node.total_inflow_value as number
    const outflow = node.total_outflow_value as number
    if (inflow > outflow) {
      // 虚拟节点和节点连线数据
      data.value.links.push({
        "name": key,
        "source": data.value.nodes.length - 1,
        "target": 0,
        "value": inflow - outflow,
        "type": "virtual"
      })
    }
  }

  // 处理每条连线数据
  for (let key in results.links) {
    const link = results.links[key]
    const sourceIdx = data.value.nodes.findIndex(d => d.name === link.from_node)
    const targetIdx = data.value.nodes.findIndex(d => d.name === link.to_node)
    // 节点间连线数据
    data.value.links.push({
      "name": key,
      "source": link.flow_value > 0 ? sourceIdx : targetIdx,
      "target": link.flow_value > 0 ? targetIdx : sourceIdx,
      "value": Math.abs(link.flow_value),
      "type": link.flow_value > 0 ? "forward" : "backward"
    })
    if (link.flow_value < 0) {
      data.value.nodes[sourceIdx].isBackwardTaget = true
    }
  }

  // 处理每个区域数据
  for (let key in results.subcatchments) {
    const sub = results.subcatchments[key]
    // 区域节点数据
    data.value.nodes.push({
      "name": key,
      "index": data.value.nodes.length,
      "type": "subcatchment",
      "isBackwardTaget": false
    })
    // 节点到区域连线数据
    data.value.links.push({
      "name": key,
      "source": data.value.nodes.findIndex(d => d.name === key),
      "target": data.value.nodes.findIndex(d => d.name === sub.outlet),
      "value": sub.flow_value,
      "type": "sub"
    })
  }
}

// 渲染桑基图
const renderSankey = () => {
  let svg = d3.select(sankeyContainer.value).append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)

  // link初步排序规则
  const initialLinkSort = (a: any, b: any) => {
    // 让 type 为 "virtual" 的 link 排在前面
    if (a.type === "virtual" && b.type !== "virtual") return -1
    if (a.type !== "virtual" && b.type === "virtual") return 1
    // 让 type 为 "sub" 的 link 排在前面
    if (a.type === "sub" && b.type !== "sub") return -1
    if (a.type !== "sub" && b.type === "sub") return 1
    if (a.type === "sub" && b.type === "sub") return b.source.index - a.source.index
    // 让 value 为负值的 link 排在前面
    if (a.type === "backward" && b.type !== "backward") return -1
    if (a.type !== "backward" && b.type === "backward") return 1
    if (a.type === "backward" && b.type === "backward") return a.target.index - b.target.index

    return 0
  }

  // node初步排序规则
  const initialNodeSort = (a: any, b: any) => {
    // 让含有逆流link的 node 排在前面
    if (a.isBackwardTaget && !b.isBackwardTaget) return -1
    if (!a.isBackwardTaget && b.isBackwardTaget) return 1

    // 让不含有sub的排在后面
    const aHasSub = a.targetLinks?.forEach((l: any) => {
      if (l.type === "sub") return true
    })
    const bHasSub = b.targetLinks?.forEach((l: any) => {
      if (l.type === "sub") return true
    })
    if (aHasSub && !bHasSub) return -1
    if (!aHasSub && bHasSub) return 1

    let aNoneSubNum = 0
    let bNoneSubNum = 0
    a.targetLinks?.forEach((l: any) => {
      if (l.type != "sub") {
        aNoneSubNum++
      }
    })
    b.targetLinks?.filter((l: any) => {
      if (l.type != "sub") {
        bNoneSubNum++
      }
    })

    return aNoneSubNum - bNoneSubNum
  }

  // 定义桑基图
  const sankey = d3Sankey.sankey()
    .nodeWidth(nodeWidth)
    .nodePadding(nodePadding)
    .nodeAlign(d3Sankey.sankeyLeft)
    .extent([[margin.left + leftArrowOffset, margin.top + topOffset], [width + margin.left, height + margin.top - bottomArrowOffset]])
    .linkSort(initialLinkSort) // link排序
    .nodeSort(initialNodeSort) // node排序

  // 根据桑基图计算节点和连线位置
  const { nodes, links } = sankey({
    nodes: data.value.nodes.map(d => Object.assign({}, d)),
    links: data.value.links.map(d => Object.assign({}, d))
  })

  //移动节点的层级
  nodes.forEach((d: any) => {
    let targetMinLayer = 1000
    d.sourceLinks.forEach((l: any) => {
      if (l.type != "virtual") {
        targetMinLayer = Math.min(l.target.layer, targetMinLayer)
      }
    })
    // console.log(d.name, d.layer, targetMinLayer)
    if (targetMinLayer != 1000 && targetMinLayer - 1 > d.layer) {
      d.layer = targetMinLayer - 1
      d.depth = d.layer - 1
      const sameLayerNode = nodes.filter((node: any) => node.layer === d.layer && node.name != d.name)[0]
      d.x0 = sameLayerNode.x0
      d.x1 = sameLayerNode.x1
    }
  })

  // 对node重新排序
  nodes.sort((a: any, b: any) => {
    // // 对同为sub的node排序
    // if (a.type === "subcatchment" && b.type === "subcatchment") {
    //   // 对应link的target layer越小越前 layer相同index越小越靠前
    //   const aLayer = a.sourceLinks[0].target.layer
    //   const bLayer = b.sourceLinks[0].target.layer
    //   return aLayer === bLayer ? a.index - b.index : aLayer - bLayer

    // 让不含有sub的排在后面
    if (a.type === "node" && b.type === "node" && a.layer === b.layer) {
      const aHasSub = a.targetLinks?.forEach((l: any) => {
        if (l.type === "sub") return true
      })
      const bHasSub = b.targetLinks?.forEach((l: any) => {
        if (l.type === "sub") return true
      })
      if (aHasSub && !bHasSub) return 1
      if (!aHasSub && bHasSub) return -1

      // 让含有sub少的排在前面
      let aNoneSubNum = 0
      let bNoneSubNum = 0
      a.targetLinks?.forEach((l: any) => {
        if (l.type != "sub") {
          aNoneSubNum++
        }
      })
      b.targetLinks?.filter((l: any) => {
        if (l.type != "sub") {
          bNoneSubNum++
        }
      })

      return bNoneSubNum - aNoneSubNum
    }
    return 0
  })

  // 更新桑基图数据
  sankey.update({
    nodes: nodes,
    links: links
  })

  // 维护每个layer最小的Y坐标
  const layerMinYMap = new Map()

  // 调整非sub节点位置
  nodes.forEach((d: any) => {
    if (d.type === "virtual") {
      return
    }
    let newY1 = layerMinYMap.has(d.layer) ? layerMinYMap.get(d.layer) : margin.top + height - bottomArrowOffset
    // 将逆流的节点向上移动
    if (d.isBackwardTaget) {
      d.targetLinks.forEach((l: any) => {
        if (l.type === "backward") {
          newY1 = Math.min(newY1, l.y0 + l.width / 2 - nodePadding)
        }
      })
    }
    d.y0 -= (d.y1 - newY1)
    d.y1 = newY1
    layerMinYMap.set(d.layer, d.y0 - nodePadding)

    // 更新桑基图数据
    sankey.update({
      nodes: nodes,
      links: links
    })
  })

  // 获取最大的layer 同时对每个节点的targetLinks排序
  let maxLayer = 0
  nodes.forEach((d: any) => {
    if (d.type === "node") {
      d.targetLinks?.sort((a: any, b: any) => {
        if (a.type !== "sub" || b.type !== "sub") {
          return a.type === "sub" ? -1 : (b.type === "sub" ? 1 : (a.source.y0 - b.source.y0))
        }
      })
    }
    maxLayer = Math.max(maxLayer, d.layer)
  })

  // 更新桑基图布局
  sankey.update({
    nodes: nodes,
    links: links
  })

  // 再次调整非sub节点的位置 将一些节点上移以避免交叉
  nodes.forEach((d: any) => {
    if (d.type === "node") {
      if (d.sourceLinks.length > 0) {
        const l = d.sourceLinks[d.sourceLinks.length - 1]
        if (l.type === "forward") {
          const height = d.y1 - d.y0
          const newY1 = l.y1 + l.width / 2 - (l.value === l.target.targetLinks[l.target.targetLinks.length - 1].value ? 0 : nodePadding)//若是节点最下面一条link则加上一点偏移量
          if (newY1 < d.y1) {
            d.y1 = newY1
            d.y0 = d.y1 - height
            // 更新sankey布局
            sankey.update({
              nodes: nodes,
              links: links
            })
          }
        }
      }
    }
  })

  // 再次对node重新排序
  nodes.sort((a: any, b: any) => {
    // 对同为sub的node排序
    if (a.type === "subcatchment" && b.type === "subcatchment") {
      // 对应link的target layer越小越前 layer相同y1越小越靠前
      const aLayer = a.sourceLinks[0].target.layer
      const bLayer = b.sourceLinks[0].target.layer
      return aLayer === bLayer ? b.sourceLinks[0].y1 - a.sourceLinks[0].y1 : aLayer - bLayer
    }

    return 0
  })

  // 调整sub节点位置
  let currentMinX = margin.left + width
  const subNodes = nodes.filter((d: any) => d.type === "subcatchment").reverse()
  subNodes.forEach((d: any) => {
    const height = d.y1 - d.y0
    let newX0 = Math.min(currentMinX, d.sourceLinks[0].target.x0) - height - nodePadding * 3
    if (newX0 < margin.left) newX0 = margin.left

    d.y0 = margin.top
    d.y1 = d.y0 + height
    d.x0 = newX0
    d.x1 = newX0 + nodeWidth
    currentMinX = d.x0
  })

  // console.log(nodes);
  // console.log(links);

  // 定义桑基图连线
  const sankeyLink = (d: any) => {
    if (d.type === "virtual") {
      if (d.value !== 0) {
        // 向右往上翘
        let x1 = d.source.x1, y1 = d.y0
        let x2 = d.source.x1 + width / maxLayer / 2, y2 = d.y0 - 5
        const link = d3Sankey.sankeyLinkHorizontal<SankeyNode, SankeyLink>()
          .source((l: any) => [x1, y1])
          .target((l: any) => [x2, y2])
        return link(d)
      } else {
        return ""
      }
    } else if (d.type === "sub") {
      // 获取source和target的坐标
      let x1 = d.source.x0 + (d.source.y1 - d.source.y0) / 2, y1 = margin.top
      let x2 = d.target.x0, y2 = d.y1

      // 计算中间控制点的坐标，这里假设中间点在source的x坐标和target的y坐标之间
      let midX = x1
      let midY = y2

      return `M${x1},${y1} C${midX},${y1} ${midX},${midY} ${x2},${y2}`
    }
    return d3Sankey.sankeyLinkHorizontal()(d)
  }

  // 调整每个节点的x坐标 减少两边空隙
  let minX: number = Infinity, maxX: number = -Infinity
  nodes.forEach((d: any) => {
    minX = Math.min(minX, d.x0)
    maxX = Math.max(maxX, d.x1)
  })
  if (!nodes.find((d: any) => d.type !== "virtual" && d.layer === maxLayer)) {
    maxX -= width / maxLayer / 2
  }

  const xScale = d3.scaleLinear().domain([minX, maxX]).range([margin.left + leftArrowOffset + 10, margin.left + width])
  nodes.forEach((d: any) => {
    d.x0 = xScale(d.x0)
    d.x1 = xScale(d.x1)
  })

  // 绘制非子汇水区连线
  const link = svg.append("g")
    .attr("fill", "none")
    .attr("stroke-opacity", 0.5)
    .selectAll()
    .data(links)
    .join("g")
    .style("mix-blend-mode", "multiply")
  const linkPath = link.append("path")
    .attr("d", (d: any) => sankeyLink(d))
    .attr("stroke", (d: any) => linkColor(d.type))
    .attr("stroke-width", (d: any) => Math.max(1, d.width))
    .on("mouseover", function (event, d: any) {
      d3.select(this).attr("stroke-opacity", 1) // 悬浮时将opacity设置为1
      if (d.type !== "virtual") {
        mapHighlightData.setHighlightData([d.name, d.source.name, d.target.name], (d.type == "sub" ? "ditch" : "link"))
      }
    })
    .on("mouseout", function (event, d: any) {
      d3.select(this).attr("stroke-opacity", 0.5)// 移出时将opacity设置为0.5
      mapHighlightData.clearData()
    });


  // 绘制矩形
  const rect = svg.append("g")
    .selectAll()
    .data(nodes.filter((d: any) => d.type !== "virtual"))
    .join("rect")
    .attr("x", (d: any) => d.x0)
    .attr("y", (d: any) => d.y0)
    .attr("height", (d: any) => d.y1 - d.y0)
    .attr("width", (d: any) => d.x1 - d.x0)
    .attr("stroke", "#000")
    .attr("fill", (d: any) => nodeColor(d.type, d.name))
    .attr("transform", (d: any) => (d.type === "subcatchment") ? `rotate(-90, ${d.x0}, ${d.y0})` : "") // 旋转 subcatchment 节点
    .on("mouseover", function (event, d: any) {
      d3.select(this).attr("fill", (d: any) => nodeMouseOverColor(d.type, d.name)) // 悬浮时将填充颜色设置为黄色或其他颜色
      mapHighlightData.setHighlightData([d.name], d.type)
    })
    .on("mouseout", function (event, d: any) {
      d3.select(this).attr("fill", (d: any) => nodeColor(d.type, d.name)) // 移出时恢复原始颜色
      mapHighlightData.clearData()
    });

  // 绘制点标签
  svg.append("g")
    .selectAll()
    .data(nodes.filter((d: any) => d.type !== "virtual"))
    .join("text")
    .attr("x", (d: any) => {
      if (d.type === "subcatchment") {
        // 子汇水区标签x居中
        return d.x0 + (d.y1 - d.y0) / 2
      } else if (d.type === "virtual") {
        return d.x0 + (d.y1 - d.y0) / 2
      }
      return d.x0 < width / 2 ? d.x1 + 6 : d.x0 - 6
    })
    .attr("y", (d: any) => {
      if (d.type === "subcatchment") {
        // 子汇水区标签y处于正下方
        return d.y0 + nodeWidth
      } else if (d.type === "virtual") {
        return d.y0 + nodeWidth
      }
      return (d.y1 + d.y0) / 2
    })
    .attr("dy", "0.35em")
    .attr("text-anchor", (d: any) => (d.type === "subcatchment" || d.type === "virtual") ? "middle" : (d.x0 < width / 2 ? "start" : "end"))
    .text((d: any) => {
      const index = renamelist.indexOf(d.name);
      return index !== -1 ? `C${index + 1}` : d.name;
    })

  // 定义向下的箭头标记
  svg.append('defs').append('marker')
    .attr('id', 'downArrow') // 箭头的id
    .attr('viewBox', '0 -5 10 10') // 定义视口
    .attr('refX', 10) // 箭头的参考点x坐标
    .attr('refY', 0) // 箭头的参考点y坐标
    .attr('markerWidth', 8) // 箭头的宽度
    .attr('markerHeight', 8) // 箭头的高度
    .attr('orient', 'auto') // 箭头的方向
    .append('path')
    .attr('d', 'M0,-5L10,0L0,5') // 箭头的形状
    .attr('fill', 'none') // 箭头为空心
    .attr('stroke', '#000') // 箭头的边框颜色
    .attr('stroke-width', 1.5); // 箭头的边框宽度
  // 添加向下的箭头
  svg.append("line")
    .attr("x1", margin.left)
    .attr("y1", margin.top - 20)
    .attr("x2", margin.left)
    .attr("y2", height + margin.top) // 箭头的长度
    .attr("stroke", "#000")
    .attr("stroke-width", 2)
    .attr("stroke-dasharray", "5,5")
    .attr("marker-end", "url(#downArrow)"); // 使用定义的箭头标记

  // 定义向右的箭头标记
  svg.append('defs').append('marker')
    .attr('id', 'rightArrow') // 箭头的id
    .attr('viewBox', '0 -5 10 10') // 定义视口
    .attr('refX', 10) // 箭头的参考点x坐标
    .attr('refY', 0) // 箭头的参考点y坐标
    .attr('markerWidth', 8) // 箭头的宽度
    .attr('markerHeight', 8) // 箭头的高度
    .attr('orient', 'auto') // 箭头的方向
    .append('path')
    .attr('d', 'M0,-5L10,0L0,5') // 箭头的形状
    .attr('fill', 'none') // 箭头为空心
    .attr('stroke', '#000') // 箭头的边框颜色
    .attr('stroke-width', 1.5); // 箭头的边框宽度
  // 添加向右的箭头
  svg.append("line")
    .attr("x1", margin.left + 20)
    .attr("y1", height + margin.top)
    .attr("x2", width + margin.left) // 箭头的长度
    .attr("y2", height + margin.top)
    .attr("stroke", "#000")
    .attr("stroke-width", 2)
    .attr("stroke-dasharray", "5,5")
    .attr("marker-end", "url(#rightArrow)"); // 使用定义的箭头标记
  // 在箭头开始部分添加标签
  svg.append("text")
    .attr("x", margin.left + 20) // 标签的x坐标，可以根据需要调整
    .attr("y", height + margin.top - 10) // 标签的y坐标，与箭头开始部分对齐
    .attr("dy", ".35em") // 调整文本的基线位置
    .attr("text-anchor", "start") // 文本锚点设置为end，使文本在x坐标右侧显示
    .text("flow direction"); // 设置标签的文本内容

  // 添加图例
  const legendData = [
    { color: 'rgba(211,228,235,1)', label: 'natural flow' },
    { color: 'rgba(246,173,173,1)', label: 'backflow' },
    { color: '#ccc', label: 'overflow' }
  ];

  const legend = svg.append('g')
    .attr('transform', `translate(${width + margin.left - 110}, ${height + margin.top - 55})`); // 调整图例的位置

  legend.selectAll('rect')
    .data(legendData)
    .enter().append('rect')
    .attr('y', (d, i) => i * 20) // 每个矩形之间的垂直间距
    .attr('width', 30)
    .attr('height', 10)
    .attr('fill', d => d.color);

  legend.selectAll('text')
    .data(legendData)
    .enter().append('text')
    .attr('x', 35) // 文字与矩形的水平间距
    .attr('y', (d, i) => i * 20 + 5) // 文字与矩形的垂直居中对齐
    .attr('dy', '.35em') // 文字垂直调整
    .attr('font-size', 12)
    .text(d => d.label);
}

onMounted(() => {
  // 获取数据
  results = topologyData.results

  // 处理数据
  calData()

  // 渲染桑基图
  renderSankey()
})

</script>

<style scoped>
.sankey-container {
  width: 100%;
  height: 100%;
}

.link {
  fill: none;
  stroke: #000;
  stroke-opacity: .2;
}

.link:hover {
  stroke-opacity: .5;
}
</style>
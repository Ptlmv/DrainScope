<!-- 风险值图 -->
<template>
  <div class="chart-container"
    :class="{ hover: index === solutionData.mouseHoverIndex, active: index === solutionData.solutionIdx }">
    <!-- 图表容器 -->
    <div v-if="!isEmptyShell" ref="chartContainer"></div>
    <div v-else class="loading-chart-container">
      <img class="loading-chart-image" src="/src/assets/Loading.png" alt="Loading..." />
      <p class="loading-chart-text">Simulation in progress...</p>
    </div>
    <!-- 删除按钮 -->
    <div v-if="index !== 0 && !solutionData.isSimulating" class="delete-btn" @click.stop="solutionData.deleteSolution(index)">
      <i class="iconfont icon-cuocha_kuai"></i>
    </div>
  </div>

</template>

<script setup lang='ts'>
import { ref, onMounted, watch,computed } from 'vue'
import * as d3 from 'd3'
import { useSolutionData, useMapHighlightData, useSolutionBarHighlightData } from '@/stores/dataStore'

const solutionData = useSolutionData()
const mapHighlightData = useMapHighlightData()
const solutionBarHighlightData = useSolutionBarHighlightData()

// 接收父组件传来的参数
const props = defineProps(['index'])
const index = props.index

const chartContainer = ref<HTMLElement | null>(null)

// 特殊空壳方案检测
const isEmptyShell = computed(() => {
  return solutionData.isSimulating && index === solutionData.getCurrentEventSolutionData().length - 1
})

onMounted(() => {
  if (!chartContainer.value) return

  const margin = { top: 15, right: 20, bottom: 35, left: 30 }
  const widthScale = 0.17
  const heightScale = 0.22
  const width = window.innerWidth * widthScale - margin.left - margin.right
  const height = window.innerHeight * heightScale - margin.top - margin.bottom

  // 创建 SVG 元素
  const svg = d3.select(chartContainer.value)
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`)

    // 特殊情况：当前正在模拟中，会有一个空壳方案，但是没有数据
  if (solutionData.isSimulating && index === solutionData.getCurrentEventSolutionData().length - 1) {
    return
  }
  
  const data: { name: string, risk: number }[] = solutionData.getRiskValueData(index)

  // X 轴的刻度
  const x = d3.scaleBand()
    .domain(data.map((d, i) => i.toString())) // 使用数据的索引作为 X 轴标签
    .range([0, width])
    .padding(0.1)


  const maxRisk: number = d3.max(data, d => d.risk) as number // 数据的最大值作为 Y 轴的上限
  // Y 轴的刻度
  const y = d3.scaleLinear()
    .domain([0, 1]) // 数据的最大值作为 Y 轴的上限
    .nice()
    .range([height, 0])

    // 创建工具提示元素
  const tooltip = d3.select(document.body)
    .append("div")
    .attr("class", "tooltip")
    .style("opacity", 0)
    .style("position", "absolute")
    .style("background-color", "rgba(0, 0, 0, 0.7)")
    .style("color", "#fff")
    .style("padding", "5px")
    .style("border-radius", "5px")
    .style("pointer-events", "none")
    .style("left", "10px")
    .style("top", "10px")

  // 添加矩形来表示柱子
  svg.selectAll("mybar")
    .data(data)
    .join("rect")
    .attr("id", (d, i) => `mybar${i}`) // 添加唯一标识符
    .attr("x", (d, i) => x(i.toString())!) // X 轴的位置
    .attr("y", d => y(d.risk)!) // Y 轴的位置
    .attr("width", x.bandwidth()) // 柱子的宽度
    .attr("height", d => height - y(d.risk)!) // 柱子的高度
    .attr("fill", d3.rgb(15, 76, 117, 0.7).toString())
    .on("mouseover", (event, d) => { // 鼠标悬浮时事件
      // 显示节点信息
      tooltip.transition()
        .duration(200)
        .style("opacity", .9);

      if (data.indexOf(d) < data.length / 2) {
        // 显示在鼠标右边
        tooltip.style("left", (event.pageX + 15) + "px")
      } else {
        // 显示在鼠标左边
        tooltip.style("left", (event.pageX - tooltip.node()!.getBoundingClientRect().width - 15) + "px")
      }
      tooltip.html(`Name: ${d.name}<br/>Risk Value: ${(d.risk).toFixed(3)}`)
        .style("top", (event.pageY - 28) + "px")

      // 在地图上高亮对应节点
      mapHighlightData.setHighlightData([d.name], "node")

      // 高亮对应节点的柱子
      const idx = data.findIndex(dt => dt.name === d.name)
      solutionBarHighlightData.setSolutionNodeHighlight(idx)
    })
    .on("mouseout", (event, d) => { // 鼠标移出时事件
      // 隐藏节点信息
      tooltip.transition()
        .duration(100)
        .style("opacity", 0)

      // 取消地图节点高亮
      mapHighlightData.clearData()

      // 取消柱子高亮
      solutionBarHighlightData.clearSolutionNodeHighlight()
    })
    .on("click", (event, d) => { // 点击事件
      // 阻止冒泡
      event.stopPropagation()
    })

  // 监听高亮状态
  watch(() => solutionBarHighlightData.isSolutionNodeHighlight, (newVal, oldVal) => {
    if (oldVal === newVal) return
    const idx = solutionBarHighlightData.highlightNodeIdx
    // 改变高亮柱子对应颜色
    if (newVal) {
      svg.select(`#mybar${idx}`)
        .attr("fill", d3.rgb(15, 76, 117, 1).toString())
    } else {
      svg.select(`#mybar${idx}`)
        .attr("fill", d3.rgb(15, 76, 117, 0.7).toString())
    }
  })

  // X 轴
  const xAxis = d3
    .axisBottom(x)
    .tickFormat((x, i) => data[i].name)

  // 绘制 X 轴
  svg.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(xAxis)
    .style("font-size", `${8 - (2 / Math.log(2)) * Math.log(data.length / 7)}px`)
    .selectAll("text") // 选择所有文本元素
    .attr("transform", "rotate(-20)") // 左移10，下移5，旋转-45度

  // 绘制 Y 轴
  svg.append("g")
    .call(d3.axisLeft(y))
})
</script>

<style scoped>
.chart-container {
  width: 17.5vw;
  position: relative;
  border: 2px solid #ccc;
  box-sizing: border-box;
}

.active {
  border: 5px solid #bbb;
  border-radius: 3px;
}

.hover {
  border-color: #bbb;
}

.delete-btn {
  position: absolute;
  top: 3px;
  right: 4px;
  cursor: pointer;
  font-size: 10px;
}

.delete-btn:hover {
  transform: scale(1.2);
}

.loading-chart-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 5px;
  text-align: center;
}

.loading-chart-image {
  width: 50%;
  height: auto;
  opacity: 0.95;
  display: block;
  margin: 0 auto;
  /* 旋转动画（可去掉） */
  animation: rotate 2s linear infinite;
}

@keyframes rotate {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

/* loading 文字 */
.loading-chart-text {
  margin: 0;
  font-weight: bold;
  font-size: calc(12px + 0.6vw);
  line-height: 1.2;
  text-align: center;
  max-width: 90%;
  word-break: keep-all;
}
</style>

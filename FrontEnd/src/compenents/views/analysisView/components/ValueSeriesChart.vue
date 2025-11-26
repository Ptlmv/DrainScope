<!-- 简略的风险值图 -->
<template>
  <div ref="chartContainer" class="chart-container"></div>
</template>

<script setup lang='ts'>
import { ref, onMounted } from 'vue'
import * as d3 from 'd3'
import { useEventData } from '@/stores/dataStore'

const eventData = useEventData()

// 接收父组件传来的参数
const props = defineProps(['index'])
const index = props.index
const eventName = Object.entries(eventData.riskEventsInfo)[index][0]

const beginTime = eventData.riskEventsInfo[eventName].begin_end[0]
const endTime = eventData.riskEventsInfo[eventName].begin_end[1]
const timeSeries = eventData.riskEventsInfo[eventName].value_series

const chartContainer = ref(null)

const data: {
  time: Date;
  value: number;
}[] = []

onMounted(() => {
  const width = innerWidth * 0.08
  const height = innerHeight * 0.05
  const margin = { top: 0, right: 0, bottom: 12, left: 0 }

  const svg = d3.select(chartContainer.value)
    .append('svg')
    .attr('width', width)
    .attr('height', height)

  // 将时间字符串转换为 Date 对象
  const timeParse = d3.timeParse('%Y-%m-%dT%H:%M:%S')
  timeSeries.forEach(d => {
    data.push({
      time: timeParse(d.time) as Date,
      value: d.value
    })
  })

  // 创建 X 轴比例尺
  const xScale = d3.scaleTime()
    .domain([timeParse(beginTime) as Date, timeParse(endTime) as Date])
    .range([margin.left, width - margin.right])

  // 创建x轴
  const xAxis = d3.axisBottom(xScale)
    .tickValues([timeParse(beginTime) as Date, timeParse(endTime) as Date]) // 只显示开始和结束时间
    .tickFormat((d: any) => d3.timeFormat('%m-%d %H:%M')(d))
    .tickSize(3)


  // 绘制x轴
  svg.append('g')
    .attr('transform', `translate(0,${height - margin.bottom})`)
    .call(xAxis)
    .style('font-size', '8px')

  // 调整标签位置
  svg.selectAll('.tick text')
    .attr('transform', (d: any, i: number) => {
      if (i === 0) { // 开始时间标签
        return `translate(22, 0)`
      } else if (i === 1) { // 结束时间标签
        return `translate(-22, 0)`
      }
      return ''
    })

  // 创建 Y 轴比例尺
  const yScale = d3.scaleLinear()
    .domain([d3.min(data, d => d.value) as number, d3.max(data, d => d.value) as number])
    .range([height - margin.bottom, margin.top])

  // 创建线生成器
  const line = d3.line<{ time: Date, value: number }>()
    .x(d => xScale(d.time) as number)
    .y(d => yScale(d.value) as number)
    .curve(d3.curveBasis);

  // 绘制线
  svg.append('path')
    .datum(data)
    .attr('fill', 'none')
    .attr('stroke', 'steelblue')
    .attr('stroke-width', 1.5)
    .attr('d', line)

  // 隐藏 Y 轴
  svg.append('g')
    .attr('transform', `translate(${margin.left}, 0)`)
    .call(d3.axisLeft(yScale))
    .style('opacity', 0) // 通过设置透明度为 0 来隐藏 Y 轴

})

</script>

<style scoped>
.chart-container {
  width: 100%;
  height: 100%;
}
</style>
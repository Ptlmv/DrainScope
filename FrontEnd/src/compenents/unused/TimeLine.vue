<template>
  <div class="timeline-container" ref="timelineContainer">

  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useEventData } from '@/stores/dataStore'
import { useTopologyData } from '@/stores/handleTopology'
import * as d3 from "d3";

const eventData = useEventData()
const topologyData = useTopologyData()

const timelineContainer = ref(null)

onMounted(() => {
  const width = window.innerWidth - 10
  const height = window.innerHeight * 0.04
  const marginTop = 20
  const marginRight = 15
  const marginBottom = 20
  const marginLeft = 15

  // 定义时间格式为 24 小时制
  const timeFormat = d3.timeFormat("%H:%M")

  // 刻度轴上风险点的颜色映射
  const colorScale = d3.scaleLog<string>()
    .domain([0.8, 1])
    .range([d3.interpolatePurples(0.5), d3.interpolatePurples(1)])

  // 设置 x 轴的刻度
  const x = d3.scaleTime()
    .domain([new Date(eventData.getCurrentEvent().begin_end[0]), new Date(eventData.getCurrentEvent().begin_end[1])])
    .range([marginLeft, width - marginRight]);

  // 绘制时间轴
  const svg = d3
    .select(timelineContainer.value)
    .append("svg")
    .attr("width", width)
    .attr("height", height)
    .attr("viewBox", [0, 0, width, height])
    .attr("style", "max-width: 100%; height: auto;")

  // 获取事件的开始和结束时间
  const currentEvent = eventData.getCurrentEvent();
  const startTime = new Date(currentEvent.begin_end[0])
  const endTime = new Date(currentEvent.begin_end[1])

  // 生成每小时的刻度值，并添加开始和结束时间
  const tickValues = d3.timeHours(startTime, endTime)
  tickValues.unshift(startTime); // 添加开始时间
  tickValues.push(endTime); // 添加结束时间

  // 绘制 x 轴
  svg.append("g")
    .attr("transform", `translate(0,${height - marginBottom})`)
    .call(d3.axisBottom(x)
      .tickValues(tickValues) // 使用 tickValues 方法设置刻度值
      .tickFormat((d, idx) => {
        if ((idx == 1 && startTime.getMinutes() > 40) || (idx == tickValues.length - 2 && endTime.getMinutes() < 20)) {
          return ""
        }
        return timeFormat(d as Date)
      }))
    .style("color", "#464646")

  const type = ref<keyof Pick<EventDataType, 'links' | 'nodes'>>(eventData.currentFocalType!)
  // 把深度超过80%的点提取出来
  const data: string[] = currentEvent.time_series.filter((d: string, idx: number) => {
    if ((currentEvent[type.value][eventData.currentFocalName as string].depth.value[idx] / eventData.currentFocalDepth) >= 0.8) {
      return true;
    } else {
      return false;
    }
  })

  //标点
  svg.append('g')
    .selectAll('circle')
    .data(data)
    .join('circle')
    .attr('r', 3)
    .attr('transform', (d: string) => {
      return `translate(${x(new Date(d))}, ${height - marginBottom})`;
    })
    .attr('fill', (d: string) => {
      const idx = currentEvent.time_series.indexOf(d)
      return colorScale(currentEvent[type.value][eventData.currentFocalName as string].depth.value[idx] / eventData.currentFocalDepth)
    })
    .on("mouseover", function () {
      // d3.select(this).attr("fill", "white");
      d3.select(this).attr('r', 5)
    })
    .on("mouseout", function () {
      // d3.select(this).attr('fill', (d: any) => {
      //   const idx = currentEvent.time_series.indexOf(d)
      //   return colorScale(currentEvent[type.value][eventData.currentFocalName as string].depth.value[idx] / eventData.currentFocalDepth)
      // })
      d3.select(this).attr('r', 3)
    })
    .on("click", function (event, d) {
      console.log(d)
    })

})



</script>

<style scoped></style>
<!-- 方案间连线 -->
<template>
    <div class="solution-links-container" ref="solutionLinksContainer">
    </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import * as d3 from 'd3';

import { useSolutionData } from '@/stores/dataStore';
const solutionData = useSolutionData();

const solutionLinksContainer = ref<HTMLElement | null>(null)

// 记录当前列是否被占用
const isUsedRecord: Set<number>[] = []

const getCol = (startIdx: number, endIdx: number) => {
    let col = 0
    // 寻找当前列是否被占用
    for (; col < isUsedRecord.length; col++) {
        let isUsed: boolean = false
        for (let i = startIdx; i < endIdx; i++) {
            if (isUsedRecord[col].has(i)) {
                isUsed = true
                break
            }
        }
        if (!isUsed) {
            break
        }
    }
    // 如果当前列都被占用了，新建一列并添加占用记录
    if (col >= isUsedRecord.length) {
        let set = new Set<number>()
        for (let i = startIdx; i < endIdx; i++) {
            set.add(i)
        }
        isUsedRecord.push(set)
    } else {
        let set = isUsedRecord[col]
        for (let i = startIdx; i < endIdx; i++) {
            set.add(i)
        }
        isUsedRecord[col] = set
    }
    return col + 1
}

onMounted(() => {
    const data = solutionData.solutionLinks;

    const margin = { top: 0, right: 0, bottom: 0, left: 0 }
    const heightScale = 0.22
    const widthScale = 0.03
    const oneChartHeight = window.innerHeight * heightScale
    const width = window.innerWidth * widthScale
    const gapWidth = 18
    const chartNum = solutionData.getCurrentEventSolutionData().length
    const height = oneChartHeight * chartNum + gapWidth * (chartNum - 1)

    const startX = 0
    const chartDivisionHeight = oneChartHeight / 3
    const lineWidth = 10

    // 计算连线起点位置
    const inputYscale = (idx: number) => {
        return (oneChartHeight + gapWidth) * idx + chartDivisionHeight
    }
    // 计算连线终点位置
    const outputYscale = (idx: number) => {
        return inputYscale(idx) + chartDivisionHeight
    }

    // 定义svg
    const svg = d3.select(solutionLinksContainer.value)
        .append("svg")
        .attr("width", width + margin.left + margin.right)
        .attr("height", height + margin.top + margin.bottom)
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`)

    // 定义箭头标记
    svg.append("defs").selectAll("marker")
        .data(["mid"])
        .enter().append("marker")
        .attr("id", String)
        .attr("viewBox", "0 -5 10 10")
        .attr("refX", 5) // 箭头参考点在标记坐标系统中的位置
        .attr("refY", 0)
        .attr("markerWidth", 4) // 箭头标记的宽度
        .attr("markerHeight", 4) // 箭头标记的高度
        .attr("orient", "auto")
        .append("path")
        .attr("d", "M0,-5L8,0L0,5") // 箭头的形状
        .attr("fill", "black")

    // 绘制连线
    for (let startIdx = 0; startIdx < data.length; startIdx++) {
        for (let endIdx of data[startIdx]) {
            // 计算连线起点和终点坐标
            const outputY = outputYscale(startIdx)
            const inputY = inputYscale(endIdx)
            const endX = startX + lineWidth * getCol(startIdx, endIdx)

            // 绘制线段-出口
            svg.append("path")
                .attr("d", `M${startX},${outputY} L${endX},${outputY}`)
                .attr("stroke", "black")
                .attr("stroke-width", 4)

            // 绘制线段-连线
            svg.append("path")
                .attr("d", `M${endX},${outputY - 2} L${endX},${(outputY + inputY) / 2} L${endX},${inputY + 2}`)
                .attr("stroke", "black")
                .attr("stroke-width", 4)
                .attr("marker-mid", "url(#mid)")

            // 绘制线段-入口
            svg.append("path")
                .attr("d", `M${endX},${inputY} L${startX},${inputY}`)
                .attr("stroke", "black")
                .attr("stroke-width", 4)
        }
    }
});
</script>

<style>
.solution-links-container {
    width: 4vw;
    height: auto;
    padding: 10px 0;
}
</style>

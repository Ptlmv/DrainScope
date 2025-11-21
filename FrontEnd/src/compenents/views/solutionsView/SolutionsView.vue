<!-- 方案视图 -->
<template>
    <div ref="containerRef" class="solutions-container" v-if="solutionData.isInitSolution">
        <div class="risk-value-charts-container">
            <!-- 方案列表 -->
            <RiskChart :index="i - 1" v-for="i in useSolutionData().getCurrentEventSolutionData()!.length"
                class="risk-value-chart" @click="() => solutionData.setSolutionIdx(i - 1)"
                @mouseenter="() => solutionData.onSolutionHover(i - 1)"
                @mouseleave="() => solutionData.onSolutionCancelHover(i - 1)" 
                :key="`${i}-${solutionData.refreshKey}`" />
        </div>
        <!-- 方案之间连线 -->
        <SolutionLinks :key="solutionData.refreshKey" />
    </div>
</template>

<script setup lang="ts">
import RiskChart from './components/RiskChart.vue';
import SolutionLinks from './components/SolutionsLinks.vue';

import { useSolutionData } from '@/stores/dataStore';
const solutionData = useSolutionData();

</script>

<style>
.solutions-container {
    width: 22vw;
    display: flex;
    flex-direction: row;
    justify-content: start;
    align-items: flex-start;
    overflow-y: scroll;
    overflow-x: hidden;
}

.risk-value-charts-container {
    /* width: 18vw; */
    max-height: 93.5vh;
    display: flex;
    flex-direction: column;
    justify-content: start;
    align-items: flex-start;
}

.risk-value-chart {
    height: 21.5vh;
    /* width: 17.5vw; */
    border-bottom: 1px solid #ccc;
    flex: none;
    margin: 10px;
    margin-right: 0;
}
</style>
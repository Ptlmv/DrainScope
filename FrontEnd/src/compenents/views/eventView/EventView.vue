<!-- 事件视图 -->
<template>
  <div class="event-info-container">
    <div class="event-options-container">

      <!-- 开启区域选择按钮 -->
      <div class="region-select-container">
        <span>Region Selection</span>
        <div class="switch-container" @click="selectedRegionData.setIsSelectRegion(!selectedRegionData.isSelectRegion)">
          <div class="switch-off-button" :class="{
            'switch-active':
              !selectedRegionData.isSelectRegion
          }">OFF</div>
          <div class="switch-on-button" :class="{
            'switch-active':
              selectedRegionData.isSelectRegion
          }">ON</div>
        </div>
      </div>

      <!-- 选择节点对应的三个事件 -->
      <div class="event-titles-container1">
        <div class="event-titles-container2">
          <div v-for="([eventName, eventInfo], idx) in Object.entries(eventData.riskEventsInfo)">
            <div v-if="eventData.eventsData[eventName]" class="event-title-container"
              :class="{ active: eventData.activeEventName === eventName }" @click="changeEvent(eventName)">
              <div class="event-name-risk-container">
                <div class="event-name">
                  {{ eventName }}
                </div>
                <!-- 对应事件的风险值图 -->
                <ValueSeriesChart :index="idx"></ValueSeriesChart>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 显示选择的节点 -->
      <div class="selected-node-container">
        <span class="selected-node-title">Junction Selection</span>
        <div>
          <div class="selected-node-name" v-if="eventData.selectedNodeName">
            {{ eventData.selectedNodeName }}
          </div>
        </div>
      </div>
    </div>

    <!-- 桑基图 -->
    <div class="event-topology-container">
      <div v-if="topologyData.isGetResults" class="topology-container">
        <SankeyChart :key="topologyData.resultsKey"></SankeyChart>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, computed, watchEffect } from 'vue'
import { useEventData, useModeData, useSelectedRegionData, useSolutionData } from '@/stores/dataStore'
import { useTopologyData } from '@/stores/handleTopology'

import ValueSeriesChart from './components/ValueSeriesChart.vue'
import SankeyChart from './components/SankeyChart.vue'

const eventData = useEventData()
const selectedRegionData = useSelectedRegionData()
const topologyData = useTopologyData()
const modeData = useModeData()
const solutionData = useSolutionData()

onMounted(() => {
  // getRiskEventsData()
})

// 监听事件数据变化，更新数据
watchEffect(() => {
  if (eventData.selectedNodeName && eventData.activeEventName && eventData.eventsData[eventData.activeEventName]) {
    topologyData.traceUpDownSteam(eventData.selectedNodeName, eventData.activeEventName + (solutionData.solutionIdx == 0 ? "" : ("_" + solutionData.solutionIdx)))
  } else {
    topologyData.isGetResults = false
  }
});


// // 获取总的风险事件数据
// const getRiskEventsData = async () => {
//   try {
//     const response = await axios.get('http://localhost:4000/get_riskevents')
//     eventData.setRiskEventsData(response.data)
//   } catch (error) {
//     console.error('Error fetching risk events data:', error);
//   }
// }

// 切换当前显示的风险事件
const changeEvent = (eventName: string) => {
  solutionData.setSolutionIdx(0)
  modeData.changeObserverStyle(eventName)
  eventData.setActiveEventName(eventName)
  topologyData.isGetResults = false
  solutionData.refreshKey++
}
</script>

<style scoped>
.event-info-container {
  display: flex;
  flex-direction: row;
  justify-content: space-around;
  align-items: center;
  width: 78vw;
  height: 47vh;
}

.event-options-container {
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  align-items: center;
  width: 12vw;
  height: 47vh;
  border-right: #ccc 2px solid;
}

.region-select-container {
  width: 10vw;
  height: 5vh;
  padding: 3px 6px;
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
  border: #ccc 2px solid;
}

.switch-container {
  width: 5vw;
  height: 3vh;
  display: flex;
  flex-direction: row;
  border: #ccc 2px solid;
  border-radius: 3px;
}

.switch-container:hover {
  cursor: pointer;
}

.switch-off-button {
  width: 2.5vw;
  height: 3vh;
  display: flex;
  justify-content: center;
  align-items: center;
  border-right: #ccc 2px solid;
}

.switch-on-button {
  width: 2.5vw;
  height: 3vh;
  display: flex;
  justify-content: center;
  align-items: center;
}

.switch-active {
  background-color: #757575;
  color: #2a313a;
}

.event-titles-container1 {
  height: 30vh;
  width: 10vw;
  border: #ccc 2px solid;
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  align-items: center;
  padding: 3px 6px;
}

.event-titles-container2 {
  height: 30vh;
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  align-items: center;
}

.event-title-container {
  width: 8vw;
  margin: auto;
  padding: 3px 6px;
  padding-bottom: 0;
  color: #464646;
  border: #ccc 2px solid;
  border-radius: 3px;
}

.event-title-container:hover {
  cursor: pointer;
  color: #464646;
}

.event-title-container.active {
  /* background-color: #757575; */
  color: #2a313a;
  border: #bbb 5px solid;
}

.event-name-risk-container {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: flex-start;
}

.event-time {
  font-size: 10px;
}

.selected-node-container {
  width: 10vw;
  height: 5vh;
  padding: 3px 6px;
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
  border: #ccc 2px solid;
}

.selected-node-title {
  width: 5vw;
}

.selected-node-name {
  color: #222;
}

.topology-container {
  width: 100%;
  height: 100%;
  overflow: auto;
}

.event-topology-container {
  width: 66vw;
  height: 47vh;
}
</style>
<!-- 整体布局 -->
<template>
  <div class="container1">
    <!-- 菜单栏 -->
    <MenuView class="menu" />
    <div class="container2">
      <div class="container3">
        <!-- 地图视图 -->
        <MapView class="map-view" />
        <!-- 事件视图 -->
        <AnalysisView class="event-info-view" />
      </div>
      <!-- 方案视图 -->
      <ComparisonView />
    </div>
  </div>
  <!-- 修改属性卡片组件 -->
  <ModifyCard />
</template>

<script setup lang="ts">
import MenuView from './views/menuView/MenuView.vue'
import MapView from './views/mapView/MapView.vue'
import AnalysisView from './views/analysisView/AnalysisView.vue';
import ComparisonView from './views/comparisonView/ComparisonView.vue';
import ModifyCard from './views/mapView/ModifyCard.vue';

</script>

<style>
.container1 {
  width: 99vw;
  height: 98vh;
  margin: auto;
  display: flex;
  flex-direction: column;
  border-radius: 10px;
  border: #ccc 2px solid;
}

.menu {
  width: 100%;
  height: 4vh;
  border-bottom: #ccc 2px solid;
}

.container2 {
  display: flex;
  flex-direction: row;
  width: 99vw;
  height: 94vh;
}

.container3 {
  display: flex;
  flex-direction: column;
  border-right: #ccc 2px solid;
  width: 78vw;
}

.map-view {
  width: 78vw;
  height: 47vh;
  border-bottom: #ccc 2px solid;
  z-index: 99;
}

.event-info-view {
  width: 78vw;
  height: 47vh;
}
</style>
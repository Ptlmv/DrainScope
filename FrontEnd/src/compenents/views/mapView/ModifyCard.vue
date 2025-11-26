<!-- 修改属性卡片 -->
<template>
  <div v-if="modifyData.data && modifyData.type !== 'subcatchments' && modifyData.type !== 'node_next'" class="modify-card-conatiner"
    :style="{ left: `${modifyData.clickX}px`, top: `${modifyData.clickY}px` }">
    <div class="modify-card-header" @mousedown="startDrag($event)" @mousemove="onDrag($event)" @mouseup="stopDrag"
      @mouseleave="stopDrag">
      <div class="modify-card-title">
        {{ modifyData.data.type }}
        {{ modifyData.data.name }}
      </div>
      <div class="modify-card-close" @click="clickClose">
        <i class="iconfont icon-cuocha_kuai"></i>
      </div>
    </div>
    <div class="modify-card-body">
      <!-- node depth -->
      <div
        v-if="modifyData.type === 'node' && (modifyData.data.type === 'Junction' || modifyData.data.type === 'StorageUnit')">
        <table border="1">
          <tbody>
            <!-- <tr>
              <td>Initial depth</td>
              <td>
                <input type="number" v-model="modifyData.data.initial_depth" readonly />
              </td>
            </tr> -->
            <tr>
              <td>Depth [{{ modifyData.data.initial_depth }}]
              </td>
              <td>
                <input type="number" v-model="modifyData.data.current_depth" step="0.001" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <!-- node nextNode -->
      <!-- 不显示修改框 -->
      <div
        v-if="modifyData.type === 'node_next' && (modifyData.data.type === 'Junction' || modifyData.data.type === 'StorageUnit')">
        <table border="1">
          <tbody>
            <!-- <tr>
              <td>Initial outlet</td>
              <td>
                <input type="text" v-model="modifyData.data.initial_outlet" readonly />
              </td>
            </tr> -->
            <tr>
              <td>NextNode [{{ modifyData.data.initial_outlet }}]</td>
              <td>
                <input type="text" v-model="modifyData.data.current_outlet" readonly />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <!-- link -->
      <div v-else-if="modifyData.type === 'link' && modifyData.data.type === 'Conduit'">
        <table border="1">
          <tbody>
            <!-- <tr>
              <td>Initial depth</td>
              <td>
                <input type="number" v-model="modifyData.data.initial_depth" readonly />
              </td>
            </tr> -->
            <tr>
              <td>{{ modifyData.data.type === "Conduit" ? "Diameter" : "Width" }} [{{ modifyData.data.initial_width }}]
              </td>
              <td>
                <input type="number" v-model="modifyData.data.current_width" step="0.001" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <!-- subcatchments -->
      <!-- 不显示修改框 -->
      <div v-else-if="modifyData.type === 'subcatchments'">
        <table border="1">
          <tbody>
            <!-- <tr>
              <td>Initial outlet</td>
              <td>
                <input type="text" v-model="modifyData.data.initial_outlet" readonly />
              </td>
            </tr> -->
            <tr>
              <td>Outlet [{{ modifyData.data.initial_outlet }}]</td>
              <td>
                <input type="text" v-model="modifyData.data.current_outlet" readonly />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <!-- imperviousness -->
      <div v-else-if="modifyData.type === 'imperviousness'">
        <table border="1">
          <tbody>
            <tr>
              <td>Impervious Percentage [{{ modifyData.data.initial_imperviousness }}%]
              </td>
              <td>
                <input type="number" v-model="modifyData.data.current_imperviousness" step="0.01" />
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup lang='ts'>
import { ref, reactive, onMounted, watch } from 'vue'

import { useModifyData } from '@/stores/dataStore'

const modifyData = useModifyData()

const isDragging = ref(false)
const dragOffset = reactive({ x: 0, y: 0 })

// 开始拖拽事件
const startDrag = (event: MouseEvent) => {
  event.preventDefault()
  isDragging.value = true
  dragOffset.x = event.clientX - modifyData.clickX
  dragOffset.y = event.clientY - modifyData.clickY
}

// 拖拽事件
const onDrag = (event: MouseEvent) => {
  if (!isDragging.value) return

  event.preventDefault()

  // 计算新的坐标
  let newLeft = event.clientX - dragOffset.x
  let newTop = event.clientY - dragOffset.y

  const screenWidth = window.innerWidth
  const screenHeight = window.innerHeight

  // 获取卡片的宽度和高度
  const cardElement = event.target as HTMLElement
  const cardRect = cardElement.getBoundingClientRect()
  const cardWidth = cardRect.width
  const cardHeight = cardRect.height

  // 确保卡片不超出父容器的左边和上边边界
  if (newLeft < 0) newLeft = 0
  if (newTop < 0) newTop = 0

  // 确保卡片不超出屏幕的右边和下边边界
  if (newLeft + cardWidth > screenWidth) newLeft = screenWidth - cardWidth
  if (newTop + cardHeight > screenHeight) newTop = screenHeight - cardHeight

  modifyData.clickX = newLeft
  modifyData.clickY = newTop
}

// 停止拖拽事件
const stopDrag = () => {
  isDragging.value = false
}

// 点击关闭按钮
const clickClose = () => {
  // 当前输入框为空 直接返回
  if ((modifyData.type == 'node' || modifyData.type == 'link' || modifyData.type == 'imperviousness') && (modifyData.data.current_depth == "")) {
    return
  }

  // 保存修改
  if (modifyData.type === 'subcatchments') {
    modifyData.updateSubOutlet()
  } else if (modifyData.type === 'imperviousness') {
    modifyData.updateSubImperviousness()
  } else if (modifyData.type === 'link') {
    modifyData.updateLinkWidth()
  } else if (modifyData.type === 'node') {
    modifyData.updateNodeDepth()
  }else if (modifyData.type === 'node_next') {
    modifyData.updateNodeNext()
  }
  modifyData.clearData()
}

</script>

<style scoped>
.modify-card-conatiner {
  background-color: #fff;
  position: absolute;
  border-radius: 3px;
  border: 2px solid #000;
  z-index: 100;
}

.modify-card-header {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  border-bottom: 2px solid #000;
  padding: 5px;
}

.modify-card-title {
  font-weight: bold;
  user-select: none;
}

.modify-card-close {
  border-radius: 100%;
  cursor: pointer;
  margin-left: 10px;
}

.modify-card-close:hover {
  scale: 1.2;
}

.modify-card-body {
  padding: 5px;
  display: flex;
  justify-content: center;
}

.modify-card-body table {
  border-spacing: 0;
}

.modify-card-body td {
  padding: 5px 10px;
  vertical-align: middle;
  user-select: none;
}

.modify-card-body td input {
  margin: 0;
  padding: 0;
  border: none;
  /* 去除边框 */
  width: 10vw;
  /* 使输入框宽度占满整个td */
  text-align: left;
  font-size: 16px;
}

.modify-card-body td input:focus {
  outline: none;
  /* 去除聚焦时的默认轮廓 */
}
</style>
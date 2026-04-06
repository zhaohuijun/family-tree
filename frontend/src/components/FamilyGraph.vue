<script setup>
import { ref, onMounted, watch } from 'vue'
import { Network } from 'vis-network'

const props = defineProps(['people', 'relations'])
const emit = defineEmits(['select', 'add-person'])

const container = ref(null)
let network = null

const initNetwork = () => {
  if (!container.value || !props.people.length) return

  const nodes = props.people.map(p => ({
    id: p.id,
    label: p.name,
    color: {
      background: p.gender === '男' ? '#74b9ff' : p.gender === '女' ? '#fd79a8' : '#a29bfe',
      border: p.gender === '男' ? '#0984e3' : p.gender === '女' ? '#e84393' : '#6c5ce7'
    },
    font: { size: 16, face: 'sans-serif' },
    shape: 'box',
    borderRadius: 10,
    margin: 12,
    shadow: true
  }))

  const edges = props.relations.map(r => ({
    from: r.from_id,
    to: r.to_id,
    label: r.relation_type,
    arrows: 'to',
    smooth: { type: 'curvedCW', roundness: 0.2 },
    color: { color: '#636e72' },
    font: { size: 11, align: 'middle' }
  }))

  const options = {
    physics: {
      enabled: true,
      stabilization: { iterations: 100 }
    },
    interaction: {
      hover: true,
      zoomView: true,
      dragView: true,
      dragNodes: true
    },
    nodes: {
      borderWidth: 2
    },
    edges: {
      smooth: true
    }
  }

  network = new Network(container.value, { nodes, edges }, options)

  network.on('click', (params) => {
    if (params.nodes.length > 0) {
      emit('select', params.nodes[0])
    }
  })
}

watch(() => [props.people, props.relations], initNetwork, { deep: true })
onMounted(initNetwork)

const fitNetwork = () => network?.fit({ animation: true })
</script>

<template>
  <div class="graph-section">
    <div class="toolbar">
      <h3>关系图谱</h3>
      <div>
        <button class="btn btn-outline" style="border-color: #ddd; color: #666;" @click="fitNetwork">
          适应屏幕
        </button>
        <button class="btn btn-primary" @click="$emit('add-person')">
          ➕ 添加人物
        </button>
      </div>
    </div>
    <div class="graph-container" ref="container"></div>
    <p class="hint">💡 拖动节点可调整位置，点击节点可查看详情，滚轮缩放</p>
  </div>
</template>

<style scoped>
.graph-section {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.toolbar h3 {
  font-size: 1.1rem;
  color: #333;
}

.toolbar div {
  display: flex;
  gap: 0.5rem;
}

.graph-container {
  flex: 1;
  min-height: 450px;
  height: 0; /* 关键：让 flex:1 生效 */
  border-radius: 10px;
  border: 1px solid #e0e0e0;
  background: white;
}

.hint {
  margin-top: 0.5rem;
  font-size: 0.85rem;
  color: #999;
}
</style>

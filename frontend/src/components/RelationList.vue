<script setup>
import { computed, ref } from 'vue'

const props = defineProps(['relations', 'people'])
const emit = defineEmits(['add', 'delete'])

const activeTab = ref('family') // 'family' | 'spouse'

// 父母子女关系类型
const parentChildTypes = ['父亲', '母亲', '儿子', '女儿', '父', '母', '子', '女']

// 夫妻关系类型
const spouseTypes = ['丈夫', '妻子', '夫', '妻', '配偶', '老公', '老婆']

// 过滤出父母子女关系
const familyRelations = computed(() => {
  return props.relations.filter(r => 
    parentChildTypes.some(type => r.relation_type.includes(type))
  )
})

// 过滤出夫妻关系
const spouseRelations = computed(() => {
  return props.relations.filter(r => 
    spouseTypes.some(type => r.relation_type.includes(type))
  )
})

// 其他关系（不属于上述两类的）
const otherRelations = computed(() => {
  return props.relations.filter(r => {
    const isParentChild = parentChildTypes.some(type => r.relation_type.includes(type))
    const isSpouse = spouseTypes.some(type => r.relation_type.includes(type))
    return !isParentChild && !isSpouse
  })
})

// 当前显示的关系列表
const currentRelations = computed(() => {
  if (activeTab.value === 'family') {
    return familyRelations.value
  } else {
    return spouseRelations.value
  }
})
</script>

<template>
  <div class="relation-section">
    <div class="toolbar">
      <h3>关系列表</h3>
      <button class="btn btn-primary" @click="$emit('add')">➕ 添加关系</button>
    </div>

    <div v-if="relations.length === 0" class="empty-state">
      <div class="icon">🔗</div>
      <p>还没有添加关系</p>
      <p class="small">先添加人物，然后建立他们之间的关系</p>
    </div>

    <div v-else>
      <!-- 标签页切换 -->
      <div class="tabs">
        <button 
          class="tab-btn" 
          :class="{ active: activeTab === 'family' }"
          @click="activeTab = 'family'"
        >
          👨‍👩‍👧‍👦 父母子女关系
          <span class="badge">{{ familyRelations.length }}</span>
        </button>
        <button 
          class="tab-btn" 
          :class="{ active: activeTab === 'spouse' }"
          @click="activeTab = 'spouse'"
        >
          💑 夫妻关系
          <span class="badge">{{ spouseRelations.length }}</span>
        </button>
      </div>

      <!-- 关系列表 -->
      <table class="relation-table">
        <thead>
          <tr>
            <th>人物 A</th>
            <th>关系</th>
            <th>人物 B</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in currentRelations" :key="r.id">
            <td>{{ r.from_name }}</td>
            <td>
              <span class="relation-badge" :class="activeTab === 'family' ? 'badge-blue' : 'badge-pink'">
                {{ r.relation_type }}
              </span>
            </td>
            <td>{{ r.to_name }}</td>
            <td>
              <button class="btn btn-danger btn-sm" @click="$emit('delete', r.id)">删除</button>
            </td>
          </tr>
          <tr v-if="currentRelations.length === 0">
            <td colspan="4" class="empty-row">
              <div class="empty-tab">
                <span class="icon">{{ activeTab === 'family' ? '👨‍👩‍👧‍👦' : '💑' }}</span>
                <p>暂无{{ activeTab === 'family' ? '父母子女' : '夫妻' }}关系</p>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <!-- 其他关系（如果有） -->
      <div v-if="otherRelations.length > 0" class="other-section">
        <h4 class="other-title">
          <span class="icon">👥</span>
          其他关系
          <span class="count">{{ otherRelations.length }}</span>
        </h4>
        <table class="relation-table">
          <thead>
            <tr>
              <th>人物 A</th>
              <th>关系</th>
              <th>人物 B</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in otherRelations" :key="r.id">
              <td>{{ r.from_name }}</td>
              <td><span class="relation-badge badge-gray">{{ r.relation_type }}</span></td>
              <td>{{ r.to_name }}</td>
              <td>
                <button class="btn btn-danger btn-sm" @click="$emit('delete', r.id)">删除</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
}

.toolbar h3 {
  font-size: 1.1rem;
}

/* 标签页样式 */
.tabs {
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.tab-btn {
  flex: 1;
  padding: 0.8rem 1rem;
  border: 2px solid #e0e0e0;
  background: white;
  border-radius: 8px;
  cursor: pointer;
  font-size: 0.95rem;
  font-weight: 500;
  color: #666;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}

.tab-btn:hover {
  border-color: #4a90d9;
  color: #4a90d9;
}

.tab-btn.active {
  border-color: #4a90d9;
  background: #4a90d9;
  color: white;
}

.tab-btn .badge {
  background: rgba(0, 0, 0, 0.15);
  color: inherit;
  padding: 0.15rem 0.5rem;
  border-radius: 10px;
  font-size: 0.8rem;
}

.tab-btn.active .badge {
  background: rgba(255, 255, 255, 0.3);
}

/* 关系表格 */
.relation-table {
  width: 100%;
  background: white;
  border-radius: 10px;
  overflow: hidden;
  border-collapse: collapse;
}

.relation-table th,
.relation-table td {
  padding: 0.8rem 1rem;
  text-align: left;
  border-bottom: 1px solid #eee;
}

.relation-table th {
  background: #f8f9fa;
  font-weight: 600;
  color: #555;
}

.relation-table tr:hover {
  background: #f8f9fa;
}

.btn-sm {
  padding: 0.3rem 0.6rem;
  font-size: 0.8rem;
}

.relation-badge {
  display: inline-block;
  padding: 0.25rem 0.6rem;
  border-radius: 4px;
  font-size: 0.85rem;
  font-weight: 500;
}

.badge-blue {
  background: #e3f2fd;
  color: #1976d2;
}

.badge-pink {
  background: #fce4ec;
  color: #c2185b;
}

.badge-gray {
  background: #f5f5f5;
  color: #666;
}

.empty-row {
  padding: 2rem !important;
}

.empty-tab {
  text-align: center;
  color: #999;
}

.empty-tab .icon {
  font-size: 2rem;
  display: block;
  margin-bottom: 0.5rem;
}

/* 其他关系区域 */
.other-section {
  margin-top: 1.5rem;
  padding-top: 1rem;
  border-top: 2px dashed #e0e0e0;
}

.other-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1rem;
  color: #666;
  margin-bottom: 0.75rem;
}

.other-title .icon {
  font-size: 1.2rem;
}

.other-title .count {
  background: #999;
  color: white;
  font-size: 0.75rem;
  padding: 0.1rem 0.5rem;
  border-radius: 10px;
  margin-left: auto;
}

/* 空状态 */
.empty-state {
  text-align: center;
  padding: 3rem;
  color: #999;
  background: white;
  border-radius: 10px;
}

.empty-state .icon {
  font-size: 3rem;
  margin-bottom: 1rem;
}

.empty-state .small {
  font-size: 0.85rem;
  margin-top: 0.5rem;
}
</style>

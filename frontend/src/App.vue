<script setup>
import { ref, onMounted, computed } from 'vue'
import axios from 'axios'
import FamilyGraph from './components/FamilyGraph.vue'
import PersonList from './components/PersonList.vue'
import RelationList from './components/RelationList.vue'
import PersonModal from './components/PersonModal.vue'
import RelationModal from './components/RelationModal.vue'
import PersonDetailModal from './components/PersonDetailModal.vue'

const API = '/family/api'

const activeTab = ref('graph')
const people = ref([])
const relations = ref([])
const showPersonModal = ref(false)
const showRelationModal = ref(false)
const showDetailModal = ref(false)
const editingPerson = ref(null)
const viewingPersonId = ref(null)

const fetchData = async () => {
  const [pRes, rRes] = await Promise.all([
    axios.get(`${API}/people`),
    axios.get(`${API}/relations`)
  ])
  people.value = pRes.data
  relations.value = rRes.data
}

const openAddPerson = () => {
  editingPerson.value = null
  showPersonModal.value = true
}

const openEditPerson = (person) => {
  editingPerson.value = person
  showPersonModal.value = true
}

const viewPerson = (id) => {
  viewingPersonId.value = id
  showDetailModal.value = true
}

const openAddRelation = () => {
  showRelationModal.value = true
}

const exportData = async () => {
  const res = await axios.get(`${API}/export/excel`, { responseType: 'blob' })
  const blob = new Blob([res.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  // 生成带日期时间的文件名
  const now = new Date()
  const dateStr = now.toISOString().replace(/[:.]/g, '-').slice(0, 19)
  a.download = `家谱数据-${dateStr}.xlsx`
  a.click()
  URL.revokeObjectURL(url)
}

const importData = async (event) => {
  const file = event.target.files[0]
  if (!file) return
  const text = await file.text()
  await axios.post(`${API}/import`, JSON.parse(text))
  await fetchData()
  alert('导入成功！')
}

onMounted(fetchData)
</script>

<template>
  <div class="app">
    <header class="header">
      <h1>🏠 家庭关系图谱</h1>
      <div class="actions">
        <button class="btn btn-outline" @click="exportData">📥 导出</button>
        <label class="btn btn-outline">
          📤 导入
          <input type="file" accept=".json" @change="importData" hidden>
        </label>
      </div>
    </header>

    <nav class="tabs">
      <button :class="{ active: activeTab === 'graph' }" @click="activeTab = 'graph'">
        📊 关系图谱
      </button>
      <button :class="{ active: activeTab === 'people' }" @click="activeTab = 'people'">
        👥 人物列表
      </button>
      <button :class="{ active: activeTab === 'relations' }" @click="activeTab = 'relations'">
        🔗 关系列表
      </button>
    </nav>

    <main class="content">
      <FamilyGraph
        v-if="activeTab === 'graph'"
        :people="people"
        :relations="relations"
        @select="viewPerson"
        @add-person="openAddPerson"
      />

      <PersonList
        v-if="activeTab === 'people'"
        :people="people"
        @add="openAddPerson"
        @select="viewPerson"
      />

      <RelationList
        v-if="activeTab === 'relations'"
        :relations="relations"
        :people="people"
        @add="openAddRelation"
      />
    </main>

    <PersonModal
      v-if="showPersonModal"
      :person="editingPerson"
      :api="API"
      @close="showPersonModal = false"
      @saved="fetchData(); showPersonModal = false"
    />

    <RelationModal
      v-if="showRelationModal"
      :people="people"
      :api="API"
      @close="showRelationModal = false"
      @saved="fetchData(); showRelationModal = false"
    />

    <PersonDetailModal
      v-if="showDetailModal"
      :person-id="viewingPersonId"
      :api="API"
      @close="showDetailModal = false"
      @edit="showDetailModal = false; openEditPerson($event)"
      @refresh="fetchData()"
    />
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: #f5f7fa;
  color: #333;
}

.app {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.header {
  background: linear-gradient(135deg, #4a90d9, #6c5ce7);
  color: white;
  padding: 1rem 2rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.header h1 {
  font-size: 1.5rem;
  font-weight: 600;
}

.actions {
  display: flex;
  gap: 0.5rem;
}

.btn {
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  font-size: 0.9rem;
  transition: all 0.2s;
}

.btn-outline {
  background: transparent;
  border: 1px solid rgba(255,255,255,0.5);
  color: white;
}

.btn-outline:hover {
  background: rgba(255,255,255,0.1);
}

.btn-primary {
  background: #4a90d9;
  color: white;
}

.btn-primary:hover {
  background: #3a7bc8;
}

.btn-danger {
  background: #e74c3c;
  color: white;
}

.btn-danger:hover {
  background: #c0392b;
}

.tabs {
  display: flex;
  background: white;
  border-bottom: 1px solid #e0e0e0;
  padding: 0 2rem;
}

.tabs button {
  padding: 1rem 1.5rem;
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  cursor: pointer;
  font-size: 0.95rem;
  color: #666;
  transition: all 0.2s;
}

.tabs button:hover {
  color: #4a90d9;
}

.tabs button.active {
  color: #4a90d9;
  border-bottom-color: #4a90d9;
}

.content {
  flex: 1;
  padding: 1.5rem 2rem;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.content > * {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 模态框 */
.modal-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal {
  background: white;
  border-radius: 12px;
  width: 90%;
  max-width: 500px;
  max-height: 90vh;
  overflow-y: auto;
  box-shadow: 0 10px 40px rgba(0,0,0,0.2);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid #eee;
}

.modal-header h3 {
  font-size: 1.1rem;
}

.modal-close {
  background: none;
  border: none;
  font-size: 1.5rem;
  cursor: pointer;
  color: #999;
}

.modal-close:hover {
  color: #333;
}

.modal-body {
  padding: 1.5rem;
}

.modal-footer {
  padding: 1rem 1.5rem;
  border-top: 1px solid #eee;
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

/* 表单 */
.form-group {
  margin-bottom: 1rem;
}

.form-group label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
  color: #555;
}

.form-group input,
.form-group select,
.form-group textarea {
  width: 100%;
  padding: 0.6rem 0.8rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 0.95rem;
}

.form-group input:focus,
.form-group select:focus,
.form-group textarea:focus {
  outline: none;
  border-color: #4a90d9;
  box-shadow: 0 0 0 3px rgba(74, 144, 217, 0.1);
}

/* 卡片 */
.card {
  background: white;
  border-radius: 10px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.06);
  transition: transform 0.2s, box-shadow 0.2s;
}

.card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
}

.card-body {
  padding: 1rem 1.25rem;
}

/* 空状态 */
.empty-state {
  text-align: center;
  padding: 3rem;
  color: #999;
}

.empty-state .icon {
  font-size: 3rem;
  margin-bottom: 1rem;
}

/* Badge */
.badge {
  display: inline-block;
  padding: 0.25rem 0.6rem;
  background: #e0e0e0;
  border-radius: 12px;
  font-size: 0.8rem;
  margin: 2px;
}

.badge-primary {
  background: #4a90d9;
  color: white;
}
</style>

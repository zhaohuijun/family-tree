<script setup>
import { ref, computed } from 'vue'
import axios from 'axios'

const props = defineProps(['people', 'api'])
const emit = defineEmits(['close', 'saved'])

const form = ref({
  from_id: '',
  to_id: '',
  relation_type: ''
})

const fromSearch = ref('')
const toSearch = ref('')
const sortBy = ref('name') // 'name' | 'age'

const relationTypes = [
  '父亲', '母亲', '子女', '兄弟', '姐妹',
  '丈夫', '妻子', '爷爷', '奶奶', '外公', '外婆',
  '叔叔', '阿姨', '舅舅', '姑姑',
  '表兄弟', '表姐妹', '堂兄弟', '堂姐妹'
]

// 计算年龄
const getAge = (birthDate) => {
  if (!birthDate) return null
  const birth = new Date(birthDate)
  const today = new Date()
  let age = today.getFullYear() - birth.getFullYear()
  const monthDiff = today.getMonth() - birth.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
    age--
  }
  return age
}

// 中文拼音排序辅助
const pinyinCompare = (a, b) => {
  return a.name.localeCompare(b.name, 'zh-CN')
}

// 过滤和排序人物列表
const filterAndSort = (query) => {
  let result = [...props.people]
  
  // 搜索过滤
  if (query.trim()) {
    const q = query.toLowerCase()
    result = result.filter(p => 
      p.name.toLowerCase().includes(q)
    )
  }
  
  // 排序
  if (sortBy.value === 'name') {
    result.sort(pinyinCompare)
  } else if (sortBy.value === 'age') {
    result.sort((a, b) => {
      const ageA = getAge(a.birth_date)
      const ageB = getAge(b.birth_date)
      if (ageA === null && ageB === null) return 0
      if (ageA === null) return 1
      if (ageB === null) return -1
      return ageB - ageA
    })
  }
  
  return result
}

const fromPeople = computed(() => filterAndSort(fromSearch.value))
const toPeople = computed(() => filterAndSort(toSearch.value))

const save = async () => {
  if (!form.value.from_id || !form.value.to_id || !form.value.relation_type) {
    alert('请填写完整信息')
    return
  }

  try {
    await axios.post(`${props.api}/relations`, form.value)
    emit('saved')
  } catch (e) {
    if (e.response?.data?.error) {
      alert(e.response.data.error)
    }
  }
}
</script>

<template>
  <div class="modal-overlay" @click.self="$emit('close')">
    <div class="modal">
      <div class="modal-header">
        <h3>添加关系</h3>
        <button class="modal-close" @click="$emit('close')">&times;</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label>人物 A</label>
          <div class="select-with-search">
            <input
              v-model="fromSearch"
              type="text"
              placeholder="🔍 搜索..."
              class="mini-search"
            >
            <select v-model="form.from_id" class="person-select">
              <option value="">选择人物</option>
              <option v-for="p in fromPeople" :key="p.id" :value="p.id">
                {{ p.name }}
                <template v-if="p.birth_date"> ({{ p.birth_date }})</template>
              </option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>关系类型</label>
          <select v-model="form.relation_type">
            <option value="">选择关系</option>
            <option v-for="t in relationTypes" :key="t" :value="t">{{ t }}</option>
          </select>
        </div>
        <div class="form-group">
          <label>人物 B</label>
          <div class="select-with-search">
            <input
              v-model="toSearch"
              type="text"
              placeholder="🔍 搜索..."
              class="mini-search"
            >
            <select v-model="form.to_id" class="person-select">
              <option value="">选择人物</option>
              <option v-for="p in toPeople" :key="p.id" :value="p.id">
                {{ p.name }}
                <template v-if="p.birth_date"> ({{ p.birth_date }})</template>
              </option>
            </select>
          </div>
        </div>
        <div class="sort-option">
          <label>排序方式：</label>
          <label class="radio-label">
            <input type="radio" v-model="sortBy" value="name"> 按名字
          </label>
          <label class="radio-label">
            <input type="radio" v-model="sortBy" value="age"> 按年龄
          </label>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" style="background: #eee;" @click="$emit('close')">取消</button>
        <button class="btn btn-primary" @click="save">保存</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.select-with-search {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.mini-search {
  padding: 0.5rem 0.8rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 0.9rem;
}

.mini-search:focus {
  outline: none;
  border-color: #4a90d9;
}

.person-select {
  width: 100%;
  padding: 0.6rem 0.8rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 0.95rem;
  background: white;
}

.sort-option {
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid #eee;
  display: flex;
  align-items: center;
  gap: 1rem;
  font-size: 0.9rem;
  color: #666;
}

.radio-label {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  cursor: pointer;
}

.radio-label input[type="radio"] {
  margin: 0;
}
</style>

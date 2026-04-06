<script setup>
import { ref, computed } from 'vue'

const props = defineProps(['people'])
const emit = defineEmits(['add', 'select'])

const searchQuery = ref('')
const sortBy = ref('age') // 'name' | 'age'

const getGenderClass = (gender) => {
  if (gender === '男') return 'male'
  if (gender === '女') return 'female'
  return ''
}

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

// 过滤和排序后的人物列表
const filteredPeople = computed(() => {
  let result = [...props.people]
  
  // 搜索过滤
  if (searchQuery.value.trim()) {
    const query = searchQuery.value.toLowerCase()
    result = result.filter(p => 
      p.name.toLowerCase().includes(query) ||
      (p.intro && p.intro.toLowerCase().includes(query))
    )
  }
  
  // 排序
  if (sortBy.value === 'name') {
    result.sort(pinyinCompare)
  } else if (sortBy.value === 'age') {
    result.sort((a, b) => {
      const ageA = getAge(a.birth_date)
      const ageB = getAge(b.birth_date)
      // 有年龄的排前面，年龄大的排前面
      if (ageA === null && ageB === null) return 0
      if (ageA === null) return 1
      if (ageB === null) return -1
      return ageB - ageA
    })
  }
  
  return result
})
</script>

<template>
  <div class="person-section">
    <div class="toolbar">
      <h3>人物列表</h3>
      <button class="btn btn-primary" @click="$emit('add')">➕ 添加人物</button>
    </div>

    <!-- 搜索和排序 -->
    <div class="filter-bar">
      <input
        v-model="searchQuery"
        type="text"
        placeholder="🔍 搜索姓名或简介..."
        class="search-input"
      >
      <select v-model="sortBy" class="sort-select">
        <option value="name">按名字排序</option>
        <option value="age">按年龄排序</option>
      </select>
    </div>

    <div v-if="people.length === 0" class="empty-state">
      <div class="icon">👥</div>
      <p>还没有添加人物</p>
      <p class="small">点击上方"添加人物"开始创建</p>
    </div>

    <div v-else-if="filteredPeople.length === 0" class="empty-state">
      <div class="icon">🔍</div>
      <p>没有找到匹配的人物</p>
      <p class="small">尝试其他搜索词</p>
    </div>

    <div v-else class="person-grid">
      <div
        v-for="person in filteredPeople"
        :key="person.id"
        class="card person-card"
        :class="getGenderClass(person.gender)"
        @click="$emit('select', person.id)"
      >
        <div class="card-body">
          <h4>{{ person.name }}</h4>
          <p class="meta">
            {{ person.gender || '未知性别' }}
            <span v-if="person.birth_date">· {{ person.birth_date }}</span>
          </p>
          <p v-if="person.intro" class="intro">{{ person.intro }}</p>
        </div>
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

.filter-bar {
  display: flex;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.search-input {
  flex: 1;
  padding: 0.6rem 1rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 0.95rem;
}

.search-input:focus {
  outline: none;
  border-color: #4a90d9;
  box-shadow: 0 0 0 3px rgba(74, 144, 217, 0.1);
}

.sort-select {
  padding: 0.6rem 1rem;
  border: 1px solid #ddd;
  border-radius: 6px;
  font-size: 0.95rem;
  background: white;
  cursor: pointer;
  min-width: 130px;
}

.sort-select:focus {
  outline: none;
  border-color: #4a90d9;
}

.person-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 1rem;
}

.person-card {
  cursor: pointer;
  border-left: 4px solid #a29bfe;
}

.person-card.male {
  border-left-color: #74b9ff;
}

.person-card.female {
  border-left-color: #fd79a8;
}

.person-card h4 {
  font-size: 1rem;
  margin-bottom: 0.25rem;
}

.person-card .meta {
  font-size: 0.85rem;
  color: #888;
}

.person-card .intro {
  font-size: 0.85rem;
  color: #666;
  margin-top: 0.5rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.empty-state {
  text-align: center;
  padding: 3rem;
  color: #999;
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

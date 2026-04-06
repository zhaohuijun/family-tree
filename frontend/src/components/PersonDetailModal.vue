<script setup>
import { ref, watch, onMounted } from 'vue'
import axios from 'axios'

const props = defineProps(['personId', 'api'])
const emit = defineEmits(['close', 'edit', 'refresh'])

const person = ref(null)
const loading = ref(true)

const fetchPerson = async () => {
  loading.value = true
  const res = await axios.get(`${props.api}/people/${props.personId}`)
  person.value = res.data
  loading.value = false
}

watch(() => props.personId, fetchPerson, { immediate: true })

const deletePerson = async () => {
  if (!confirm('确定要删除这个人物吗？相关的照片和关系也会被删除。')) return
  await axios.delete(`${props.api}/people/${props.personId}`)
  emit('refresh')
  emit('close')
}

const uploadPhoto = async (event) => {
  const file = event.target.files[0]
  if (!file) return

  const formData = new FormData()
  formData.append('photo', file)

  await axios.post(`${props.api}/photos/${props.personId}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })

  await fetchPerson()
}

const deletePhoto = async (id) => {
  if (!confirm('确定要删除这张照片吗？')) return
  await axios.delete(`${props.api}/photos/${id}`)
  await fetchPerson()
}
</script>

<template>
  <div class="modal-overlay" @click.self="$emit('close')">
    <div class="modal" style="max-width: 700px;">
      <div class="modal-header">
        <h3>人物详情</h3>
        <button class="modal-close" @click="$emit('close')">&times;</button>
      </div>
      <div class="modal-body" v-if="person">
        <div class="detail-layout">
          <div class="photos-section">
            <div class="photos-grid">
              <div v-for="photo in person.photos" :key="photo.id" class="photo-item">
                <img :src="`http://47.77.180.217:5000/uploads/${photo.filename}`">
                <button class="delete-photo" @click="deletePhoto(photo.id)">&times;</button>
              </div>
              <div v-if="person.photos?.length === 0" class="no-photo">
                暂无照片
              </div>
            </div>
            <label class="btn btn-outline upload-btn">
              📷 上传照片
              <input type="file" accept="image/*" @change="uploadPhoto" hidden>
            </label>
          </div>

          <div class="info-section">
            <h2>{{ person.name }}</h2>
            <p class="meta">
              {{ person.gender || '未知性别' }}
              <span v-if="person.birth_date"> · 出生于 {{ person.birth_date }}</span>
            </p>
            <p class="intro">{{ person.intro || '暂无简介' }}</p>

            <h4>关系</h4>
            <div class="relations-list">
              <span
                v-for="r in person.relations"
                :key="r.id"
                class="badge badge-primary"
              >
                {{ r.relation_type }} → {{ r.related_name }}
              </span>
              <span v-if="person.relations?.length === 0" class="no-relations">
                暂无关系
              </span>
            </div>
          </div>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-danger" @click="deletePerson">删除</button>
        <button class="btn btn-primary" @click="$emit('edit', person)">编辑</button>
        <button class="btn" style="background: #eee;" @click="$emit('close')">关闭</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.detail-layout {
  display: grid;
  grid-template-columns: 200px 1fr;
  gap: 1.5rem;
}

.photos-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}

.photo-item {
  position: relative;
  aspect-ratio: 1;
}

.photo-item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: 8px;
}

.delete-photo {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 20px;
  height: 20px;
  border: none;
  background: rgba(0,0,0,0.6);
  color: white;
  border-radius: 50%;
  cursor: pointer;
  font-size: 12px;
  opacity: 0;
  transition: opacity 0.2s;
}

.photo-item:hover .delete-photo {
  opacity: 1;
}

.no-photo {
  grid-column: span 2;
  text-align: center;
  color: #999;
  padding: 2rem;
  background: #f5f5f5;
  border-radius: 8px;
}

.upload-btn {
  display: block;
  text-align: center;
  border-color: #ddd;
  color: #666;
}

.info-section h2 {
  margin-bottom: 0.25rem;
}

.info-section .meta {
  color: #888;
  font-size: 0.9rem;
  margin-bottom: 1rem;
}

.info-section .intro {
  color: #555;
  margin-bottom: 1.5rem;
  line-height: 1.6;
}

.info-section h4 {
  font-size: 0.95rem;
  margin-bottom: 0.5rem;
}

.relations-list {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.no-relations {
  color: #999;
  font-size: 0.9rem;
}
</style>

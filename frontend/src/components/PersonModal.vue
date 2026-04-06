<script setup>
import { ref, watch } from 'vue'
import axios from 'axios'

const props = defineProps(['person', 'api'])
const emit = defineEmits(['close', 'saved'])

const form = ref({
  name: '',
  gender: '',
  birth_date: '',
  intro: ''
})

watch(() => props.person, (p) => {
  if (p) {
    form.value = { ...p }
  }
}, { immediate: true })

const save = async () => {
  if (!form.value.name) {
    alert('请输入姓名')
    return
  }

  if (props.person) {
    await axios.put(`${props.api}/people/${props.person.id}`, form.value)
  } else {
    await axios.post(`${props.api}/people`, form.value)
  }

  emit('saved')
}
</script>

<template>
  <div class="modal-overlay" @click.self="$emit('close')">
    <div class="modal">
      <div class="modal-header">
        <h3>{{ person ? '编辑人物' : '添加人物' }}</h3>
        <button class="modal-close" @click="$emit('close')">&times;</button>
      </div>
      <div class="modal-body">
        <div class="form-group">
          <label>姓名 *</label>
          <input v-model="form.name" placeholder="请输入姓名">
        </div>
        <div class="form-group">
          <label>性别</label>
          <select v-model="form.gender">
            <option value="">未设置</option>
            <option value="男">男</option>
            <option value="女">女</option>
          </select>
        </div>
        <div class="form-group">
          <label>出生日期</label>
          <input type="date" v-model="form.birth_date">
        </div>
        <div class="form-group">
          <label>简介</label>
          <textarea v-model="form.intro" rows="3" placeholder="简单介绍一下这个人"></textarea>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn" style="background: #eee;" @click="$emit('close')">取消</button>
        <button class="btn btn-primary" @click="save">保存</button>
      </div>
    </div>
  </div>
</template>

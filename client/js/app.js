const { createApp, ref, reactive, onMounted, watch, nextTick, computed } = Vue;

const API_BASE = '/family-tree/api';

// 统一错误处理函数
function handleApiError(error, defaultMessage = '操作失败') {
  // 检查是否是服务器错误
  if (error.message && (error.message.includes('502') || error.message.includes('503') || error.message.includes('500'))) {
    return '服务器故障，请稍后再试';
  }
  if (error.status === 502 || error.status === 503 || error.status === 500) {
    return '服务器故障，请稍后再试';
  }
  return error.message || defaultMessage;
}

// 检查响应状态
async function checkResponseStatus(res) {
  if (res.status === 502 || res.status === 503 || res.status === 500) {
    throw { message: '服务器故障，请稍后再试', status: res.status };
  }
  if (!res.ok) {
    throw { message: `请求失败 (${res.status})`, status: res.status };
  }
}

createApp({
  setup() {
    const view = ref('tree');
    const persons = ref([]);
    const relationships = ref([]);
    const treeData = ref([]);
    const rootPersonId = ref('');
    const selectedPerson = ref(null);
    const editingPerson = ref(null);
    const treeContainer = ref(null);
    const graphContainer = ref(null);
    
    // 列表搜索和排序
    const listSearch = ref('');
    const listSortBy = ref('name');
    
    // 树状图根节点搜索
    const rootSearch = ref('');
    
    // 过滤后的根节点选择列表
    const filteredRootPersons = computed(() => {
      if (!rootSearch.value.trim()) {
        return [...persons.value].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
      }
      const query = rootSearch.value.toLowerCase();
      return persons.value
        .filter(p => p.name.toLowerCase().includes(query))
        .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    });
    
    // 认证相关
    const isVerified = ref(false);
    const isAdmin = ref(false);
    const currentUser = ref('');
    const currentPersonId = ref(null);
    
    const showVerifyModal = ref(true);
    const verifyForm = reactive({ name: '', gender: '', birth_date: '' });
    const verifyError = ref('');
    
    const showAdminLogin = ref(false);
    const loginForm = reactive({ username: '', password: '' });
    const loginError = ref('');
    
    let zoom = null;
    let svg = null;

    const form = reactive({
      name: '',
      gender: '',
      birth_date: '',
      death_date: '',
      notes: ''
    });

    const relForm = reactive({
      person1_id: '',
      person2_id: '',
      relationship_type: ''
    });

    // 添加关系时的搜索和排序
    const relSearch = ref('');
    const relSortBy = ref('name');
    
    // 关系列表的标签页
    const relationTab = ref('parent_child');
    
    // 父母子女关系列表
    const parentChildRelations = computed(() => {
      return relationships.value.filter(r => r.relationship_type === 'parent_child');
    });
    
    // 夫妻关系列表
    const spouseRelations = computed(() => {
      return relationships.value.filter(r => r.relationship_type === 'spouse');
    });
    
    // 当前显示的关系列表
    const currentRelationList = computed(() => {
      return relationTab.value === 'parent_child' ? parentChildRelations.value : spouseRelations.value;
    });

    // 过滤和排序后的人员列表（用于添加关系）
    const filteredRelPersons = computed(() => {
      let result = [...persons.value];
      
      // 搜索过滤
      if (relSearch.value.trim()) {
        const query = relSearch.value.toLowerCase();
        result = result.filter(p => 
          p.name.toLowerCase().includes(query)
        );
      }
      
      // 排序
      if (relSortBy.value === 'name') {
        result.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
      } else if (relSortBy.value === 'age') {
        result.sort((a, b) => {
          const ageA = getAge(a.birth_date);
          const ageB = getAge(b.birth_date);
          if (ageA === null && ageB === null) return 0;
          if (ageA === null) return 1;
          if (ageB === null) return -1;
          return ageB - ageA;
        });
      }
      
      return result;
    });

    function getToken() {
      return localStorage.getItem('family_tree_token');
    }

    function saveToken(token) {
      localStorage.setItem('family_tree_token', token);
    }

    function clearToken() {
      localStorage.removeItem('family_tree_token');
    }

    async function checkAuth() {
      const token = getToken();
      if (!token) {
        isVerified.value = false;
        showVerifyModal.value = true;
        return;
      }
      
      try {
        const res = await fetch(`${API_BASE}/auth/verify`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();
        if (data.success) {
          isVerified.value = true;
          isAdmin.value = data.data.role === 'admin';
          currentUser.value = data.data.name;
          // 普通用户保存personId
          if (data.data.role !== 'admin' && data.data.id) {
            currentPersonId.value = data.data.id;
          }
          showVerifyModal.value = false;
        } else {
          clearToken();
          isVerified.value = false;
          showVerifyModal.value = true;
        }
      } catch (err) {
        clearToken();
        isVerified.value = false;
        showVerifyModal.value = true;
        verifyError.value = handleApiError(err, '验证失败');
      }
    }

    async function verifyFamily() {
      verifyError.value = '';
      try {
        const res = await fetch(`${API_BASE}/auth/verify-family`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(verifyForm)
        });
        await checkResponseStatus(res);
        const data = await res.json();
        
        if (data.success) {
          saveToken(data.data.token);
          isVerified.value = true;
          isAdmin.value = false;
          currentUser.value = data.data.name;
          currentPersonId.value = data.data.id;
          showVerifyModal.value = false;
          verifyForm.name = '';
          verifyForm.gender = '';
          verifyForm.birth_date = '';
          await loadData();
        } else {
          verifyError.value = data.error;
        }
      } catch (err) {
        verifyError.value = handleApiError(err, '验证失败，请重试');
      }
    }

    async function adminLogin() {
      loginError.value = '';
      try {
        const res = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(loginForm)
        });
        await checkResponseStatus(res);
        const data = await res.json();
        
        if (data.success) {
          saveToken(data.data.token);
          isVerified.value = true;
          isAdmin.value = true;
          currentUser.value = data.data.username;
          currentPersonId.value = null;
          showAdminLogin.value = false;
          showVerifyModal.value = false;
          loginForm.username = '';
          loginForm.password = '';
          await loadData();
        } else {
          loginError.value = data.error;
        }
      } catch (err) {
        loginError.value = handleApiError(err, '登录失败，请重试');
      }
    }

    function logout() {
      if (confirm('确定要退出吗？')) {
        clearToken();
        isVerified.value = false;
        isAdmin.value = false;
        currentUser.value = '';
        currentPersonId.value = null;
        showVerifyModal.value = true;
        view.value = 'tree';
      }
    }

    async function authFetch(url, options = {}) {
      const token = getToken();
      const headers = {
        'Content-Type': 'application/json',
        ...options.headers
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
      
      const res = await fetch(url, { ...options, headers });
      await checkResponseStatus(res);
      const data = await res.json();
      
      if (data.needAuth || data.needLogin) {
        clearToken();
        isVerified.value = false;
        isAdmin.value = false;
        showVerifyModal.value = true;
        throw new Error(data.error || '请先验证身份');
      }
      
      return { res, data };
    }

    async function loadData() {
      try {
        const token = getToken();
        const headers = { 'Authorization': `Bearer ${token}` };
        
        const [personsRes, treeRes] = await Promise.all([
          fetch(`${API_BASE}/persons`, { headers }),
          fetch(`${API_BASE}/family-tree`, { headers })
        ]);
        
        // 检查服务器状态
        await checkResponseStatus(personsRes);
        await checkResponseStatus(treeRes);
        
        const personsData = await personsRes.json();
        const treeDataRes = await treeRes.json();
        
        if (personsData.success) {
          persons.value = personsData.data;
          if (!rootPersonId.value && persons.value.length > 0) {
            const withBirthDate = persons.value.filter(p => p.birth_date);
            if (withBirthDate.length > 0) {
              const oldest = withBirthDate.sort((a, b) => 
                new Date(a.birth_date) - new Date(b.birth_date)
              )[0];
              rootPersonId.value = oldest.id;
            } else {
              rootPersonId.value = persons.value[0].id;
            }
          }
        }
        if (treeDataRes.success) {
          treeData.value = treeDataRes.data;
          relationships.value = treeDataRes.relationships || [];
        }
        
        nextTick().then(() => {
          renderTree();
          renderGraph();
        });
      } catch (err) {
        console.error('加载数据失败:', err);
      }
    }

    async function savePerson() {
      try {
        const { data } = await authFetch(
          editingPerson.value 
            ? `${API_BASE}/persons/${editingPerson.value.id}`
            : `${API_BASE}/persons`,
          {
            method: editingPerson.value ? 'PUT' : 'POST',
            body: JSON.stringify(form)
          }
        );
        
        if (data.success) {
          await loadData();
          resetForm();
          alert(editingPerson.value ? '更新成功' : '添加成功');
        } else {
          alert('操作失败: ' + data.error);
        }
      } catch (err) {
        if (!err.message.includes('请先')) {
          alert('操作失败: ' + err.message);
        }
      }
    }

    async function deletePerson(id) {
      if (!confirm('确定要删除此人吗？相关的关系和照片也会被删除。')) return;
      
      try {
        const { data } = await authFetch(`${API_BASE}/persons/${id}`, { method: 'DELETE' });
        if (data.success) {
          selectedPerson.value = null;
          await loadData();
        } else {
          alert('删除失败: ' + data.error);
        }
      } catch (err) {
        if (!err.message.includes('请先')) {
          alert('删除失败: ' + err.message);
        }
      }
    }

    function editPerson(person) {
      if (!canEdit(person)) {
        alert('只能编辑自己的信息');
        return;
      }
      editingPerson.value = person;
      form.name = person.name;
      form.gender = person.gender || '';
      form.birth_date = person.birth_date || '';
      form.death_date = person.death_date || '';
      form.notes = person.notes || '';
      selectedPerson.value = null;
      view.value = 'manage';
    }

    function cancelEdit() {
      editingPerson.value = null;
      resetForm();
    }

    function resetForm() {
      form.name = '';
      form.gender = '';
      form.birth_date = '';
      form.death_date = '';
      form.notes = '';
      editingPerson.value = null;
    }

    // 压缩图片到指定大小
    async function compressImage(file, maxSizeKB = 100) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const img = new Image();
          img.onload = () => {
            const canvas = document.createElement('canvas');
            let width = img.width;
            let height = img.height;
            
            // 计算缩放比例，限制最大尺寸
            const maxDimension = 1200;
            if (width > maxDimension || height > maxDimension) {
              if (width > height) {
                height = (height / width) * maxDimension;
                width = maxDimension;
              } else {
                width = (width / height) * maxDimension;
                height = maxDimension;
              }
            }
            
            canvas.width = width;
            canvas.height = height;
            
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            
            // 逐步降低质量直到满足大小要求
            let quality = 0.8;
            const maxAttempts = 10;
            let attempts = 0;
            
            const tryCompress = () => {
              canvas.toBlob((blob) => {
                attempts++;
                const sizeKB = blob.size / 1024;
                
                if (sizeKB <= maxSizeKB || quality <= 0.1 || attempts >= maxAttempts) {
                  resolve(new File([blob], file.name, { type: 'image/jpeg' }));
                } else {
                  quality -= 0.1;
                  canvas.toBlob(tryCompress, 'image/jpeg', quality);
                }
              }, 'image/jpeg', quality);
            };
            
            tryCompress();
          };
          img.src = e.target.result;
        };
        reader.readAsDataURL(file);
      });
    }

    async function handlePhotoUpload(e, personId) {
      if (!canUploadTo(personId)) {
        alert('只能上传自己的照片');
        return;
      }
      
      const file = e.target.files[0];
      if (!file) return;
      
      // 压缩图片
      let uploadFile = file;
      if (file.size > 100 * 1024) {
        try {
          uploadFile = await compressImage(file, 100);
          console.log(`图片已压缩: ${(file.size / 1024).toFixed(1)}KB -> ${(uploadFile.size / 1024).toFixed(1)}KB`);
        } catch (err) {
          console.error('压缩失败，使用原图:', err);
        }
      }
      
      const token = getToken();
      const formData = new FormData();
      formData.append('photo', uploadFile);
      
      try {
        const res = await fetch(`${API_BASE}/photos/${personId}`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          body: formData
        });
        const data = await res.json();
        if (data.success) {
          await loadData();
          // 重新加载当前选中的人员
          if (selectedPerson.value) {
            const updated = persons.value.find(p => p.id === selectedPerson.value.id);
            if (updated) selectedPerson.value = updated;
          }
        } else {
          alert('上传失败: ' + data.error);
        }
      } catch (err) {
        alert('上传失败: ' + err.message);
      }
      e.target.value = '';
    }

    async function setAsAvatar(photoId) {
      try {
        const { data } = await authFetch(`${API_BASE}/photos/${photoId}/avatar`, { method: 'PUT' });
        if (data.success) {
          await loadData();
          if (selectedPerson.value) {
            const updated = persons.value.find(p => p.id === selectedPerson.value.id);
            if (updated) selectedPerson.value = updated;
          }
        } else {
          alert('设置失败: ' + data.error);
        }
      } catch (err) {
        alert('设置失败: ' + err.message);
      }
    }

    async function deletePhoto(photoId) {
      if (!confirm('确定要删除这张照片吗？')) return;
      
      try {
        const { data } = await authFetch(`${API_BASE}/photos/${photoId}`, { method: 'DELETE' });
        if (data.success) {
          await loadData();
          if (selectedPerson.value) {
            const updated = persons.value.find(p => p.id === selectedPerson.value.id);
            if (updated) selectedPerson.value = updated;
          }
        } else {
          alert('删除失败: ' + data.error);
        }
      } catch (err) {
        alert('删除失败: ' + err.message);
      }
    }

    async function saveRelationship() {
      try {
        const { data } = await authFetch(`${API_BASE}/relationships`, {
          method: 'POST',
          body: JSON.stringify(relForm)
        });
        
        if (data.success) {
          await loadData();
          relForm.person1_id = '';
          relForm.person2_id = '';
          relForm.relationship_type = '';
          alert('关系添加成功');
        } else {
          alert('添加失败: ' + data.error);
        }
      } catch (err) {
        if (!err.message.includes('请先')) {
          alert('添加失败: ' + err.message);
        }
      }
    }

    async function deleteRelationship(id) {
      if (!confirm('确定要删除此关系吗？')) return;
      
      try {
        const { data } = await authFetch(`${API_BASE}/relationships/${id}`, { method: 'DELETE' });
        if (data.success) {
          await loadData();
        } else {
          alert('删除失败: ' + data.error);
        }
      } catch (err) {
        if (!err.message.includes('请先')) {
          alert('删除失败: ' + err.message);
        }
      }
    }

    function showPersonDetail(person) {
      selectedPerson.value = person;
    }

    function formatDate(dateStr) {
      if (!dateStr) return '';
      const d = new Date(dateStr);
      return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
    }

    function getAvatarUrl(person) {
      if (person.avatarUrl) return person.avatarUrl;
      if (person.photos && person.photos.length > 0) {
        const avatar = person.photos.find(p => p.is_avatar);
        return avatar ? avatar.photo_url : person.photos[0].photo_url;
      }
      return null;
    }

    // 检查是否可以编辑某人的信息（自己或管理员）
    function canEdit(person) {
      if (isAdmin.value) return true;
      return isVerified.value && currentPersonId.value === person.id;
    }

    // 检查是否可以上传照片到某人（自己或管理员）
    function canUploadTo(personId) {
      if (isAdmin.value) return true;
      return isVerified.value && currentPersonId.value === parseInt(personId);
    }

    // 获取某人的家庭成员
    function getFamilyMembers(person) {
      if (!person) return { parents: [], spouses: [], children: [], siblings: [] };
      
      const parents = [];
      const spouses = [];
      const children = [];
      const siblings = [];
      
      // 从treeData获取关系
      const personData = treeData.value.find(p => p.id === person.id);
      if (!personData) return { parents: [], spouses: [], children: [], siblings: [] };
      
      // 父母
      if (personData.parents && personData.parents.length > 0) {
        personData.parents.forEach(parentId => {
          const parent = persons.value.find(p => p.id === parentId);
          if (parent) parents.push(parent);
        });
      }
      
      // 配偶
      if (personData.spouses && personData.spouses.length > 0) {
        personData.spouses.forEach(spouseId => {
          const spouse = persons.value.find(p => p.id === spouseId);
          if (spouse) spouses.push(spouse);
        });
      }
      
      // 子女
      if (personData.children && personData.children.length > 0) {
        personData.children.forEach(childId => {
          const child = persons.value.find(p => p.id === childId);
          if (child) children.push(child);
        });
      }
      
      // 亲兄弟姐妹（共同父母）
      if (parents.length > 0) {
        persons.value.forEach(p => {
          if (p.id !== person.id) {
            const pData = treeData.value.find(tp => tp.id === p.id);
            if (pData && pData.parents && pData.parents.length > 0) {
              // 检查是否有共同的父母
              const hasCommonParent = parents.some(myParent => 
                pData.parents.includes(myParent.id)
              );
              if (hasCommonParent && !siblings.find(s => s.id === p.id)) {
                siblings.push(p);
              }
            }
          }
        });
      }
      
      return { parents, spouses, children, siblings };
    }

    // 计算年龄
    function getAge(birthDate) {
      if (!birthDate) return null;
      const birth = new Date(birthDate);
      const today = new Date();
      let age = today.getFullYear() - birth.getFullYear();
      const monthDiff = today.getMonth() - birth.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) {
        age--;
      }
      return age;
    }

    // 过滤和排序后的人员列表
    const filteredPersons = computed(() => {
      let result = [...persons.value];
      
      // 搜索过滤
      if (listSearch.value.trim()) {
        const query = listSearch.value.toLowerCase();
        result = result.filter(p => 
          p.name.toLowerCase().includes(query)
        );
      }
      
      // 排序
      if (listSortBy.value === 'name') {
        result.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
      } else if (listSortBy.value === 'age') {
        result.sort((a, b) => {
          const ageA = getAge(a.birth_date);
          const ageB = getAge(b.birth_date);
          if (ageA === null && ageB === null) return 0;
          if (ageA === null) return 1;
          if (ageB === null) return -1;
          return ageB - ageA;
        });
      }
      
      return result;
    });

    // 树状图渲染
    function renderTree() {
      if (!treeContainer.value || !rootPersonId.value) return;
      
      d3.select(treeContainer.value).selectAll('*').remove();
      
      const containerWidth = treeContainer.value.clientWidth;
      const containerHeight = 600;
      
      const treeRoot = buildTreeData(parseInt(rootPersonId.value));
      if (!treeRoot) return;
      
      svg = d3.select(treeContainer.value)
        .append('svg')
        .attr('width', containerWidth)
        .attr('height', containerHeight);
      
      const g = svg.append('g').attr('transform', 'translate(50, 50)');
      
      const treeLayout = d3.tree().size([containerHeight - 100, containerWidth - 150]);
      const root = d3.hierarchy(treeRoot);
      treeLayout(root);
      
      g.selectAll('.link')
        .data(root.links())
        .enter()
        .append('path')
        .attr('class', 'link')
        .attr('d', d3.linkHorizontal().x(d => d.y).y(d => d.x));
      
      const nodes = g.selectAll('.node')
        .data(root.descendants())
        .enter()
        .append('g')
        .attr('class', 'node')
        .attr('transform', d => `translate(${d.y},${d.x})`);
      
      nodes.append('circle')
        .attr('r', 20)
        .attr('fill', d => d.data.gender === 'male' ? '#667eea' : d.data.gender === 'female' ? '#ff6b9d' : '#999')
        .attr('stroke', '#fff')
        .attr('stroke-width', 2)
        .on('click', (event, d) => {
          const person = persons.value.find(p => p.id === d.data.id);
          if (person) showPersonDetail(person);
        });
      
      nodes.append('text')
        .attr('dy', 35)
        .attr('text-anchor', 'middle')
        .text(d => d.data.name);
      
      zoom = d3.zoom()
        .scaleExtent([0.3, 3])
        .on('zoom', (event) => g.attr('transform', event.transform));
      
      svg.call(zoom);
      svg.call(zoom.transform, d3.zoomIdentity.translate(50, 50));
    }

    function buildTreeData(personId, visited = new Set()) {
      if (visited.has(personId)) return null;
      visited.add(personId);
      
      const person = treeData.value.find(p => p.id === personId);
      if (!person) return null;
      
      const node = { id: person.id, name: person.name, gender: person.gender, children: [] };
      
      if (person.children && person.children.length > 0) {
        person.children.forEach(childId => {
          const childNode = buildTreeData(childId, visited);
          if (childNode) node.children.push(childNode);
        });
      }
      
      return node;
    }

    // 关系图（力导向图）渲染
    function renderGraph() {
      if (!graphContainer.value || treeData.value.length === 0) return;
      
      d3.select(graphContainer.value).selectAll('*').remove();
      
      const width = graphContainer.value.clientWidth;
      const height = 600;
      
      svg = d3.select(graphContainer.value)
        .append('svg')
        .attr('width', width)
        .attr('height', height);
      
      // 定义箭头标记
      svg.append('defs').append('marker')
        .attr('id', 'arrowhead')
        .attr('viewBox', '0 -5 10 10')
        .attr('refX', 20)
        .attr('refY', 0)
        .attr('orient', 'auto')
        .attr('markerWidth', 6)
        .attr('markerHeight', 6)
        .append('path')
        .attr('d', 'M0,-5L10,0L0,5')
        .attr('fill', '#667eea');
      
      // 准备节点数据
      const nodes = treeData.value.map(p => ({
        id: p.id,
        name: p.name,
        gender: p.gender,
        avatarUrl: getAvatarUrl(p)
      }));
      
      // 准备边数据
      const links = [];
      treeData.value.forEach(p => {
        // 夫妻关系
        p.spouses.forEach(spouseId => {
          if (p.id < spouseId) {
            links.push({ source: p.id, target: spouseId, type: 'spouse' });
          }
        });
        // 父子关系（从父母指向子女）
        p.children.forEach(childId => {
          links.push({ source: p.id, target: childId, type: 'parent_child' });
        });
      });
      
      // 创建力导向图
      const simulation = d3.forceSimulation(nodes)
        .force('link', d3.forceLink(links).id(d => d.id).distance(100))
        .force('charge', d3.forceManyBody().strength(-300))
        .force('center', d3.forceCenter(width / 2, height / 2))
        .force('collision', d3.forceCollide().radius(30));
      
      // 绘制边
      const link = svg.append('g')
        .selectAll('line')
        .data(links)
        .enter()
        .append('line')
        .attr('class', d => d.type === 'spouse' ? 'spouse-link' : 'parent-link')
        .attr('stroke-width', 2)
        .attr('marker-end', d => d.type === 'parent_child' ? 'url(#arrowhead)' : null);
      
      // 绘制节点
      const node = svg.append('g')
        .selectAll('g')
        .data(nodes)
        .enter()
        .append('g')
        .attr('class', 'graph-node')
        .call(d3.drag()
          .on('start', dragstarted)
          .on('drag', dragged)
          .on('end', dragended))
        .on('click', (event, d) => {
          const person = persons.value.find(p => p.id === d.id);
          if (person) showPersonDetail(person);
        });
      
      node.append('circle')
        .attr('r', 25)
        .attr('fill', d => d.gender === 'male' ? '#667eea' : d.gender === 'female' ? '#ff6b9d' : '#999');
      
      node.append('text')
        .attr('dy', 40)
        .attr('text-anchor', 'middle')
        .attr('font-size', '12px')
        .text(d => d.name);
      
      simulation.on('tick', () => {
        link
          .attr('x1', d => d.source.x)
          .attr('y1', d => d.source.y)
          .attr('x2', d => d.target.x)
          .attr('y2', d => d.target.y);
        
        node.attr('transform', d => `translate(${d.x},${d.y})`);
      });
      
      function dragstarted(event, d) {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
      }
      
      function dragged(event, d) {
        d.fx = event.x;
        d.fy = event.y;
      }
      
      function dragended(event, d) {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      }
    }

    function zoomIn() {
      if (svg && zoom) svg.transition().call(zoom.scaleBy, 1.3);
    }

    function zoomOut() {
      if (svg && zoom) svg.transition().call(zoom.scaleBy, 0.7);
    }

    function resetZoom() {
      if (svg && zoom) svg.transition().call(zoom.transform, d3.zoomIdentity.translate(50, 50));
    }

    // 导出数据
    const importMessage = ref('');
    
    async function exportData(format) {
      try {
        importMessage.value = '';
        const token = getToken();
        const res = await fetch(`${API_BASE}/export/${format}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (!res.ok) {
          const data = await res.json();
          throw new Error(data.error || '导出失败');
        }
        
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `family-tree.${format === 'word' ? 'docx' : format}`;
        a.click();
        window.URL.revokeObjectURL(url);
      } catch (err) {
        alert(handleApiError(err, '导出失败'));
      }
    }
    
    async function importExcel(e) {
      try {
        importMessage.value = '';
        const file = e.target.files[0];
        if (!file) return;
        
        const token = getToken();
        const formData = new FormData();
        formData.append('file', file);
        
        const res = await fetch(`${API_BASE}/import/excel`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          body: formData
        });
        
        const data = await res.json();
        
        if (!res.ok || !data.success) {
          throw new Error(data.error || '导入失败');
        }
        
        importMessage.value = data.message;
        await loadData(); // 重新加载数据
      } catch (err) {
        alert(handleApiError(err, '导入失败'));
      }
      
      // 清空文件选择
      e.target.value = '';
    }

    watch(view, (newView) => {
      nextTick().then(() => {
        if (newView === 'tree') renderTree();
        if (newView === 'graph') renderGraph();
      });
    });

    onMounted(async () => {
      await checkAuth();
      if (isVerified.value) {
        await loadData();
      }
    });

    return {
      view, persons, relationships, rootPersonId, selectedPerson, editingPerson,
      form, relForm, treeContainer, graphContainer,
      isVerified, isAdmin, currentUser, currentPersonId,
      showVerifyModal, verifyForm, verifyError,
      showAdminLogin, loginForm, loginError,
      listSearch, listSortBy, filteredPersons,
      relSearch, relSortBy, filteredRelPersons,
      rootSearch, filteredRootPersons,
      relationTab, parentChildRelations, spouseRelations, currentRelationList,
      importMessage,
      apiBase: '/family-tree',
      
      verifyFamily, adminLogin, logout,
      savePerson, deletePerson, editPerson, cancelEdit,
      handlePhotoUpload, setAsAvatar, deletePhoto,
      saveRelationship, deleteRelationship, showPersonDetail, formatDate,
      getAvatarUrl, canEdit, canUploadTo, getFamilyMembers,
      renderTree, renderGraph, zoomIn, zoomOut, resetZoom,
      exportData, importExcel
    };
  }
}).mount('#app');

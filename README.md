# 家谱管理系统

一个用于管理家庭成员关系的Web应用，支持树状图和列表视图。

## 功能特点

- 人员管理：添加、编辑、删除家庭成员
- 关系管理：建立夫妻、父母-子女关系
- 多视图展示：树状图、列表
- 照片上传：支持头像照片
- 可扩展字段：设计支持未来添加新字段

## 技术栈

- 后端：Node.js + Express + SQLite
- 前端：Vue 3 + D3.js
- 部署：Nginx 反向代理

## 部署说明

### 1. 安装后端依赖

```bash
cd /home/admin/.openclaw/workspace/family-tree/server
npm install
```

### 2. 启动后端服务

```bash
# 使用 PM2 保持运行（推荐）
pm2 start server.js --name family-tree-api

# 或者直接运行
node server.js
```

### 3. 配置 Nginx

在 Nginx 配置中添加以下内容：

```nginx
# 项目列表首页
location = / {
    root /home/admin/.openclaw/workspace/projects;
    index index.html;
}

# 家谱系统
location /family-tree/ {
    alias /home/admin/.openclaw/workspace/family-tree/client/;
    index index.html;
    try_files $uri $uri/ /family-tree/index.html;
}

location /family-tree/api/ {
    proxy_pass http://127.0.0.1:3333/;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection 'upgrade';
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_cache_bypass $http_upgrade;
}

location /family-tree/uploads/ {
    alias /home/admin/.openclaw/workspace/family-tree/server/uploads/;
}
```

### 4. 重载 Nginx

```bash
nginx -s reload
```

## 访问地址

- 项目列表：http://your-server:6060/
- 家谱系统：http://your-server:6060/family-tree/

## API 接口

### 人员管理

- `GET /api/persons` - 获取所有人员
- `GET /api/persons/:id` - 获取单个人员
- `POST /api/persons` - 创建人员
- `PUT /api/persons/:id` - 更新人员
- `DELETE /api/persons/:id` - 删除人员

### 关系管理

- `GET /api/relationships` - 获取所有关系
- `POST /api/relationships` - 创建关系
- `DELETE /api/relationships/:id` - 删除关系

### 其他

- `POST /api/upload` - 上传照片
- `GET /api/family-tree` - 获取完整家谱数据

## 数据库结构

### persons 表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER | 主键 |
| name | TEXT | 姓名 |
| birth_date | TEXT | 生日 |
| death_date | TEXT | 去世日期 |
| photo_url | TEXT | 照片URL |
| notes | TEXT | 备注 |
| extra_fields | TEXT | 扩展字段(JSON) |

### relationships 表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER | 主键 |
| person1_id | INTEGER | 人员1 ID |
| person2_id | INTEGER | 人员2 ID |
| relationship_type | TEXT | 关系类型(spouse/parent_child) |

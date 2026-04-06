const express = require('express');
const cors = require('cors');
const Database = require('better-sqlite3');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 5000;

// 中间件
app.use(cors());
app.use(express.json());

// 静态文件
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
app.use('/uploads', express.static(uploadDir));

// 数据库
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
const db = new Database(path.join(dataDir, 'family.db'));
db.pragma('journal_mode = WAL');

// 初始化数据库
function initDB() {
  const dataDir = path.join(__dirname, 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS people (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      gender TEXT,
      birth_date TEXT,
      intro TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS relations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_id INTEGER NOT NULL,
      to_id INTEGER NOT NULL,
      relation_type TEXT NOT NULL,
      FOREIGN KEY (from_id) REFERENCES people(id) ON DELETE CASCADE,
      FOREIGN KEY (to_id) REFERENCES people(id) ON DELETE CASCADE,
      UNIQUE(from_id, to_id, relation_type)
    );

    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL,
      filename TEXT NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE
    );
  `);
}

initDB();

// 文件上传配置
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const timestamp = Date.now();
    cb(null, `${req.params.id || 'new'}_${timestamp}${ext}`);
  }
});
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.gif'];
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, allowed.includes(ext));
  },
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB
});

// ========== API 路由 ==========

// 获取所有人物
app.get('/api/people', (req, res) => {
  const people = db.prepare(`
    SELECT p.*, GROUP_CONCAT(ph.filename) as photos
    FROM people p
    LEFT JOIN photos ph ON p.id = ph.person_id
    GROUP BY p.id
    ORDER BY p.id
  `).all();

  res.json(people.map(p => ({
    ...p,
    photos: p.photos ? p.photos.split(',') : []
  })));
});

// 获取单个人物
app.get('/api/people/:id', (req, res) => {
  const person = db.prepare('SELECT * FROM people WHERE id = ?').get(req.params.id);
  if (!person) {
    return res.status(404).json({ error: '未找到' });
  }

  // 获取照片
  const photos = db.prepare('SELECT * FROM photos WHERE person_id = ?').all(req.params.id);

  // 获取关系
  const relations = db.prepare(`
    SELECT r.*, p.name as related_name
    FROM relations r
    JOIN people p ON r.to_id = p.id
    WHERE r.from_id = ?
  `).all(req.params.id);

  res.json({ ...person, photos, relations });
});

// 添加人物
app.post('/api/people', (req, res) => {
  const { name, gender, birth_date, intro } = req.body;
  if (!name) {
    return res.status(400).json({ error: '姓名不能为空' });
  }

  const result = db.prepare(
    'INSERT INTO people (name, gender, birth_date, intro) VALUES (?, ?, ?, ?)'
  ).run(name, gender || null, birth_date || null, intro || null);

  res.status(201).json({ id: result.lastInsertRowid, message: '添加成功' });
});

// 更新人物
app.put('/api/people/:id', (req, res) => {
  const { name, gender, birth_date, intro } = req.body;
  db.prepare(`
    UPDATE people SET name = ?, gender = ?, birth_date = ?, intro = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(name, gender, birth_date, intro, req.params.id);

  res.json({ message: '更新成功' });
});

// 删除人物
app.delete('/api/people/:id', (req, res) => {
  // 删除照片文件
  const photos = db.prepare('SELECT filename FROM photos WHERE person_id = ?').all(req.params.id);
  photos.forEach(p => {
    const filepath = path.join(uploadDir, p.filename);
    if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
  });

  db.prepare('DELETE FROM people WHERE id = ?').run(req.params.id);
  res.json({ message: '删除成功' });
});

// 获取所有关系
app.get('/api/relations', (req, res) => {
  const relations = db.prepare(`
    SELECT r.*, p1.name as from_name, p2.name as to_name
    FROM relations r
    JOIN people p1 ON r.from_id = p1.id
    JOIN people p2 ON r.to_id = p2.id
  `).all();

  res.json(relations);
});

// 添加关系
app.post('/api/relations', (req, res) => {
  const { from_id, to_id, relation_type } = req.body;
  if (!from_id || !to_id || !relation_type) {
    return res.status(400).json({ error: '参数不完整' });
  }

  try {
    db.prepare('INSERT INTO relations (from_id, to_id, relation_type) VALUES (?, ?, ?)')
      .run(from_id, to_id, relation_type);

    // 添加反向关系
    const reverseMap = {
      '父亲': '子女', '母亲': '子女', '子女': '父母',
      '兄弟': '兄弟', '姐妹': '姐妹',
      '丈夫': '妻子', '妻子': '丈夫',
      '爷爷': '孙辈', '奶奶': '孙辈', '外公': '孙辈', '外婆': '孙辈',
      '叔叔': '侄辈', '阿姨': '侄辈', '舅舅': '侄辈', '姑姑': '侄辈'
    };

    if (reverseMap[relation_type]) {
      try {
        db.prepare('INSERT INTO relations (from_id, to_id, relation_type) VALUES (?, ?, ?)')
          .run(to_id, from_id, reverseMap[relation_type]);
      } catch (e) { /* 忽略重复 */ }
    }

    res.status(201).json({ message: '添加成功' });
  } catch (e) {
    if (e.code === 'SQLITE_CONSTRAINT') {
      res.status(400).json({ error: '关系已存在' });
    } else {
      throw e;
    }
  }
});

// 删除关系
app.delete('/api/relations/:id', (req, res) => {
  db.prepare('DELETE FROM relations WHERE id = ?').run(req.params.id);
  res.json({ message: '删除成功' });
});

// 上传照片
app.post('/api/photos/:id', upload.single('photo'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '没有上传文件' });
  }

  db.prepare('INSERT INTO photos (person_id, filename, description) VALUES (?, ?, ?)')
    .run(req.params.id, req.file.filename, req.body.description || '');

  res.json({ message: '上传成功', filename: req.file.filename });
});

// 删除照片
app.delete('/api/photos/:id', (req, res) => {
  const photo = db.prepare('SELECT * FROM photos WHERE id = ?').get(req.params.id);
  if (photo) {
    const filepath = path.join(uploadDir, photo.filename);
    if (fs.existsSync(filepath)) fs.unlinkSync(filepath);
    db.prepare('DELETE FROM photos WHERE id = ?').run(req.params.id);
  }
  res.json({ message: '删除成功' });
});

// 导出数据
app.get('/api/export', (req, res) => {
  const people = db.prepare('SELECT * FROM people').all();
  const relations = db.prepare('SELECT * FROM relations').all();
  const photos = db.prepare('SELECT * FROM photos').all();

  res.json({
    people, relations, photos,
    exported_at: new Date().toISOString()
  });
});

// 导入数据
app.post('/api/import', (req, res) => {
  const { people, relations } = req.body;

  db.transaction(() => {
    db.prepare('DELETE FROM photos').run();
    db.prepare('DELETE FROM relations').run();
    db.prepare('DELETE FROM people').run();

    const idMap = {};
    (people || []).forEach(p => {
      const result = db.prepare('INSERT INTO people (name, gender, birth_date, intro) VALUES (?, ?, ?, ?)')
        .run(p.name, p.gender, p.birth_date, p.intro);
      idMap[p.id] = result.lastInsertRowid;
    });

    (relations || []).forEach(r => {
      if (idMap[r.from_id] && idMap[r.to_id]) {
        db.prepare('INSERT INTO relations (from_id, to_id, relation_type) VALUES (?, ?, ?)')
          .run(idMap[r.from_id], idMap[r.to_id], r.relation_type);
      }
    });
  })();

  res.json({ message: '导入成功' });
});

// 前端静态文件服务
app.use(express.static(path.join(__dirname, 'dist')));

// SPA fallback
app.use((req, res, next) => {
  if (!req.path.startsWith('/api') && !req.path.startsWith('/uploads')) {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  } else {
    next();
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Family Tree Server running at http://0.0.0.0:${PORT}`);
});

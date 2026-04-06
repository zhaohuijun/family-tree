const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('./database');

const app = express();
const PORT = 3333;
const JWT_SECRET = 'family-tree-secret-key-2026';

app.use(cors());
app.use(express.json());

const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
app.use('/uploads', express.static(uploadDir));

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'photo-' + uniqueSuffix + path.extname(file.originalname));
  }
});
const upload = multer({ 
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|webp/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    cb(null, extname && mimetype);
  }
});

const DEFAULT_ADMIN = { username: 'admin', password: 'family2026' };

function initDatabase() {
  db.run(`
    CREATE TABLE IF NOT EXISTS persons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      gender TEXT CHECK(gender IN ('male', 'female')),
      birth_date TEXT,
      death_date TEXT,
      avatar_photo_id INTEGER,
      notes TEXT,
      extra_fields TEXT DEFAULT '{}',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  db.run(`
    CREATE TABLE IF NOT EXISTS person_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person_id INTEGER NOT NULL,
      photo_url TEXT NOT NULL,
      is_avatar INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (person_id) REFERENCES persons(id) ON DELETE CASCADE
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS relationships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person1_id INTEGER NOT NULL,
      person2_id INTEGER NOT NULL,
      relationship_type TEXT NOT NULL CHECK(relationship_type IN ('spouse', 'parent_child')),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (person1_id) REFERENCES persons(id) ON DELETE CASCADE,
      FOREIGN KEY (person2_id) REFERENCES persons(id) ON DELETE CASCADE,
      UNIQUE(person1_id, person2_id, relationship_type)
    )
  `);
  
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT DEFAULT 'admin',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE INDEX IF NOT EXISTS idx_person_photos_person ON person_photos(person_id)`);
  
  const users = db.all('SELECT * FROM users');
  if (users.length === 0) {
    const hashedPassword = bcrypt.hashSync(DEFAULT_ADMIN.password, 10);
    db.run('INSERT INTO users (username, password) VALUES (?, ?)', [DEFAULT_ADMIN.username, hashedPassword]);
    console.log('默认管理员账号: admin / family2026');
  }
  
  db.save();
}

 function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    return res.status(401).json({ success: false, error: '请先验证身份', needAuth: true });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, error: '验证已过期', needAuth: true });
  }
}

 function adminMiddleware(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    return res.status(401).json({ success: false, error: '请先登录', needLogin: true });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.role !== 'admin') {
      return res.status(403).json({ success: false, error: '需要管理员权限', needLogin: true });
    }
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, error: '登录已过期', needLogin: true });
  }
}

 function selfOrAdminMiddleware(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    return res.status(401).json({ success: false, error: '请先验证身份', needAuth: true });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    
    // 管理员直接通过
    if (decoded.role === 'admin') {
      return next();
    }
    
    // 普通用户只能操作自己的数据
    const personId = parseInt(req.params.id || req.params.personId);
    if (decoded.id !== personId) {
      return res.status(403).json({ success: false, error: '只能编辑自己的信息' });
    }
    
    next();
  } catch (err) {
    return res.status(401).json({ success: false, error: '验证已过期', needAuth: true });
  }
}

// ==================== 认证API ====================

app.post('/api/auth/verify-family', (req, res) => {
  try {
    const { name, gender, birth_date } = req.body;
    if (!name || !gender || !birth_date) {
      return res.status(400).json({ success: false, error: '请填写完整信息' });
    }
    
    const person = db.get(
      'SELECT * FROM persons WHERE name = ? AND gender = ? AND birth_date = ?',
      [name.trim(), gender, birth_date]
    );
    
    if (!person) {
      return res.status(401).json({ success: false, error: '信息不正确，请核对后重试' });
    }
    
    const token = jwt.sign(
      { id: person.id, name: person.name, role: 'visitor' },
      JWT_SECRET,
      { expiresIn: '8h' }
    );
    
    res.json({ success: true, data: { token, name: person.name, role: 'visitor', id: person.id } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ success: false, error: '请输入用户名和密码' });
    }
    
    const user = db.get('SELECT * FROM users WHERE username = ?', [username]);
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ success: false, error: '用户名或密码错误' });
    }
    
    const token = jwt.sign(
      { id: user.id, username: user.username, role: 'admin' },
      JWT_SECRET,
      { expiresIn: '8h' }
    );
    
    res.json({ success: true, data: { token, username: user.username, role: 'admin' } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/auth/verify', authMiddleware, (req, res) => {
  res.json({ success: true, data: { name: req.user.name || req.user.username, role: req.user.role, id: req.user.id } });
});

// ==================== 人员API ====================

app.get('/api/persons', authMiddleware, (req, res) => {
  try {
    const persons = db.all('SELECT * FROM persons ORDER BY birth_date ASC, created_at DESC');
    const personsWithPhotos = persons.map(p => {
      const photos = db.all('SELECT * FROM person_photos WHERE person_id = ? ORDER BY is_avatar DESC, created_at DESC', [p.id]);
      return { ...p, photos };
    });
    res.json({ success: true, data: personsWithPhotos });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/persons/:id', authMiddleware, (req, res) => {
  try {
    const person = db.get('SELECT * FROM persons WHERE id = ?', [req.params.id]);
    if (!person) {
      return res.status(404).json({ success: false, error: '人员不存在' });
    }
    const photos = db.all('SELECT * FROM person_photos WHERE person_id = ? ORDER BY is_avatar DESC, created_at DESC', [person.id]);
    res.json({ success: true, data: { ...person, photos } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/persons', adminMiddleware, (req, res) => {
  try {
    const { name, gender, birth_date, death_date, notes, extra_fields } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: '姓名不能为空' });
    }

    const result = db.run(
      `INSERT INTO persons (name, gender, birth_date, death_date, notes, extra_fields)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name.trim(), gender || null, birth_date || null, death_date || null, notes || null, JSON.stringify(extra_fields || {})]
    );
    
    res.json({ success: true, data: { id: result.lastInsertRowid, ...req.body, photos: [] } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/persons/:id', selfOrAdminMiddleware, (req, res) => {
  try {
    const { name, gender, birth_date, death_date, notes, extra_fields, avatar_photo_id } = req.body;
    
    if (!name || !name.trim()) {
      return res.status(400).json({ success: false, error: '姓名不能为空' });
    }

    const result = db.run(
      `UPDATE persons 
       SET name = ?, gender = ?, birth_date = ?, death_date = ?, notes = ?, extra_fields = ?, avatar_photo_id = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [name.trim(), gender || null, birth_date || null, death_date || null, notes || null, JSON.stringify(extra_fields || {}), avatar_photo_id || null, req.params.id]
    );
    
    if (result.changes === 0) {
      return res.status(404).json({ success: false, error: '人员不存在' });
    }
    
    res.json({ success: true, data: { id: parseInt(req.params.id), ...req.body } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/persons/:id', adminMiddleware, (req, res) => {
  try {
    const photos = db.all('SELECT photo_url FROM person_photos WHERE person_id = ?', [req.params.id]);
    photos.forEach(p => {
      const filePath = path.join(uploadDir, path.basename(p.photo_url));
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    });
    
    db.run('DELETE FROM person_photos WHERE person_id = ?', [req.params.id]);
    db.run('DELETE FROM relationships WHERE person1_id = ? OR person2_id = ?', [req.params.id, req.params.id]);
    const result = db.run('DELETE FROM persons WHERE id = ?', [req.params.id]);
    
    if (result.changes === 0) {
      return res.status(404).json({ success: false, error: '人员不存在' });
    }
    
    res.json({ success: true, message: '删除成功' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== 照片API ====================

app.post('/api/photos/:personId', selfOrAdminMiddleware, upload.single('photo'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: '请选择文件' });
    }
    
    const personId = parseInt(req.params.personId);
    const photoUrl = `/uploads/${req.file.filename}`;
    
    const existingPhotos = db.all('SELECT * FROM person_photos WHERE person_id = ?', [personId]);
    const isAvatar = existingPhotos.length === 0 ? 1 : 0;
    
    const result = db.run(
      'INSERT INTO person_photos (person_id, photo_url, is_avatar) VALUES (?, ?, ?)',
      [personId, photoUrl, isAvatar]
    );
    
    if (isAvatar) {
      db.run('UPDATE persons SET avatar_photo_id = ? WHERE id = ?', [result.lastInsertRowid, personId]);
    }
    
    res.json({ success: true, data: { id: result.lastInsertRowid, photo_url: photoUrl, is_avatar: isAvatar } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/photos/:photoId/avatar', selfOrAdminMiddleware, (req, res) => {
  try {
    const photo = db.get('SELECT * FROM person_photos WHERE id = ?', [parseInt(req.params.photoId)]);
    if (!photo) {
      return res.status(404).json({ success: false, error: '照片不存在' });
    }
    
    db.run('UPDATE person_photos SET is_avatar = 0 WHERE person_id = ?', [photo.person_id]);
    db.run('UPDATE person_photos SET is_avatar = 1 WHERE id = ?', [parseInt(req.params.photoId)]);
    db.run('UPDATE persons SET avatar_photo_id = ? WHERE id = ?', [parseInt(req.params.photoId), photo.person_id]);
    
    res.json({ success: true, message: '头像设置成功' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/photos/:photoId', selfOrAdminMiddleware, (req, res) => {
  try {
    const photo = db.get('SELECT * FROM person_photos WHERE id = ?', [parseInt(req.params.photoId)]);
    if (!photo) {
      return res.status(404).json({ success: false, error: '照片不存在' });
    }
    
    const filePath = path.join(uploadDir, path.basename(photo.photo_url));
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    
    db.run('DELETE FROM person_photos WHERE id = ?', [parseInt(req.params.photoId)]);
    
    if (photo.is_avatar) {
      db.run('UPDATE persons SET avatar_photo_id = NULL WHERE id = ?', [photo.person_id]);
    }
    
    res.json({ success: true, message: '删除成功' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== 关系API ====================

app.get('/api/relationships', authMiddleware, (req, res) => {
  try {
    const relationships = db.all(`
      SELECT r.*, p1.name as person1_name, p2.name as person2_name
      FROM relationships r
      LEFT JOIN persons p1 ON r.person1_id = p1.id
      LEFT JOIN persons p2 ON r.person2_id = p2.id
    `);
    res.json({ success: true, data: relationships });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/relationships', adminMiddleware, (req, res) => {
  try {
    const { person1_id, person2_id, relationship_type } = req.body;
    
    if (!person1_id || !person2_id || !relationship_type) {
      return res.status(400).json({ success: false, error: '参数不完整' });
    }
    
    if (person1_id === person2_id) {
      return res.status(400).json({ success: false, error: '不能与自己建立关系' });
    }

    const existing = db.get(
      `SELECT * FROM relationships WHERE person1_id = ? AND person2_id = ? AND relationship_type = ?`,
      [person1_id, person2_id, relationship_type]
    );
    
    if (existing) {
      return res.status(400).json({ success: false, error: '关系已存在' });
    }

    const result = db.run(
      `INSERT INTO relationships (person1_id, person2_id, relationship_type) VALUES (?, ?, ?)`,
      [person1_id, person2_id, relationship_type]
    );
    res.json({ success: true, data: { id: result.lastInsertRowid, ...req.body } });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/relationships/:id', adminMiddleware, (req, res) => {
  try {
    const result = db.run('DELETE FROM relationships WHERE id = ?', [parseInt(req.params.id)]);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, error: '关系不存在' });
    }
    res.json({ success: true, message: '删除成功' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== 家谱数据API ====================

app.get('/api/family-tree', authMiddleware, (req, res) => {
  try {
    const persons = db.all('SELECT * FROM persons');
    const relationships = db.all(`
      SELECT r.*, p1.name as person1_name, p2.name as person2_name
      FROM relationships r
      LEFT JOIN persons p1 ON r.person1_id = p1.id
      LEFT JOIN persons p2 ON r.person2_id = p2.id
    `);
    
    const personMap = {};
    persons.forEach(p => {
      const photos = db.all('SELECT * FROM person_photos WHERE person_id = ? ORDER BY is_avatar DESC', [p.id]);
      const avatarPhoto = photos.find(ph => ph.is_avatar) || photos[0];
      personMap[p.id] = {
        ...p,
        photos,
        avatarUrl: avatarPhoto ? avatarPhoto.photo_url : null,
        extra_fields: JSON.parse(p.extra_fields || '{}'),
        spouses: [],
        children: [],
        parents: []
      };
    });
    
    relationships.forEach(r => {
      if (r.relationship_type === 'spouse') {
        if (personMap[r.person1_id]) personMap[r.person1_id].spouses.push(r.person2_id);
        if (personMap[r.person2_id]) personMap[r.person2_id].spouses.push(r.person1_id);
      } else if (r.relationship_type === 'parent_child') {
        if (personMap[r.person1_id]) personMap[r.person1_id].children.push(r.person2_id);
        if (personMap[r.person2_id]) personMap[r.person2_id].parents.push(r.person1_id);
      }
    });
    
    res.json({ success: true, data: Object.values(personMap), relationships });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/hints', (req, res) => {
  try {
    const persons = db.all('SELECT id, name, gender FROM persons');
    res.json({ success: true, data: persons });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// ==================== 导出导入API ====================

const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle, AlignmentType, HeadingLevel } = require('docx');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');

// 导出 Word
app.get('/api/export/word', adminMiddleware, async (req, res) => {
  try {
    const persons = db.all('SELECT * FROM persons ORDER BY birth_date ASC');
    const relationships = db.all(`
      SELECT r.*, 
        p1.name as person1_name, p2.name as person2_name
      FROM relationships r
      LEFT JOIN persons p1 ON r.person1_id = p1.id
      LEFT JOIN persons p2 ON r.person2_id = p2.id
    `);

    // 创建文档
    const doc = new Document({
      sections: [{
        properties: {},
        children: [
          new Paragraph({
            text: '家谱数据',
            heading: HeadingLevel.HEADING_1,
            alignment: AlignmentType.CENTER,
          }),
          new Paragraph({ text: `导出时间：${new Date().toLocaleString('zh-CN')}`, alignment: AlignmentType.CENTER }),
          new Paragraph({ text: '' }),
          
          // 人员表格
          new Paragraph({
            text: '一、人员列表',
            heading: HeadingLevel.HEADING_2,
          }),
          new Paragraph({ text: '' }),
          
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ text: '姓名', alignment: AlignmentType.CENTER })] }),
                  new TableCell({ children: [new Paragraph({ text: '性别', alignment: AlignmentType.CENTER })] }),
                  new TableCell({ children: [new Paragraph({ text: '出生日期', alignment: AlignmentType.CENTER })] }),
                  new TableCell({ children: [new Paragraph({ text: '去世日期', alignment: AlignmentType.CENTER })] }),
                  new TableCell({ children: [new Paragraph({ text: '备注', alignment: AlignmentType.CENTER })] }),
                ],
              }),
              ...persons.map(p => new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph(p.name)] }),
                  new TableCell({ children: [new Paragraph(p.gender === 'male' ? '男' : p.gender === 'female' ? '女' : '')] }),
                  new TableCell({ children: [new Paragraph(p.birth_date || '')] }),
                  new TableCell({ children: [new Paragraph(p.death_date || '')] }),
                  new TableCell({ children: [new Paragraph(p.notes || '')] }),
                ],
              })),
            ],
          }),
          
          new Paragraph({ text: '' }),
          new Paragraph({
            text: '二、关系列表',
            heading: HeadingLevel.HEADING_2,
          }),
          new Paragraph({ text: '' }),
          
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ text: '人物A', alignment: AlignmentType.CENTER })] }),
                  new TableCell({ children: [new Paragraph({ text: '关系', alignment: AlignmentType.CENTER })] }),
                  new TableCell({ children: [new Paragraph({ text: '人物B', alignment: AlignmentType.CENTER })] }),
                ],
              }),
              ...relationships.map(r => new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph(r.person1_name)] }),
                  new TableCell({ children: [new Paragraph(r.relationship_type === 'spouse' ? '夫妻' : '父母-子女')] }),
                  new TableCell({ children: [new Paragraph(r.person2_name)] }),
                ],
              })),
            ],
          }),
        ],
      }],
    });

    const buffer = await Packer.toBuffer(doc);
    
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', 'attachment; filename=family-tree.docx');
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 导出 PDF
app.get('/api/export/pdf', adminMiddleware, async (req, res) => {
  try {
    const persons = db.all('SELECT * FROM persons ORDER BY birth_date ASC');
    const relationships = db.all(`
      SELECT r.*, 
        p1.name as person1_name, p2.name as person2_name
      FROM relationships r
      LEFT JOIN persons p1 ON r.person1_id = p1.id
      LEFT JOIN persons p2 ON r.person2_id = p2.id
    `);

    const doc = new PDFDocument({ size: 'A4', margins: 50 });
    
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=family-tree.pdf');
    
    doc.pipe(res);
    
    // 标题
    doc.fontSize(24).text('家谱数据', { align: 'center' });
    doc.fontSize(10).text(`导出时间：${new Date().toLocaleString('zh-CN')}`, { align: 'center' });
    doc.moveDown();
    
    // 人员列表
    doc.fontSize(16).text('一、人员列表');
    doc.moveDown();
    
    // 表头
    const tableTop = doc.y;
    const colWidths = [100, 50, 100, 100, 180];
    const rowHeight = 25;
    
    doc.fontSize(10);
    doc.font('Helvetica-Bold');
    let x = 50;
    ['姓名', '性别', '出生日期', '去世日期', '备注'].forEach((text, i) => {
      doc.text(text, x, tableTop, { width: colWidths[i], align: 'center' });
      x += colWidths[i];
    });
    
    doc.font('Helvetica');
    let y = tableTop + rowHeight;
    
    persons.forEach(p => {
      x = 50;
      [p.name, p.gender === 'male' ? '男' : p.gender === 'female' ? '女' : '', p.birth_date || '', p.death_date || '', p.notes || ''].forEach((text, i) => {
        doc.text(text, x, y, { width: colWidths[i] });
        x += colWidths[i];
      });
      y += rowHeight;
      
      // 换页
      if (y > 750) {
        doc.addPage();
        y = 50;
      }
    });
    
    doc.moveDown(2);
    
    // 关系列表
    if (y > 650) {
      doc.addPage();
      y = 50;
    }
    
    doc.fontSize(16).text('二、关系列表');
    doc.moveDown();
    
    y = doc.y;
    const relColWidths = [150, 100, 150];
    
    doc.font('Helvetica-Bold');
    x = 50;
    ['人物A', '关系', '人物B'].forEach((text, i) => {
      doc.text(text, x, y, { width: relColWidths[i], align: 'center' });
      x += relColWidths[i];
    });
    
    doc.font('Helvetica');
    y += rowHeight;
    
    relationships.forEach(r => {
      x = 50;
      [r.person1_name, r.relationship_type === 'spouse' ? '夫妻' : '父母-子女', r.person2_name].forEach((text, i) => {
        doc.text(text, x, y, { width: relColWidths[i] });
        x += relColWidths[i];
      });
      y += rowHeight;
      
      if (y > 750) {
        doc.addPage();
        y = 50;
      }
    });
    
    doc.end();
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 导出 Excel
app.get('/api/export/excel', adminMiddleware, async (req, res) => {
  try {
    const persons = db.all('SELECT id, name, gender, birth_date, death_date, notes FROM persons ORDER BY id ASC');
    const relationships = db.all(`
      SELECT r.id, r.person1_id, r.person2_id, r.relationship_type,
        p1.name as person1_name, p2.name as person2_name
      FROM relationships r
      LEFT JOIN persons p1 ON r.person1_id = p1.id
      LEFT JOIN persons p2 ON r.person2_id = p2.id
      ORDER BY r.id ASC
    `);

    const workbook = new ExcelJS.Workbook();
    
    // 人员表
    const personsSheet = workbook.addWorksheet('人员');
    personsSheet.columns = [
      { header: 'ID', key: 'id', width: 10 },
      { header: '姓名', key: 'name', width: 15 },
      { header: '性别', key: 'gender', width: 10 },
      { header: '出生日期', key: 'birth_date', width: 15 },
      { header: '去世日期', key: 'death_date', width: 15 },
      { header: '备注', key: 'notes', width: 30 },
    ];
    
    persons.forEach(p => {
      personsSheet.addRow({
        ...p,
        gender: p.gender === 'male' ? '男' : p.gender === 'female' ? '女' : ''
      });
    });
    
    // 关系表
    const relationsSheet = workbook.addWorksheet('关系');
    relationsSheet.columns = [
      { header: 'ID', key: 'id', width: 10 },
      { header: '人物A_ID', key: 'person1_id', width: 12 },
      { header: '人物A姓名', key: 'person1_name', width: 15 },
      { header: '关系类型', key: 'relationship_type', width: 15 },
      { header: '人物B_ID', key: 'person2_id', width: 12 },
      { header: '人物B姓名', key: 'person2_name', width: 15 },
    ];
    
    relationships.forEach(r => {
      relationsSheet.addRow({
        ...r,
        relationship_type: r.relationship_type === 'spouse' ? '夫妻' : '父母-子女'
      });
    });
    
    // 说明表
    const helpSheet = workbook.addWorksheet('说明');
    helpSheet.columns = [{ header: '说明', width: 80 }];
    helpSheet.addRow(['导入说明：']);
    helpSheet.addRow(['1. 修改现有数据：保持 ID 不变，修改其他字段']);
    helpSheet.addRow(['2. 添加新人员：ID 留空或填 0，系统会自动分配']);
    helpSheet.addRow(['3. 添加新关系：ID 留空或填 0，填写人物 ID 和关系类型']);
    helpSheet.addRow(['4. 关系类型：夫妻 或 父母-子女']);
    helpSheet.addRow(['5. 父母-子女：人物A 是父/母，人物B 是子女']);
    helpSheet.addRow(['6. 导入不会删除已有数据，只做增加和修改']);
    
    // 生成带日期时间的文件名
    const now = new Date();
    const dateStr = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const filename = `家谱数据-${dateStr}.xlsx`;
    
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    // RFC 5987 编码支持中文文件名，同时提供 ASCII 备选
    const asciiFilename = `family-tree-${dateStr}.xlsx`;
    res.setHeader('Content-Disposition', `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(filename)}`);
    
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 导入 Excel
const excelUpload = multer({ 
  storage: multer.memoryStorage(),
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-excel'
    ];
    cb(null, allowedTypes.includes(file.mimetype));
  }
});

app.post('/api/import/excel', adminMiddleware, excelUpload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: '请上传文件' });
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(req.file.buffer);

    const result = {
      persons: { added: 0, updated: 0 },
      relationships: { added: 0, updated: 0 }
    };

    // 导入人员
    const personsSheet = workbook.getWorksheet('人员');
    if (personsSheet) {
      const personMap = {}; // 旧ID -> 新ID
      
      personsSheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // 跳过表头
        
        const id = row.getCell(1).value;
        const name = row.getCell(2).value?.toString().trim();
        let gender = row.getCell(3).value?.toString().trim();
        const birthDate = row.getCell(4).value?.toString().trim() || null;
        const deathDate = row.getCell(5).value?.toString().trim() || null;
        const notes = row.getCell(6).value?.toString().trim() || null;
        
        if (!name) return;
        
        // 转换性别
        if (gender === '男') gender = 'male';
        else if (gender === '女') gender = 'female';
        else gender = null;
        
        if (id && id > 0) {
          // 更新现有人员
          const existing = db.get('SELECT id FROM persons WHERE id = ?', [id]);
          if (existing) {
            db.run(
              'UPDATE persons SET name = ?, gender = ?, birth_date = ?, death_date = ?, notes = ? WHERE id = ?',
              [name, gender, birthDate, deathDate, notes, id]
            );
            result.persons.updated++;
            personMap[id] = id;
          }
        } else {
          // 添加新人员
          const insertResult = db.run(
            'INSERT INTO persons (name, gender, birth_date, death_date, notes) VALUES (?, ?, ?, ?, ?)',
            [name, gender, birthDate, deathDate, notes]
          );
          personMap[id] = insertResult.lastInsertRowid;
          result.persons.added++;
        }
      });
    }

    // 导入关系
    const relationsSheet = workbook.getWorksheet('关系');
    if (relationsSheet) {
      relationsSheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // 跳过表头
        
        const id = row.getCell(1).value;
        let person1Id = row.getCell(2).value;
        let person2Id = row.getCell(5).value;
        let relType = row.getCell(4).value?.toString().trim();
        
        if (!person1Id || !person2Id || !relType) return;
        
        // 转换关系类型
        if (relType === '夫妻') relType = 'spouse';
        else if (relType === '父母-子女') relType = 'parent_child';
        else return;
        
        if (id && id > 0) {
          // 更新现有关系
          const existing = db.get('SELECT id FROM relationships WHERE id = ?', [id]);
          if (existing) {
            db.run(
              'UPDATE relationships SET person1_id = ?, person2_id = ?, relationship_type = ? WHERE id = ?',
              [person1Id, person2Id, relType, id]
            );
            result.relationships.updated++;
          }
        } else {
          // 添加新关系（检查是否已存在）
          const existing = db.get(
            'SELECT id FROM relationships WHERE person1_id = ? AND person2_id = ? AND relationship_type = ?',
            [person1Id, person2Id, relType]
          );
          if (!existing) {
            db.run(
              'INSERT INTO relationships (person1_id, person2_id, relationship_type) VALUES (?, ?, ?)',
              [person1Id, person2Id, relType]
            );
            result.relationships.added++;
          }
        }
      });
    }

    db.save();
    
    res.json({ 
      success: true, 
      message: `导入完成！人员：新增 ${result.persons.added}，更新 ${result.persons.updated}；关系：新增 ${result.relationships.added}，更新 ${result.relationships.updated}`,
      result 
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 启动服务器
async function start() {
  await db.init();
  initDatabase();
  app.listen(PORT, () => {
    console.log(`家谱API服务器运行在 http://localhost:${PORT}`);
  });
}

start();

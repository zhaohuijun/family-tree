const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'family.db');
let db = null;

async function initDatabase() {
  const SQL = await initSqlJs();
  
  if (fs.existsSync(dbPath)) {
    const buffer = fs.readFileSync(dbPath);
    db = new SQL.Database(buffer);
  } else {
    db = new SQL.Database();
  }
  
  // 人员表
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
  
  // 人员照片表（支持多张照片）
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

  // 关系表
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
  
  // 用户表
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'admin',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  // 索引
  db.run(`CREATE INDEX IF NOT EXISTS idx_relationships_person1 ON relationships(person1_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_relationships_person2 ON relationships(person2_id)`);
  db.run(`CREATE INDEX IF NOT EXISTS idx_person_photos_person ON person_photos(person_id)`);
  
  saveDatabase();
  console.log('数据库初始化完成');
}

function saveDatabase() {
  if (db) {
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
  }
}

function all(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const results = [];
  while (stmt.step()) {
    results.push(stmt.getAsObject());
  }
  stmt.free();
  return results;
}

function get(sql, params = []) {
  const results = all(sql, params);
  return results.length > 0 ? results[0] : undefined;
}

function run(sql, params = []) {
  const changesBefore = db.getRowsModified();
  db.run(sql, params);
  const changes = db.getRowsModified() - changesBefore;
  const lastInsertRowidResult = db.exec("SELECT last_insert_rowid() as id");
  const lastInsertRowid = lastInsertRowidResult.length > 0 ? lastInsertRowidResult[0].values[0][0] : 0;
  saveDatabase();
  return { lastInsertRowid, changes };
}

module.exports = {
  init: initDatabase,
  all,
  get,
  run,
  save: saveDatabase
};

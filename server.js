const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// ==================== تشخیص مسیر پایه (سازگار با exe) ====================
const isPkg = typeof process.pkg !== 'undefined';
const BASE_DIR = isPkg ? path.dirname(process.execPath) : __dirname;

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));

// ==================== جلوگیری از کش شدن فایل‌ها ====================
app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    next();
});

app.use(express.static(path.join(BASE_DIR, 'public')));

// ==================== تنظیمات آپلود فایل گزارش ====================
const rptDir = path.join(BASE_DIR, 'public', 'uploads', 'reports');
if (!fs.existsSync(rptDir)) {
    fs.mkdirSync(rptDir, { recursive: true });
}

const rptStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, rptDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const rptUploader = multer({ storage: rptStorage, limits: { fileSize: 100 * 1024 * 1024 } });

app.post('/api/upload', rptUploader.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'فایلی دریافت نشد' });
    res.json({ url: '/uploads/reports/' + req.file.filename, name: req.file.originalname });
});

// ==================== مسیر دیتابیس ====================
const dbDir = path.join(BASE_DIR, 'db');
if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir);
}
const dbPath = path.join(dbDir, 'farhan.db');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) console.error('DB error:', err);
    else console.log('✅ DB connected');
});
// ==================== اضافه کردن ستون payments به جدول invoices ====================
db.run(`ALTER TABLE invoices ADD COLUMN payments TEXT DEFAULT '[]'`, function(err) {
    if (err && !err.message.includes('duplicate column name')) {
        console.error('خطا در اضافه کردن ستون payments:', err);
    } else {
        console.log('✅ ستون payments به جدول invoices اضافه شد (یا قبلاً وجود داشت)');
    }
});
// ================================================================================

// اضافه کردن ستون files به گزارش‌های قدیمی (اگر وجود نداشته باشد)
db.run(`ALTER TABLE reports ADD COLUMN files TEXT`, function(err) {
    if (err && !err.message.includes('duplicate column name')) {
        console.error('خطا در اضافه کردن ستون files:', err);
    }
});

// ==================== ساخت تمام جداول به صورت یکجا و تمیز ====================
const createTablesSQL = `
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, fullname TEXT NOT NULL,
        password TEXT NOT NULL, roleTitle TEXT, status TEXT DEFAULT 'active',
        phone TEXT, customPerms TEXT DEFAULT '{}', projectAccessAll INTEGER DEFAULT 1,
        projectIds TEXT DEFAULT '[]', lastLogin TEXT, createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, client TEXT, contractNumber TEXT,
        start TEXT, end TEXT, budget REAL DEFAULT 0, status TEXT DEFAULT 'active',
        description TEXT, contractImages TEXT DEFAULT '[]', physicalProgress INTEGER DEFAULT 0,
        createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS reports (
        id TEXT PRIMARY KEY, projectId TEXT, number TEXT, date TEXT, day TEXT,
        client TEXT, supervisor TEXT, tempMin TEXT, tempMax TEXT, weather TEXT,
        staff TEXT DEFAULT '[]', subcontractors TEXT DEFAULT '[]', machinery TEXT DEFAULT '[]',
        materials TEXT DEFAULT '[]', activities TEXT DEFAULT '[]', notes TEXT,
        images TEXT DEFAULT '[]', files TEXT DEFAULT '[]', createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS correspondence (
        id TEXT PRIMARY KEY, number TEXT, type TEXT, date TEXT, projectId TEXT,
        party TEXT, title TEXT, body TEXT, attachments TEXT DEFAULT '[]',
        createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS projWarehouse (
        id TEXT PRIMARY KEY, itemId TEXT, projectId TEXT, qty REAL, date TEXT,
        price REAL, source TEXT, supplierId TEXT, by TEXT, createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS movements (
        id TEXT PRIMARY KEY, date TEXT, type TEXT, itemName TEXT, qty REAL, unit TEXT,
        projectId TEXT, destName TEXT, ref TEXT, by TEXT, createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS requests (
        id TEXT PRIMARY KEY, number TEXT, projectId TEXT, items TEXT DEFAULT '[]',
        priority TEXT, needDate TEXT, description TEXT, requester TEXT, date TEXT,
        status TEXT DEFAULT 'pending', purchased INTEGER DEFAULT 0, approvedBy TEXT,
        approverRole TEXT, approvedAt TEXT, cancelReason TEXT, purchasedInvoice TEXT,
        purchasedAt TEXT, createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS expenses (
        id TEXT PRIMARY KEY, projectId TEXT, destName TEXT, title TEXT, amount REAL,
        category TEXT, date TEXT, source TEXT, ref TEXT, invId TEXT, desc TEXT,
        createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS machinery (
        id TEXT PRIMARY KEY, name TEXT, type TEXT, projectId TEXT, plate TEXT,
        status TEXT, createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY, title TEXT, description TEXT, assignee TEXT, priority TEXT,
        date TEXT, alarm TEXT, status TEXT, createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS warehouse (
        id TEXT PRIMARY KEY, name TEXT UNIQUE, category TEXT, unit TEXT,
        qty REAL DEFAULT 0, min REAL DEFAULT 0, price REAL DEFAULT 0,
        supplierId TEXT, priceHistory TEXT DEFAULT '[]', createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS personnel (
        id TEXT PRIMARY KEY, name TEXT, nid TEXT, role TEXT, phone TEXT, hire TEXT,
        salary REAL, status TEXT, createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS payroll (
        id TEXT PRIMARY KEY, personId TEXT, month TEXT, base REAL, overtime REAL,
        deduct REAL, createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS attendance (
        id TEXT PRIMARY KEY, personnelId TEXT, date TEXT, status TEXT, hours REAL,
        description TEXT, createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS suppliers (
        id TEXT PRIMARY KEY, name TEXT, personType TEXT, type TEXT, phone TEXT,
        email TEXT, address TEXT, createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS invoices (
        id TEXT PRIMARY KEY, number TEXT, invoiceNumber TEXT, supplierId TEXT,
        projectId TEXT, destName TEXT, date TEXT, status TEXT, desc TEXT,
        items TEXT DEFAULT '[]', amount REAL, warehouseMode TEXT, fromRequest TEXT,
        attachments TEXT DEFAULT '[]', payments TEXT DEFAULT '[]', createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS activities (
        id TEXT PRIMARY KEY, text TEXT, icon TEXT, by TEXT, link TEXT,
        readBy TEXT DEFAULT '[]', createdAt TEXT, updatedAt TEXT
    );
    CREATE TABLE IF NOT EXISTS petty_cash (
        id TEXT PRIMARY KEY,
        projectId TEXT NOT NULL,
        name TEXT NOT NULL,
        amount REAL DEFAULT 0,
        transactions TEXT DEFAULT '[]',
        createdAt TEXT,
        updatedAt TEXT
    );
`;

db.exec(createTablesSQL, (err) => {
    if (err) {
        console.error('❌ Error creating tables:', err);
    } else {
        console.log('✅ Tables created - Database is ready!');
        
        // ساخت کاربر ادمین پیش‌فرض اگر وجود نداشته باشد
        db.get('SELECT COUNT(*) as count FROM users', [], (err, row) => {
            if (err) return console.error('Error checking users:', err);
            if (row.count === 0) {
                console.log('Creating admin user...');
                const adminData = {
                    id: 'admin_' + Date.now(), username: 'admin', fullname: 'مدیر سامانه',
                    password: '123456', roleTitle: 'System Admin', status: 'active',
                    customPerms: JSON.stringify({
                        "dashboard": true, "history.view": true,
                        "projects": true, "projects.list": true, "projects.edit": true,
                        "projects.report": true, "projects.report.edit": true,
                        "projects.report.import": true, "projects.report.export": true,
                        "projects.correspondence": true, "projects.correspondence.edit": true,
                        "projects.warehouse": true, "projects.warehouse.edit": true,
                        "projects.requests": true, "projects.requests.edit": true,
                        "projects.requests.approve": true, "projects.expenses": true,
                        "projects.expenses.export": true, "projects.machinery": true,
                        "projects.machinery.edit": true, "invoices": true, "invoices.edit": true,
                        "tasks": true, "tasks.edit": true, "warehouse": true, "warehouse.edit": true,
                        "personnel": true, "personnel.edit": true, "personnel.payroll": true,
                        "suppliers": true, "suppliers.edit": true, "users.manage": true
                    }),
                    projectAccessAll: 1, projectIds: '[]',
                    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
                };
                const keys = Object.keys(adminData);
                const values = Object.values(adminData);
                const placeholders = keys.map(() => '?').join(',');
                db.run(`INSERT INTO users (${keys.join(',')}) VALUES (${placeholders})`, values, (err) => {
                    if (err) console.error('Error creating admin:', err);
                    else console.log('✅ Admin user created');
                    startServer();
                });
            } else {
                console.log('✅ Admin user already exists');
                startServer();
            }
        });
    }
});

// ==================== لیست جداول معتبر و فیلدهای JSON ====================
const VALID_COLLECTIONS = [
    'users', 'projects', 'reports', 'correspondence', 'projWarehouse',
    'movements', 'requests', 'expenses', 'machinery', 'tasks',
    'warehouse', 'personnel', 'payroll', 'attendance', 'suppliers',
    'invoices', 'activities'
];

const JSON_FIELDS = {
    users: ['customPerms', 'projectIds'],
    projects: ['contractImages'],
    reports: ['staff', 'subcontractors', 'machinery', 'materials', 'activities', 'images', 'files'], // ✅ 'files' اضافه شد
    correspondence: ['attachments'],
    requests: ['items'],
    invoices: ['items', 'attachments', 'payments'],
    warehouse: ['priceHistory'],
    activities: ['readBy'],
    petty_cash: ['transactions']
};

function stringifyFields(collection, data) {
    const fields = JSON_FIELDS[collection] || [];
    const newData = { ...data };
    fields.forEach(field => {
        if (newData[field] !== undefined && typeof newData[field] !== 'string') {
            newData[field] = JSON.stringify(newData[field]);
        }
    });
    return newData;
}

function parseFields(collection, rows) {
    const fields = JSON_FIELDS[collection] || [];
    if (!rows) return [];
    const processRow = (row) => {
        const newRow = { ...row };
        fields.forEach(field => {
            if (newRow[field] && typeof newRow[field] === 'string') {
                try { newRow[field] = JSON.parse(newRow[field]); } catch (e) {}
            }
        });
        return newRow;
    };
    return Array.isArray(rows) ? rows.map(processRow) : [processRow(rows)];
}

// ==================== مسیرهای API عمومی ====================
app.get('/api/test', (req, res) => {
    res.json({ success: true, message: 'Server is running!' });
});
// ==================== کد شناسایی نسخه سرور ====================
app.get('/api/version', (req, res) => {
    res.json({ 
        version: 'v2.5-petty-cash-2026',
        lastUpdate: '1405-08-21',
        hasPettyCashAPI: true,
        message: '✅ این سرور جدید است و تنخواه دارد'
    });
});
// ================================================================
app.get('/api/data/:collection', (req, res) => {
    const collection = req.params.collection;
    if (!VALID_COLLECTIONS.includes(collection)) return res.status(400).json({ error: 'Invalid collection' });
    db.all('SELECT * FROM ' + collection, [], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        var result = parseFields(collection, rows);
if (collection === 'users') {
    result = result.map(function(u) {
        u.projectAccessAll = (u.projectAccessAll === 1 || u.projectAccessAll === true);
        return u;
    });
}
res.json(result);
    });
});

app.post('/api/data/:collection', (req, res) => {
    const collection = req.params.collection;
    if (!VALID_COLLECTIONS.includes(collection)) return res.status(400).json({ error: 'Invalid collection' });
    
    const data = req.body;
    const id = data.id || Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
    const now = new Date().toISOString();
    
    const finalData = stringifyFields(collection, { ...data, id, createdAt: data.createdAt || now, updatedAt: data.updatedAt || now });
    const keys = Object.keys(finalData);
    const values = Object.values(finalData);
    const safeKeys = keys.map(k => '"' + k + '"').join(', ');
    const placeholders = keys.map(() => '?').join(', ');
    const query = 'INSERT INTO "' + collection + '" (' + safeKeys + ') VALUES (' + placeholders + ')';
    
    db.run(query, values, function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json(parseFields(collection, finalData)[0]);
    });
});

app.put('/api/data/:collection/:id', (req, res) => {
    const collection = req.params.collection;
    const id = req.params.id;
    if (!VALID_COLLECTIONS.includes(collection)) return res.status(400).json({ error: 'Invalid collection' });

    const updates = req.body;
    const cleanedData = {};
    for (const key in updates) {
        if (updates[key] !== undefined && updates[key] !== null && String(key).trim() !== '') {
            cleanedData[key] = updates[key];
        }
    }
    cleanedData.updatedAt = new Date().toISOString();
    const finalData = stringifyFields(collection, cleanedData);
    const keys = Object.keys(finalData);
    const values = Object.values(finalData);
    if (keys.length === 0) return res.status(400).json({ error: 'No valid fields to update' });

    const setClause = keys.map(k => '"' + String(k).trim() + '" = ?').join(', ');
    const query = 'UPDATE "' + collection + '" SET ' + setClause + ' WHERE id = ?';

    db.run(query, [...values, id], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true });
    });
});

app.delete('/api/data/:collection/:id', (req, res) => {
    const collection = req.params.collection;
    const id = req.params.id;
    if (!VALID_COLLECTIONS.includes(collection)) return res.status(400).json({ error: 'Invalid collection' });
    db.run(`DELETE FROM "${collection}" WHERE id = ?`, [id], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true });
    });
});

// ==================== API های اختصاصی تنخواه (فقط یک بار!) ====================
app.get('/api/petty-cash/:projectId', (req, res) => {
  db.all('SELECT * FROM petty_cash WHERE projectId = ?', [req.params.projectId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/petty-cash', (req, res) => {
  const { id, projectId, name, amount, transactions } = req.body;
  const now = new Date().toISOString();
  db.run(
    'INSERT INTO petty_cash (id, projectId, name, amount, transactions, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, projectId, name, amount || 0, JSON.stringify(transactions || []), now, now],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id, projectId, name, amount: amount || 0, transactions: transactions || [], createdAt: now, updatedAt: now });
    }
  );
});

app.put('/api/petty-cash/:id', (req, res) => {
  const { amount, transactions } = req.body;
  const now = new Date().toISOString();
  db.run(
    'UPDATE petty_cash SET amount = ?, transactions = ?, updatedAt = ? WHERE id = ?',
    [amount, JSON.stringify(transactions), now, req.params.id],
    function(err) {
      if (err) return res.status(500).json({ error: err.message });
      if (this.changes === 0) return res.status(404).json({ error: 'تنخواه یافت نشد' });
      res.json({ id: req.params.id, amount, transactions, updatedAt: now });
    }
  );
});

app.delete('/api/petty-cash/:id', (req, res) => {
  db.run('DELETE FROM petty_cash WHERE id = ?', [req.params.id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: 'تنخواه یافت نشد' });
    res.json({ success: true });
  });
});
// ============================================================================
// ==================== API دریافت تمام پرداختی‌ها ====================
   console.log('🔥 🔥 🔥 مسیر payments در کد وجود دارد و خوانده شد! 🔥 🔥 🔥');
app.get('/api/payments', (req, res) => {
  db.all('SELECT id, number, invoiceNumber, projectId, payments FROM invoices WHERE payments IS NOT NULL AND payments != \'[]\'', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    // parse کردن payments برای هر ردیف
    var result = [];
    rows.forEach(function(row) {
      var payments = [];
      try { payments = JSON.parse(row.payments || '[]'); } catch(e) {}
      payments.forEach(function(p) {
        result.push({
          ...p,
          invoiceId: row.id,
          invoiceNumber: row.invoiceNumber || row.number,
          projectId: row.projectId
        });
      });
    });
    res.json(result);
  });
});
// ============================================================
// ==================== ردیاب خطاهای پنهان ====================
process.on('uncaughtException', (err) => {
    console.error('❌ خطای کشنده (Uncaught Exception):', err);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ خطای پرامیس حل نشده (Unhandled Rejection):', reason);
});

// ==================== تابع شروع سرور ====================
function startServer() {
    const server = app.listen(PORT, () => {
        console.log('');
        console.log('🚀 Server running on port ' + PORT);
        console.log('🔗 Dashboard: http://localhost:' + PORT);
        console.log('⚠️ لطفاً مرورگر را باز کنید و آدرس بالا را وارد نمایید.');
        console.log('');
    });

    const heartbeat = setInterval(() => {}, 60000);

    process.on('SIGINT', () => {
        console.log('\n🛑 Shutting down gracefully...');
        clearInterval(heartbeat);
        server.close(() => {
            db.close();
            process.exit(0);
        });
    });
}

// @ts-nocheck
// Browser-only demo backend. Replaces the Node + SQLite server: the same schema, business rules,
// role checks and seeded fictional data run in the browser on sql.js (SQLite compiled to WebAssembly).
// The database lives in memory and is saved to localStorage after every change. Demo logins only.
import initSqlJs from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';

const STORE_KEY = 'northwind-demo-db-v1';
let raw;
let loaded = false;
const dirty = () => { if (!loaded) return; try { const u = raw.export(); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); localStorage.setItem(STORE_KEY, btoa(s)); } catch {} };
const norm = a => a.map(x => (x === undefined ? null : x));
export const db = {
  exec(sql) { raw.exec(sql); },
  prepare(sql) {
    return {
      run(...a) { raw.run(sql, norm(a)); const id = raw.exec('SELECT last_insert_rowid()')[0].values[0][0]; return { lastInsertRowid: id }; },
      get(...a) { const st = raw.prepare(sql); try { st.bind(norm(a)); return st.step() ? st.getAsObject() : undefined; } finally { st.free(); } },
      all(...a) { const st = raw.prepare(sql); const out = []; try { st.bind(norm(a)); while (st.step()) out.push(st.getAsObject()); } finally { st.free(); } return out; },
    };
  },
};
function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; }
  catch (e) { db.exec('ROLLBACK'); throw e; }
}
const today = () => new Date().toISOString().slice(0, 10);
const pad = (p, n) => p + '-' + String(n).padStart(4, '0');

export async function initBackend() {
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  let saved = null;
  try { saved = localStorage.getItem(STORE_KEY); } catch {}
  if (saved) { try { raw = new SQL.Database(Uint8Array.from(atob(saved), c => c.charCodeAt(0))); } catch { raw = null; } }
  if (!raw) raw = new SQL.Database();
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, pass TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY, sku TEXT UNIQUE NOT NULL, name TEXT NOT NULL, category TEXT DEFAULT '', unit TEXT DEFAULT 'pcs', price REAL NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, stock INTEGER NOT NULL DEFAULT 0, reorder INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS stock_moves(id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id), qty INTEGER NOT NULL, reason TEXT NOT NULL, ref TEXT DEFAULT '', at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS customers(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT DEFAULT '', phone TEXT DEFAULT '', city TEXT DEFAULT '', credit_limit REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS suppliers(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT DEFAULT '', phone TEXT DEFAULT '', city TEXT DEFAULT '', terms TEXT DEFAULT 'Net 30');
CREATE TABLE IF NOT EXISTS sales(id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES customers(id), date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', total REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sale_lines(id INTEGER PRIMARY KEY, sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE, product_id INTEGER NOT NULL REFERENCES products(id), qty INTEGER NOT NULL, price REAL NOT NULL);
CREATE TABLE IF NOT EXISTS purchases(id INTEGER PRIMARY KEY, supplier_id INTEGER NOT NULL REFERENCES suppliers(id), date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ordered', total REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS purchase_lines(id INTEGER PRIMARY KEY, purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE, product_id INTEGER NOT NULL REFERENCES products(id), qty INTEGER NOT NULL, cost REAL NOT NULL);
CREATE TABLE IF NOT EXISTS invoices(id INTEGER PRIMARY KEY, sale_id INTEGER UNIQUE NOT NULL REFERENCES sales(id), customer_id INTEGER NOT NULL REFERENCES customers(id), date TEXT NOT NULL, due TEXT NOT NULL, total REAL NOT NULL);
CREATE TABLE IF NOT EXISTS payments(id INTEGER PRIMARY KEY, invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE, amount REAL NOT NULL, date TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS departments(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS employees(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT DEFAULT '', phone TEXT DEFAULT '', department_id INTEGER REFERENCES departments(id), title TEXT DEFAULT '', salary REAL DEFAULT 0, hired TEXT, status TEXT DEFAULT 'active');
CREATE TABLE IF NOT EXISTS leaves(id INTEGER PRIMARY KEY, employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE, type TEXT NOT NULL, start TEXT NOT NULL, end TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending');
`);


  seed();
  loaded = true;
  dirty();
}

export function resetDemoData() { try { localStorage.removeItem(STORE_KEY); } catch {} location.reload(); }

// ---- demo data ----
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const day = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return d.toISOString().slice(0, 10); };

function seed() {
  if (db.prepare('SELECT COUNT(*) n FROM users').get().n) return;
  const r = rng(42), pick = a => a[Math.floor(r() * a.length)], int = (a, b) => a + Math.floor(r() * (b - a + 1));
  tx(() => {
    const pw = 'demo123';
    for (const [u, n, role] of [['admin', 'Amira Hassan', 'admin'], ['sales', 'Omar Said', 'sales'], ['purchasing', 'Layla Nasser', 'purchasing'], ['warehouse', 'Karim Fouad', 'warehouse'], ['hr', 'Salma Adel', 'hr'], ['accountant', 'Youssef Mourad', 'accountant']])
      db.prepare('INSERT INTO users(username,name,role,pass) VALUES(?,?,?,?)').run(u, n, role, pw);
    const cats = { Office: ['Notebook A5', 'Ballpoint Pens (box)', 'Desk Organizer', 'Stapler', 'Printer Paper (ream)', 'Whiteboard Markers'], Electronics: ['USB-C Cable', 'Wireless Mouse', 'Mechanical Keyboard', 'Webcam HD', 'Laptop Stand', 'Power Bank 10k'], Furniture: ['Office Chair', 'Standing Desk', 'Bookshelf', 'Filing Cabinet'], Kitchen: ['Coffee Beans 1kg', 'Electric Kettle', 'Mug Set', 'Water Bottle'], Safety: ['First Aid Kit', 'Fire Extinguisher', 'Safety Gloves', 'Hi-Vis Vest'] };
    let sku = 1000; const prods = [];
    for (const [cat, names] of Object.entries(cats)) for (const n of names) {
      const cost = +(int(3, 120) + r()).toFixed(2), price = +(cost * (1.25 + r() * .5)).toFixed(2);
      const p = db.prepare('INSERT INTO products(sku,name,category,price,cost,stock,reorder) VALUES(?,?,?,?,?,?,?)').run('SKU-' + (sku++), n, cat, price, cost, 0, int(10, 40));
      prods.push({ id: Number(p.lastInsertRowid), price, cost });
    }
    const cn = ['Nile Trading Co.', 'Delta Supplies', 'Alexandria Printworks', 'Cairo Tech Hub', 'Giza Logistics', 'Red Sea Offices', 'Luxor Hospitality', 'Sinai Builders', 'Mediterranean Foods', 'Aswan Clinics', 'Pyramid Studios', 'Suez Marine', 'Oasis Schools', 'Horus Retail', 'Sahara Energy'];
    const cities = ['Cairo', 'Alexandria', 'Giza', 'Luxor', 'Aswan', 'Suez'];
    const custs = cn.map((n, i) => Number(db.prepare('INSERT INTO customers(name,email,phone,city,credit_limit) VALUES(?,?,?,?,?)').run(n, `buyer${i + 1}@example.com`, '+20 10 0000 ' + (1000 + i), pick(cities), int(2, 20) * 1000).lastInsertRowid));
    const sn = ['Orient Wholesale', 'Karnak Imports', 'Memphis Paper Mills', 'Zamalek Electronics', 'Fayoum Furniture', 'Safe & Sound Ltd', 'Bean Origin Co.', 'Mokattam Metals'];
    const sups = sn.map((n, i) => Number(db.prepare('INSERT INTO suppliers(name,email,phone,city,terms) VALUES(?,?,?,?,?)').run(n, `sales${i + 1}@example.org`, '+20 12 0000 ' + (2000 + i), pick(cities), pick(['Net 15', 'Net 30', 'Net 45', 'Prepaid'])).lastInsertRowid));
    // purchases (received) give opening stock
    const move = (pid, qty, reason, ref, at) => db.prepare('INSERT INTO stock_moves(product_id,qty,reason,ref,at) VALUES(?,?,?,?,?)').run(pid, qty, reason, ref, at);
    const addStock = (pid, q) => db.prepare('UPDATE products SET stock=stock+? WHERE id=?').run(q, pid);
    for (let i = 0; i < 14; i++) {
      const date = day(-int(30, 200)), lines = prods.slice().sort(() => r() - .5).slice(0, int(3, 7)).map(p => ({ p, q: int(40, 200) }));
      const total = +lines.reduce((s, l) => s + l.q * l.p.cost, 0).toFixed(2);
      const id = Number(db.prepare('INSERT INTO purchases(supplier_id,date,status,total) VALUES(?,?,?,?)').run(pick(sups), date, 'received', total).lastInsertRowid);
      for (const l of lines) { db.prepare('INSERT INTO purchase_lines(purchase_id,product_id,qty,cost) VALUES(?,?,?,?)').run(id, l.p.id, l.q, l.p.cost); addStock(l.p.id, l.q); move(l.p.id, l.q, 'purchase', 'PO-' + String(id).padStart(4, '0'), date); }
    }
    for (let i = 0; i < 3; i++) {
      const lines = prods.slice(i * 4, i * 4 + 4).map(p => ({ p, q: int(20, 60) }));
      const id = Number(db.prepare('INSERT INTO purchases(supplier_id,date,status,total) VALUES(?,?,?,?)').run(pick(sups), day(-int(1, 8)), 'ordered', +lines.reduce((s, l) => s + l.q * l.p.cost, 0).toFixed(2)).lastInsertRowid);
      for (const l of lines) db.prepare('INSERT INTO purchase_lines(purchase_id,product_id,qty,cost) VALUES(?,?,?,?)').run(id, l.p.id, l.q, l.p.cost);
    }
    // sales over ~6 months, mostly confirmed + invoiced
    const sales = [];
    for (let i = 0; i < 70; i++) {
      const date = day(-Math.floor(Math.pow(r(), 1.3) * 180)), lines = prods.slice().sort(() => r() - .5).slice(0, int(1, 4)).map(p => ({ p, q: int(2, 14) }));
      const total = +lines.reduce((s, l) => s + l.q * l.p.price, 0).toFixed(2);
      const status = i < 66 ? 'confirmed' : 'draft';
      const id = Number(db.prepare('INSERT INTO sales(customer_id,date,status,total) VALUES(?,?,?,?)').run(pick(custs), date, status, total).lastInsertRowid);
      for (const l of lines) db.prepare('INSERT INTO sale_lines(sale_id,product_id,qty,price) VALUES(?,?,?,?)').run(id, l.p.id, l.q, l.p.price);
      if (status === 'confirmed') {
        for (const l of lines) { addStock(l.p.id, -l.q); move(l.p.id, -l.q, 'sale', 'SO-' + String(id).padStart(4, '0'), date); }
        const cust = db.prepare('SELECT customer_id FROM sales WHERE id=?').get(id).customer_id;
        const d = new Date(date); d.setDate(d.getDate() + 30);
        const inv = Number(db.prepare('INSERT INTO invoices(sale_id,customer_id,date,due,total) VALUES(?,?,?,?,?)').run(id, cust, date, d.toISOString().slice(0, 10), total).lastInsertRowid);
        const age = (Date.now() - new Date(date)) / 864e5, x = r();
        if (age > 45 ? x < .85 : x < .35) db.prepare('INSERT INTO payments(invoice_id,amount,date) VALUES(?,?,?)').run(inv, total, day(-Math.max(0, Math.floor(age) - int(3, 25))));
        else if (x < .5) db.prepare('INSERT INTO payments(invoice_id,amount,date) VALUES(?,?,?)').run(inv, +(total * .4).toFixed(2), day(-Math.max(0, Math.floor(age) - 5)));
      }
    }
    // keep stock non-negative and healthy: top up with an adjustment, leave a few low
    for (const p of db.prepare('SELECT id,stock,reorder FROM products').all()) {
      if (p.stock < 0) { addStock(p.id, -p.stock + int(5, 60)); move(p.id, -p.stock + 0, 'adjustment', 'Opening count', day(-1)); }
    }
    db.exec('UPDATE products SET stock=reorder-3 WHERE id IN (2,9,17)');
    const depts = ['Management', 'Sales', 'Purchasing', 'Warehouse', 'Finance', 'HR'].map(n => Number(db.prepare('INSERT INTO departments(name) VALUES(?)').run(n).lastInsertRowid));
    const emps = [['Amira Hassan', 0, 'General Manager', 4200], ['Omar Said', 1, 'Sales Lead', 2100], ['Nour Khaled', 1, 'Sales Representative', 1400], ['Hana Mostafa', 1, 'Sales Representative', 1350], ['Layla Nasser', 2, 'Purchasing Manager', 1900], ['Tarek Samir', 2, 'Buyer', 1300], ['Karim Fouad', 3, 'Warehouse Supervisor', 1600], ['Mina Girgis', 3, 'Warehouse Clerk', 950], ['Rana Ali', 3, 'Driver', 900], ['Youssef Mourad', 4, 'Accountant', 1700], ['Dina Farid', 4, 'Accounts Clerk', 1100], ['Salma Adel', 5, 'HR Officer', 1500]];
    const eids = emps.map(([n, d, t, s], i) => Number(db.prepare('INSERT INTO employees(name,email,phone,department_id,title,salary,hired,status) VALUES(?,?,?,?,?,?,?,?)').run(n, n.toLowerCase().replace(' ', '.') + '@example.com', '+20 11 0000 ' + (3000 + i), depts[d], t, s, day(-int(100, 1800)), i === 8 ? 'on_leave' : 'active').lastInsertRowid));
    [[2, 'annual', 5, 9, 'approved'], [8, 'sick', -3, 2, 'approved'], [3, 'annual', 12, 18, 'pending'], [7, 'unpaid', 20, 22, 'pending'], [5, 'annual', -30, -26, 'approved'], [10, 'sick', -10, -9, 'rejected']].forEach(([e, t, a, b, s]) => db.prepare('INSERT INTO leaves(employee_id,type,start,end,status) VALUES(?,?,?,?,?)').run(eids[e], t, day(a), day(b), s));
  });
}

// ---- roles: module -> 'r' (read) | 'w' (read + write) ----
export const ROLES = {
  admin: { inventory: 'w', customers: 'w', suppliers: 'w', sales: 'w', purchasing: 'w', invoicing: 'w', hr: 'w', reports: 'r', admin: 'w' },
  sales: { inventory: 'r', customers: 'w', suppliers: '', sales: 'w', purchasing: '', invoicing: 'r', hr: '', reports: 'r', admin: '' },
  purchasing: { inventory: 'r', customers: '', suppliers: 'w', sales: '', purchasing: 'w', invoicing: '', hr: '', reports: 'r', admin: '' },
  warehouse: { inventory: 'w', customers: '', suppliers: 'r', sales: 'r', purchasing: 'w', invoicing: '', hr: '', reports: 'r', admin: '' },
  hr: { inventory: '', customers: '', suppliers: '', sales: '', purchasing: '', invoicing: '', hr: 'w', reports: 'r', admin: '' },
  accountant: { inventory: 'r', customers: 'r', suppliers: 'r', sales: 'r', purchasing: 'r', invoicing: 'w', hr: 'r', reports: 'r', admin: '' },
};
const can = (u, mod, write) => { const p = ROLES[u.role]?.[mod] || ''; return write ? p === 'w' : p !== ''; };

class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const bad = (m) => new HttpError(400, m);
const num = (v, name, min = 0) => { const n = Number(v); if (!Number.isFinite(n) || n < min) throw bad(`${name} must be a number >= ${min}`); return n; };
const str = (v, name, req = false) => { v = String(v ?? '').trim(); if (req && !v) throw bad(`${name} is required`); return v.slice(0, 200); };
const round = n => Math.round(n * 100) / 100;

// ---- generic master data ----
const MASTER = {
  products: { mod: 'inventory', list: 'SELECT * FROM products ORDER BY name',
    clean: b => ({ sku: str(b.sku, 'sku', true), name: str(b.name, 'name', true), category: str(b.category), unit: str(b.unit) || 'pcs', price: num(b.price, 'price'), cost: num(b.cost, 'cost'), reorder: num(b.reorder, 'reorder') }) },
  customers: { mod: 'customers', list: 'SELECT * FROM customers ORDER BY name',
    clean: b => ({ name: str(b.name, 'name', true), email: str(b.email), phone: str(b.phone), city: str(b.city), credit_limit: num(b.credit_limit || 0, 'credit_limit') }) },
  suppliers: { mod: 'suppliers', list: 'SELECT * FROM suppliers ORDER BY name',
    clean: b => ({ name: str(b.name, 'name', true), email: str(b.email), phone: str(b.phone), city: str(b.city), terms: str(b.terms) }) },
  employees: { mod: 'hr', list: 'SELECT e.*, d.name AS department FROM employees e LEFT JOIN departments d ON d.id=e.department_id ORDER BY e.name',
    clean: b => ({ name: str(b.name, 'name', true), email: str(b.email), phone: str(b.phone), department_id: b.department_id ? num(b.department_id, 'department') : null, title: str(b.title), salary: num(b.salary || 0, 'salary'), hired: str(b.hired) || today(), status: ['active', 'on_leave', 'left'].includes(b.status) ? b.status : 'active' }) },
};
function crud(name, M, method, id, body, user) {
  if (!can(user, M.mod, method !== 'GET')) throw new HttpError(403, 'Not allowed for your role');
  if (method === 'GET') return db.prepare(M.list).all();
  if (method === 'POST') {
    const c = M.clean(body), k = Object.keys(c);
    const r = db.prepare(`INSERT INTO ${name}(${k}) VALUES(${k.map(() => '?')})`).run(...k.map(x => c[x]));
    return { id: Number(r.lastInsertRowid) };
  }
  if (method === 'PUT') {
    const c = M.clean(body), k = Object.keys(c);
    db.prepare(`UPDATE ${name} SET ${k.map(x => x + '=?')} WHERE id=?`).run(...k.map(x => c[x]), id);
    return { ok: true };
  }
  if (method === 'DELETE') { db.prepare(`DELETE FROM ${name} WHERE id=?`).run(id); return { ok: true }; }
}

// ---- documents ----
const saleTotals = 'SELECT s.*, c.name AS customer FROM sales s JOIN customers c ON c.id=s.customer_id';
const invSql = `SELECT i.*, c.name AS customer, s.id AS sale_id,
  COALESCE((SELECT SUM(amount) FROM payments WHERE invoice_id=i.id),0) AS paid FROM invoices i JOIN customers c ON c.id=i.customer_id JOIN sales s ON s.id=i.sale_id`;
const withStatus = r => ({ ...r, number: pad('INV', r.id), balance: round(r.total - r.paid), status: r.paid >= r.total - 0.005 ? 'paid' : r.due < today() ? 'overdue' : 'unpaid' });

function cleanLines(lines, priceKey) {
  if (!Array.isArray(lines) || !lines.length) throw bad('Add at least one line');
  if (lines.length > 50) throw bad('Too many lines');
  return lines.map(l => {
    const p = db.prepare('SELECT id FROM products WHERE id=?').get(l.product_id);
    if (!p) throw bad('Unknown product');
    const qty = num(l.qty, 'qty', 1); if (!Number.isInteger(qty)) throw bad('qty must be a whole number');
    return { product_id: p.id, qty, [priceKey]: num(l[priceKey], priceKey) };
  });
}
const moveStock = (pid, qty, reason, ref) => {
  db.prepare('UPDATE products SET stock=stock+? WHERE id=?').run(qty, pid);
  db.prepare('INSERT INTO stock_moves(product_id,qty,reason,ref,at) VALUES(?,?,?,?,?)').run(pid, qty, reason, ref, today());
};

function sales(method, id, action, body, user) {
  if (!can(user, 'sales', method !== 'GET')) throw new HttpError(403, 'Not allowed for your role');
  if (method === 'GET' && !id) return db.prepare(saleTotals + ' ORDER BY s.date DESC, s.id DESC').all().map(r => ({ ...r, number: pad('SO', r.id) }));
  if (method === 'GET') {
    const s = db.prepare(saleTotals + ' WHERE s.id=?').get(id); if (!s) throw new HttpError(404, 'Not found');
    s.number = pad('SO', s.id);
    s.lines = db.prepare('SELECT l.*, p.name, p.sku, p.stock FROM sale_lines l JOIN products p ON p.id=l.product_id WHERE sale_id=?').all(id);
    const inv = db.prepare('SELECT id FROM invoices WHERE sale_id=?').get(id); s.invoice_id = inv?.id ?? null;
    return s;
  }
  if (method === 'POST' && !id) {
    const cust = db.prepare('SELECT id FROM customers WHERE id=?').get(body.customer_id); if (!cust) throw bad('Choose a customer');
    const lines = cleanLines(body.lines, 'price');
    return tx(() => {
      const total = round(lines.reduce((s, l) => s + l.qty * l.price, 0));
      const sid = Number(db.prepare('INSERT INTO sales(customer_id,date,status,total) VALUES(?,?,?,?)').run(cust.id, today(), 'draft', total).lastInsertRowid);
      for (const l of lines) db.prepare('INSERT INTO sale_lines(sale_id,product_id,qty,price) VALUES(?,?,?,?)').run(sid, l.product_id, l.qty, l.price);
      return { id: sid };
    });
  }
  const s = db.prepare('SELECT * FROM sales WHERE id=?').get(id); if (!s) throw new HttpError(404, 'Not found');
  if (action === 'confirm') {
    if (s.status !== 'draft') throw new HttpError(409, 'Only draft orders can be confirmed');
    return tx(() => {
      const lines = db.prepare('SELECT l.*, p.stock, p.name FROM sale_lines l JOIN products p ON p.id=l.product_id WHERE sale_id=?').all(id);
      for (const l of lines) if (l.stock < l.qty) throw new HttpError(409, `Not enough stock for ${l.name} (have ${l.stock}, need ${l.qty})`);
      for (const l of lines) moveStock(l.product_id, -l.qty, 'sale', pad('SO', id));
      db.prepare("UPDATE sales SET status='confirmed' WHERE id=?").run(id);
      const due = new Date(); due.setDate(due.getDate() + 30);
      const inv = db.prepare('INSERT INTO invoices(sale_id,customer_id,date,due,total) VALUES(?,?,?,?,?)').run(id, s.customer_id, today(), due.toISOString().slice(0, 10), s.total);
      return { invoice_id: Number(inv.lastInsertRowid) };
    });
  }
  if (action === 'cancel') {
    if (s.status !== 'draft') throw new HttpError(409, 'Only draft orders can be cancelled');
    db.prepare("UPDATE sales SET status='cancelled' WHERE id=?").run(id); return { ok: true };
  }
  throw new HttpError(404, 'Unknown action');
}

function purchases(method, id, action, body, user) {
  if (!can(user, 'purchasing', method !== 'GET')) throw new HttpError(403, 'Not allowed for your role');
  const base = 'SELECT p.*, s.name AS supplier FROM purchases p JOIN suppliers s ON s.id=p.supplier_id';
  if (method === 'GET' && !id) return db.prepare(base + ' ORDER BY p.date DESC, p.id DESC').all().map(r => ({ ...r, number: pad('PO', r.id) }));
  if (method === 'GET') {
    const p = db.prepare(base + ' WHERE p.id=?').get(id); if (!p) throw new HttpError(404, 'Not found');
    p.number = pad('PO', p.id);
    p.lines = db.prepare('SELECT l.*, pr.name, pr.sku FROM purchase_lines l JOIN products pr ON pr.id=l.product_id WHERE purchase_id=?').all(id);
    return p;
  }
  if (method === 'POST' && !id) {
    const sup = db.prepare('SELECT id FROM suppliers WHERE id=?').get(body.supplier_id); if (!sup) throw bad('Choose a supplier');
    const lines = cleanLines(body.lines, 'cost');
    return tx(() => {
      const total = round(lines.reduce((s, l) => s + l.qty * l.cost, 0));
      const pid = Number(db.prepare('INSERT INTO purchases(supplier_id,date,status,total) VALUES(?,?,?,?)').run(sup.id, today(), 'ordered', total).lastInsertRowid);
      for (const l of lines) db.prepare('INSERT INTO purchase_lines(purchase_id,product_id,qty,cost) VALUES(?,?,?,?)').run(pid, l.product_id, l.qty, l.cost);
      return { id: pid };
    });
  }
  const p = db.prepare('SELECT * FROM purchases WHERE id=?').get(id); if (!p) throw new HttpError(404, 'Not found');
  if (p.status !== 'ordered') throw new HttpError(409, 'Order is already ' + p.status);
  if (action === 'receive') return tx(() => {
    for (const l of db.prepare('SELECT * FROM purchase_lines WHERE purchase_id=?').all(id)) {
      moveStock(l.product_id, l.qty, 'purchase', pad('PO', id));
      db.prepare('UPDATE products SET cost=? WHERE id=?').run(l.cost, l.product_id);
    }
    db.prepare("UPDATE purchases SET status='received' WHERE id=?").run(id); return { ok: true };
  });
  if (action === 'cancel') { db.prepare("UPDATE purchases SET status='cancelled' WHERE id=?").run(id); return { ok: true }; }
  throw new HttpError(404, 'Unknown action');
}

function invoices(method, id, action, body, user) {
  if (!can(user, 'invoicing', method !== 'GET')) throw new HttpError(403, 'Not allowed for your role');
  if (method === 'GET' && !id) return db.prepare(invSql + ' ORDER BY i.date DESC, i.id DESC').all().map(withStatus);
  if (method === 'GET') {
    const i = db.prepare(invSql + ' WHERE i.id=?').get(id); if (!i) throw new HttpError(404, 'Not found');
    const inv = withStatus(i);
    inv.lines = db.prepare('SELECT l.qty, l.price, p.name, p.sku FROM sale_lines l JOIN products p ON p.id=l.product_id WHERE sale_id=?').all(i.sale_id);
    inv.payments = db.prepare('SELECT * FROM payments WHERE invoice_id=? ORDER BY date').all(id);
    inv.customer_info = db.prepare('SELECT * FROM customers WHERE id=?').get(i.customer_id);
    return inv;
  }
  if (action === 'pay') {
    const i = db.prepare(invSql + ' WHERE i.id=?').get(id); if (!i) throw new HttpError(404, 'Not found');
    const bal = round(i.total - i.paid), amt = round(num(body.amount, 'amount', 0.01));
    if (amt > bal + 0.005) throw new HttpError(409, `Amount exceeds balance (${bal})`);
    db.prepare('INSERT INTO payments(invoice_id,amount,date) VALUES(?,?,?)').run(id, amt, today()); return { ok: true };
  }
  throw new HttpError(404, 'Unknown action');
}

function leaves(method, id, action, body, user) {
  if (!can(user, 'hr', method !== 'GET')) throw new HttpError(403, 'Not allowed for your role');
  if (method === 'GET') return db.prepare('SELECT l.*, e.name AS employee FROM leaves l JOIN employees e ON e.id=l.employee_id ORDER BY l.start DESC').all();
  if (method === 'POST' && !id) {
    const e = db.prepare('SELECT id FROM employees WHERE id=?').get(body.employee_id); if (!e) throw bad('Choose an employee');
    const type = ['annual', 'sick', 'unpaid'].includes(body.type) ? body.type : 'annual';
    const s = str(body.start, 'start', true), en = str(body.end, 'end', true);
    if (!/^\d{4}-\d\d-\d\d$/.test(s) || !/^\d{4}-\d\d-\d\d$/.test(en) || en < s) throw bad('Invalid dates');
    return { id: Number(db.prepare('INSERT INTO leaves(employee_id,type,start,end) VALUES(?,?,?,?)').run(e.id, type, s, en).lastInsertRowid) };
  }
  if (action === 'approve' || action === 'reject') {
    db.prepare('UPDATE leaves SET status=? WHERE id=? AND status=\'pending\'').run(action === 'approve' ? 'approved' : 'rejected', id); return { ok: true };
  }
  throw new HttpError(404, 'Unknown action');
}

function users(method, id, body, user) {
  if (!can(user, 'admin', true)) throw new HttpError(403, 'Admins only');
  if (method === 'GET') return { users: db.prepare('SELECT id,username,name,role FROM users ORDER BY id').all(), roles: ROLES };
  if (method === 'PUT') {
    if (!ROLES[body.role]) throw bad('Unknown role');
    if (id === user.id && body.role !== 'admin') throw new HttpError(409, 'You cannot remove your own admin role');
    db.prepare('UPDATE users SET role=? WHERE id=?').run(body.role, id); return { ok: true };
  }
  throw new HttpError(404, 'Unknown');
}

function adjust(id, body, user) {
  if (!can(user, 'inventory', true)) throw new HttpError(403, 'Not allowed for your role');
  const q = num(body.qty, 'qty', -1e6); if (!Number.isInteger(q) || q === 0) throw bad('qty must be a non-zero whole number');
  const p = db.prepare('SELECT * FROM products WHERE id=?').get(id); if (!p) throw new HttpError(404, 'Not found');
  if (p.stock + q < 0) throw new HttpError(409, 'Stock cannot go below zero');
  moveStock(id, q, 'adjustment', str(body.note) || 'Manual adjustment'); return { ok: true };
}

function reports() {
  const month = today().slice(0, 7);
  const one = (q, ...a) => db.prepare(q).get(...a);
  const inv = db.prepare(invSql).all().map(withStatus);
  const aging = { current: 0, d1_30: 0, d31_60: 0, d60plus: 0 };
  for (const i of inv) if (i.balance > 0.005) {
    const late = Math.floor((Date.now() - new Date(i.due)) / 864e5);
    aging[late <= 0 ? 'current' : late <= 30 ? 'd1_30' : late <= 60 ? 'd31_60' : 'd60plus'] += i.balance;
  }
  const months = [];
  for (let k = 5; k >= 0; k--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - k); months.push(d.toISOString().slice(0, 7)); }
  const byMonth = Object.fromEntries(db.prepare("SELECT substr(date,1,7) m, SUM(total) t FROM sales WHERE status='confirmed' GROUP BY m").all().map(r => [r.m, r.t]));
  const buyByMonth = Object.fromEntries(db.prepare("SELECT substr(date,1,7) m, SUM(total) t FROM purchases WHERE status='received' GROUP BY m").all().map(r => [r.m, r.t]));
  return {
    kpis: {
      revenue_month: round(one("SELECT COALESCE(SUM(total),0) t FROM sales WHERE status='confirmed' AND substr(date,1,7)=?", month).t),
      revenue_total: round(one("SELECT COALESCE(SUM(total),0) t FROM sales WHERE status='confirmed'").t),
      receivable: round(inv.reduce((s, i) => s + i.balance, 0)),
      overdue: round(inv.filter(i => i.status === 'overdue').reduce((s, i) => s + i.balance, 0)),
      stock_value: round(one('SELECT COALESCE(SUM(stock*cost),0) t FROM products').t),
      low_stock: one('SELECT COUNT(*) n FROM products WHERE stock<=reorder').n,
      open_sales: one("SELECT COUNT(*) n FROM sales WHERE status='draft'").n,
      open_purchases: one("SELECT COUNT(*) n FROM purchases WHERE status='ordered'").n,
      headcount: one("SELECT COUNT(*) n FROM employees WHERE status!='left'").n,
      payroll: round(one("SELECT COALESCE(SUM(salary),0) t FROM employees WHERE status!='left'").t),
      pending_leaves: one("SELECT COUNT(*) n FROM leaves WHERE status='pending'").n,
    },
    monthly: months.map(m => ({ month: m, sales: round(byMonth[m] || 0), purchases: round(buyByMonth[m] || 0) })),
    top_products: db.prepare("SELECT p.name, SUM(l.qty) qty, SUM(l.qty*l.price) revenue FROM sale_lines l JOIN sales s ON s.id=l.sale_id JOIN products p ON p.id=l.product_id WHERE s.status='confirmed' GROUP BY p.id ORDER BY revenue DESC LIMIT 6").all().map(r => ({ ...r, revenue: round(r.revenue) })),
    top_customers: db.prepare("SELECT c.name, SUM(s.total) revenue FROM sales s JOIN customers c ON c.id=s.customer_id WHERE s.status='confirmed' GROUP BY c.id ORDER BY revenue DESC LIMIT 5").all().map(r => ({ ...r, revenue: round(r.revenue) })),
    low_stock: db.prepare('SELECT id,sku,name,stock,reorder FROM products WHERE stock<=reorder ORDER BY stock-reorder LIMIT 10').all(),
    stock_by_category: db.prepare('SELECT category, SUM(stock*cost) value, SUM(stock) units FROM products GROUP BY category ORDER BY value DESC').all().map(r => ({ ...r, value: round(r.value) })),
    aging: Object.fromEntries(Object.entries(aging).map(([k, v]) => [k, round(v)])),
    headcount_by_dept: db.prepare("SELECT d.name, COUNT(e.id) n, COALESCE(SUM(e.salary),0) payroll FROM departments d LEFT JOIN employees e ON e.department_id=d.id AND e.status!='left' GROUP BY d.id ORDER BY n DESC").all(),
  };
}

// ---- routing ----
function route(m, pathname, body, user) {
  const parts = pathname.split('/').filter(Boolean);
  const [res, a, b] = parts;
  let id = a && /^\d+$/.test(a) ? Number(a) : null, action = id ? b : a;
  if (res === 'me') return { user, perms: ROLES[user.role] };
  if (MASTER[res]) return crud(res, MASTER[res], m, id, body, user);
  if (res === 'departments') return db.prepare('SELECT * FROM departments ORDER BY name').all();
  if (res === 'sales') return sales(m, id, action, body, user);
  if (res === 'purchases') return purchases(m, id, action, body, user);
  if (res === 'invoices') return invoices(m, id, action, body, user);
  if (res === 'leaves') return leaves(m, id, action, body, user);
  if (res === 'users') return users(m, id, body, user);
  if (res === 'reports') { if (!can(user, 'reports')) throw new HttpError(403, 'Not allowed'); return reports(); }
  if (res === 'products' || res === 'moves') { /* fallthrough guard */ }
  throw new HttpError(404, 'Unknown endpoint');
}


export async function handle(method, fullPath, body, token) {
  const pathname = fullPath.split('?')[0];
  try {
    if (pathname === '/login' && method === 'POST') {
      const u = db.prepare('SELECT * FROM users WHERE username=?').get(String(body.username || '').toLowerCase());
      if (!u || u.pass !== String(body.password || '')) throw new HttpError(401, 'Wrong username or password');
      return { token: 'demo-token-' + u.id, user: { id: u.id, username: u.username, name: u.name, role: u.role } };
    }
    const m = /^demo-token-(\d+)$/.exec(token || '');
    const user = m ? db.prepare('SELECT id,username,name,role FROM users WHERE id=?').get(Number(m[1])) : null;
    if (!user) throw new HttpError(401, 'Please sign in');
    const pm = pathname.match(/^\/products\/(\d+)\/(adjust|moves)$/);
    let out;
    if (pm && pm[2] === 'adjust' && method === 'POST') out = adjust(Number(pm[1]), body, user);
    else if (pm && pm[2] === 'moves' && method === 'GET') { if (!can(user, 'inventory')) throw new HttpError(403, 'Not allowed'); out = db.prepare('SELECT * FROM stock_moves WHERE product_id=? ORDER BY id DESC LIMIT 30').all(Number(pm[1])); }
    else out = route(method, pathname, body, user);
    if (method !== 'GET') dirty();
    return JSON.parse(JSON.stringify(out));
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if (String(e.message).includes('FOREIGN KEY')) throw new HttpError(409, 'This record is in use and cannot be deleted');
    if (String(e.message).includes('UNIQUE')) throw new HttpError(409, 'That value already exists');
    console.error(e); throw new HttpError(500, 'Server error');
  }
}

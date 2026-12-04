import {Hono} from 'hono';
import {cors} from 'hono/cors';
import {neon} from '@neondatabase/serverless';
import {ensureWorkspace, migrate} from './db';
import type {Env} from './types';

export const ROLES: Record<string, Record<string, string>> = {
  admin: {inventory: 'w', customers: 'w', suppliers: 'w', sales: 'w', purchasing: 'w', invoicing: 'w', hr: 'w', reports: 'r', admin: 'w'},
  sales: {inventory: 'r', customers: 'w', suppliers: '', sales: 'w', purchasing: '', invoicing: 'r', hr: '', reports: 'r', admin: ''},
  purchasing: {inventory: 'r', customers: '', suppliers: 'w', sales: '', purchasing: 'w', invoicing: '', hr: '', reports: 'r', admin: ''},
  warehouse: {inventory: 'w', customers: '', suppliers: 'r', sales: 'r', purchasing: 'w', invoicing: '', hr: '', reports: 'r', admin: ''},
  hr: {inventory: '', customers: '', suppliers: '', sales: '', purchasing: '', invoicing: '', hr: 'w', reports: 'r', admin: ''},
  accountant: {inventory: 'r', customers: 'r', suppliers: 'r', sales: 'r', purchasing: 'r', invoicing: 'w', hr: 'r', reports: 'r', admin: ''}
};
type User = {id: number; username: string; name: string; role: string};
const can = (u: User, mod: string, write: boolean) => { const p = ROLES[u.role]?.[mod] || ''; return write ? p === 'w' : p !== ''; };

class HttpError extends Error { constructor(public code: number, msg: string) { super(msg); } }
const bad = (m: string) => new HttpError(400, m);
const num = (v: any, name: string, min = 0) => { const n = Number(v); if (v === '' || v === null || !Number.isFinite(n) || n < min) throw bad(`${name} must be a number >= ${min}`); return n; };
const str = (v: any, name = '', req = false) => { v = String(v ?? '').trim(); if (req && !v) throw bad(`${name} is required`); return v.slice(0, 200); };
const round = (n: number) => Math.round(n * 100) / 100;
const today = () => new Date().toISOString().slice(0, 10);
const pad = (p: string, n: number) => p + '-' + String(n).padStart(4, '0');
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const enc = new TextEncoder();
async function hmac(key: string, msg: string) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

type Ctx = {Q: (t: string, ...p: any[]) => Promise<any[]>; tx: (qs: [string, any[]][]) => Promise<any>; ws: string; user: User; nextId: (table: string) => Promise<number>};

const MASTER: Record<string, {mod: string; list: string; clean: (b: any) => Record<string, any>}> = {
  products: {mod: 'inventory', list: 'SELECT id,sku,name,category,unit,price,cost,stock,reorder FROM nw_products WHERE ws=$1 ORDER BY name',
    clean: (b) => ({sku: str(b.sku, 'sku', true), name: str(b.name, 'name', true), category: str(b.category), unit: str(b.unit) || 'pcs', price: num(b.price, 'price'), cost: num(b.cost, 'cost'), reorder: num(b.reorder, 'reorder')})},
  customers: {mod: 'customers', list: 'SELECT id,name,email,phone,city,credit_limit FROM nw_customers WHERE ws=$1 ORDER BY name',
    clean: (b) => ({name: str(b.name, 'name', true), email: str(b.email), phone: str(b.phone), city: str(b.city), credit_limit: num(b.credit_limit || 0, 'credit_limit')})},
  suppliers: {mod: 'suppliers', list: 'SELECT id,name,email,phone,city,terms FROM nw_suppliers WHERE ws=$1 ORDER BY name',
    clean: (b) => ({name: str(b.name, 'name', true), email: str(b.email), phone: str(b.phone), city: str(b.city), terms: str(b.terms) || 'Net 30'})},
  employees: {mod: 'hr', list: 'SELECT e.id,e.name,e.email,e.phone,e.department_id,e.title,e.salary,e.hired,e.status, d.name AS department FROM nw_employees e LEFT JOIN nw_departments d ON d.ws=e.ws AND d.id=e.department_id WHERE e.ws=$1 ORDER BY e.name',
    clean: (b) => ({name: str(b.name, 'name', true), email: str(b.email), phone: str(b.phone), department_id: b.department_id ? num(b.department_id, 'department') : null, title: str(b.title), salary: num(b.salary || 0, 'salary'), hired: str(b.hired) || today(), status: ['active', 'on_leave', 'left'].includes(b.status) ? b.status : 'active'})}
};

async function crud(name: string, M: (typeof MASTER)[string], method: string, id: number | null, body: any, x: Ctx) {
  if (!can(x.user, M.mod, method !== 'GET')) throw new HttpError(403, 'Not allowed for your role');
  if (method === 'GET') return x.Q(M.list, x.ws);
  if (method === 'POST') {
    const c = M.clean(body), k = Object.keys(c), nid = await x.nextId('nw_' + name);
    await x.Q(`INSERT INTO nw_${name} (ws, id, ${k.join(',')}) VALUES ($1, $2, ${k.map((_, i) => '$' + (i + 3))})`, x.ws, nid, ...k.map((z) => c[z]));
    return {id: nid};
  }
  if (method === 'PUT' && id) {
    const c = M.clean(body), k = Object.keys(c);
    await x.Q(`UPDATE nw_${name} SET ${k.map((z, i) => `${z}=$${i + 3}`)} WHERE ws=$1 AND id=$2`, x.ws, id, ...k.map((z) => c[z]));
    return {ok: true};
  }
  if (method === 'DELETE' && id) { await x.Q(`DELETE FROM nw_${name} WHERE ws=$1 AND id=$2`, x.ws, id); return {ok: true}; }
  throw new HttpError(404, 'Unknown endpoint');
}

const withStatus = (r: any) => ({...r, number: pad('INV', r.id), balance: round(r.total - r.paid), status: r.paid >= r.total - 0.005 ? 'paid' : r.due < today() ? 'overdue' : 'unpaid'});
const INV = `SELECT i.id,i.sale_id,i.customer_id,i.date,i.due,i.total, c.name AS customer,
  COALESCE((SELECT SUM(amount) FROM nw_payments p WHERE p.ws=i.ws AND p.invoice_id=i.id),0) AS paid
  FROM nw_invoices i JOIN nw_customers c ON c.ws=i.ws AND c.id=i.customer_id`;

async function cleanLines(lines: any, key: 'price' | 'cost', x: Ctx) {
  if (!Array.isArray(lines) || !lines.length) throw bad('Add at least one line');
  if (lines.length > 50) throw bad('Too many lines');
  const known = new Set((await x.Q('SELECT id FROM nw_products WHERE ws=$1', x.ws)).map((r) => r.id));
  return lines.map((l: any) => {
    const pid = Number(l.product_id);
    if (!known.has(pid)) throw bad('Unknown product');
    const qty = num(l.qty, 'qty', 1); if (!Number.isInteger(qty)) throw bad('qty must be a whole number');
    return {product_id: pid, qty, [key]: num(l[key], key)} as any;
  });
}
const moveQ = (x: Ctx, mid: number, pid: number, qty: number, reason: string, ref: string): [string, any[]][] => [
  ['UPDATE nw_products SET stock=stock+$3 WHERE ws=$1 AND id=$2', [x.ws, pid, qty]],
  ['INSERT INTO nw_stock_moves (ws,id,product_id,qty,reason,ref,"at") VALUES ($1,$2,$3,$4,$5,$6,$7)', [x.ws, mid, pid, qty, reason, ref, today()]]
];

async function sales(method: string, id: number | null, action: string | undefined, body: any, x: Ctx) {
  if (!can(x.user, 'sales', method !== 'GET')) throw new HttpError(403, 'Not allowed for your role');
  const base = 'SELECT s.id,s.customer_id,s.date,s.status,s.total, c.name AS customer FROM nw_sales s JOIN nw_customers c ON c.ws=s.ws AND c.id=s.customer_id WHERE s.ws=$1';
  if (method === 'GET' && !id) return (await x.Q(base + ' ORDER BY s.date DESC, s.id DESC', x.ws)).map((r) => ({...r, number: pad('SO', r.id)}));
  if (method === 'GET') {
    const [s] = await x.Q(base + ' AND s.id=$2', x.ws, id); if (!s) throw new HttpError(404, 'Not found');
    s.number = pad('SO', s.id);
    s.lines = await x.Q('SELECT l.id,l.sale_id,l.product_id,l.qty,l.price,p.name,p.sku,p.stock FROM nw_sale_lines l JOIN nw_products p ON p.ws=l.ws AND p.id=l.product_id WHERE l.ws=$1 AND l.sale_id=$2 ORDER BY l.id', x.ws, id);
    const inv = await x.Q('SELECT id FROM nw_invoices WHERE ws=$1 AND sale_id=$2', x.ws, id); s.invoice_id = inv[0]?.id ?? null;
    return s;
  }
  if (method === 'POST' && !id) {
    const cid = Number(body.customer_id);
    const cust = await x.Q('SELECT id FROM nw_customers WHERE ws=$1 AND id=$2', x.ws, cid); if (!cust.length) throw bad('Choose a customer');
    const lines = await cleanLines(body.lines, 'price', x);
    const total = round(lines.reduce((s: number, l: any) => s + l.qty * l.price, 0));
    const sid = await x.nextId('nw_sales');
    let lid = await x.nextId('nw_sale_lines');
    await x.tx([
      ['INSERT INTO nw_sales (ws,id,customer_id,date,status,total) VALUES ($1,$2,$3,$4,$5,$6)', [x.ws, sid, cid, today(), 'draft', total]],
      ...lines.map((l: any): [string, any[]] => ['INSERT INTO nw_sale_lines (ws,id,sale_id,product_id,qty,price) VALUES ($1,$2,$3,$4,$5,$6)', [x.ws, lid++, sid, l.product_id, l.qty, l.price]])
    ]);
    return {id: sid};
  }
  const [s] = await x.Q('SELECT * FROM nw_sales WHERE ws=$1 AND id=$2', x.ws, id); if (!s) throw new HttpError(404, 'Not found');
  if (action === 'confirm') {
    if (s.status !== 'draft') throw new HttpError(409, 'Only draft orders can be confirmed');
    const lines = await x.Q('SELECT l.product_id,l.qty,p.stock,p.name FROM nw_sale_lines l JOIN nw_products p ON p.ws=l.ws AND p.id=l.product_id WHERE l.ws=$1 AND l.sale_id=$2', x.ws, id);
    const need = new Map<number, number>();
    for (const l of lines) need.set(l.product_id, (need.get(l.product_id) ?? 0) + l.qty);
    for (const l of lines) if (l.stock < (need.get(l.product_id) ?? 0)) throw new HttpError(409, `Not enough stock for ${l.name} (have ${l.stock}, need ${need.get(l.product_id)})`);
    let mid = await x.nextId('nw_stock_moves');
    const iid = await x.nextId('nw_invoices');
    const due = new Date(); due.setDate(due.getDate() + 30);
    const qs: [string, any[]][] = [];
    for (const l of lines) qs.push(...moveQ(x, mid++, l.product_id, -l.qty, 'sale', pad('SO', id!)));
    qs.push(["UPDATE nw_sales SET status='confirmed' WHERE ws=$1 AND id=$2 AND status='draft'", [x.ws, id]]);
    qs.push(['INSERT INTO nw_invoices (ws,id,sale_id,customer_id,date,due,total) VALUES ($1,$2,$3,$4,$5,$6,$7)', [x.ws, iid, id, s.customer_id, today(), due.toISOString().slice(0, 10), s.total]]);
    await x.tx(qs);
    return {invoice_id: iid};
  }
  if (action === 'cancel') {
    if (s.status !== 'draft') throw new HttpError(409, 'Only draft orders can be cancelled');
    await x.Q("UPDATE nw_sales SET status='cancelled' WHERE ws=$1 AND id=$2", x.ws, id); return {ok: true};
  }
  throw new HttpError(404, 'Unknown action');
}

async function purchases(method: string, id: number | null, action: string | undefined, body: any, x: Ctx) {
  if (!can(x.user, 'purchasing', method !== 'GET')) throw new HttpError(403, 'Not allowed for your role');
  const base = 'SELECT p.id,p.supplier_id,p.date,p.status,p.total, s.name AS supplier FROM nw_purchases p JOIN nw_suppliers s ON s.ws=p.ws AND s.id=p.supplier_id WHERE p.ws=$1';
  if (method === 'GET' && !id) return (await x.Q(base + ' ORDER BY p.date DESC, p.id DESC', x.ws)).map((r) => ({...r, number: pad('PO', r.id)}));
  if (method === 'GET') {
    const [p] = await x.Q(base + ' AND p.id=$2', x.ws, id); if (!p) throw new HttpError(404, 'Not found');
    p.number = pad('PO', p.id);
    p.lines = await x.Q('SELECT l.id,l.purchase_id,l.product_id,l.qty,l.cost,pr.name,pr.sku FROM nw_purchase_lines l JOIN nw_products pr ON pr.ws=l.ws AND pr.id=l.product_id WHERE l.ws=$1 AND l.purchase_id=$2 ORDER BY l.id', x.ws, id);
    return p;
  }
  if (method === 'POST' && !id) {
    const sid = Number(body.supplier_id);
    const sup = await x.Q('SELECT id FROM nw_suppliers WHERE ws=$1 AND id=$2', x.ws, sid); if (!sup.length) throw bad('Choose a supplier');
    const lines = await cleanLines(body.lines, 'cost', x);
    const total = round(lines.reduce((s: number, l: any) => s + l.qty * l.cost, 0));
    const pid = await x.nextId('nw_purchases');
    let lid = await x.nextId('nw_purchase_lines');
    await x.tx([
      ['INSERT INTO nw_purchases (ws,id,supplier_id,date,status,total) VALUES ($1,$2,$3,$4,$5,$6)', [x.ws, pid, sid, today(), 'ordered', total]],
      ...lines.map((l: any): [string, any[]] => ['INSERT INTO nw_purchase_lines (ws,id,purchase_id,product_id,qty,cost) VALUES ($1,$2,$3,$4,$5,$6)', [x.ws, lid++, pid, l.product_id, l.qty, l.cost]])
    ]);
    return {id: pid};
  }
  const [p] = await x.Q('SELECT * FROM nw_purchases WHERE ws=$1 AND id=$2', x.ws, id); if (!p) throw new HttpError(404, 'Not found');
  if (p.status !== 'ordered') throw new HttpError(409, 'Order is already ' + p.status);
  if (action === 'receive') {
    const lines = await x.Q('SELECT * FROM nw_purchase_lines WHERE ws=$1 AND purchase_id=$2 ORDER BY id', x.ws, id);
    let mid = await x.nextId('nw_stock_moves');
    const qs: [string, any[]][] = [];
    for (const l of lines) {
      qs.push(...moveQ(x, mid++, l.product_id, l.qty, 'purchase', pad('PO', id!)));
      qs.push(['UPDATE nw_products SET cost=$3 WHERE ws=$1 AND id=$2', [x.ws, l.product_id, l.cost]]);
    }
    qs.push(["UPDATE nw_purchases SET status='received' WHERE ws=$1 AND id=$2 AND status='ordered'", [x.ws, id]]);
    await x.tx(qs); return {ok: true};
  }
  if (action === 'cancel') { await x.Q("UPDATE nw_purchases SET status='cancelled' WHERE ws=$1 AND id=$2", x.ws, id); return {ok: true}; }
  throw new HttpError(404, 'Unknown action');
}

async function invoices(method: string, id: number | null, action: string | undefined, body: any, x: Ctx) {
  if (!can(x.user, 'invoicing', method !== 'GET')) throw new HttpError(403, 'Not allowed for your role');
  if (method === 'GET' && !id) return (await x.Q(INV + ' WHERE i.ws=$1 ORDER BY i.date DESC, i.id DESC', x.ws)).map(withStatus);
  if (method === 'GET') {
    const [i] = await x.Q(INV + ' WHERE i.ws=$1 AND i.id=$2', x.ws, id); if (!i) throw new HttpError(404, 'Not found');
    const inv: any = withStatus(i);
    inv.lines = await x.Q('SELECT l.qty,l.price,p.name,p.sku FROM nw_sale_lines l JOIN nw_products p ON p.ws=l.ws AND p.id=l.product_id WHERE l.ws=$1 AND l.sale_id=$2 ORDER BY l.id', x.ws, i.sale_id);
    inv.payments = await x.Q('SELECT * FROM nw_payments WHERE ws=$1 AND invoice_id=$2 ORDER BY date, id', x.ws, id);
    [inv.customer_info] = await x.Q('SELECT id,name,email,phone,city,credit_limit FROM nw_customers WHERE ws=$1 AND id=$2', x.ws, i.customer_id);
    return inv;
  }
  if (action === 'pay') {
    const [i] = await x.Q(INV + ' WHERE i.ws=$1 AND i.id=$2', x.ws, id); if (!i) throw new HttpError(404, 'Not found');
    const bal = round(i.total - i.paid), amt = round(num(body.amount, 'amount', 0.01));
    if (amt > bal + 0.005) throw new HttpError(409, `Amount exceeds balance (${bal})`);
    const pid = await x.nextId('nw_payments');
    await x.Q('INSERT INTO nw_payments (ws,id,invoice_id,amount,date) VALUES ($1,$2,$3,$4,$5)', x.ws, pid, id, amt, today()); return {ok: true};
  }
  throw new HttpError(404, 'Unknown action');
}

async function leaves(method: string, id: number | null, action: string | undefined, body: any, x: Ctx) {
  if (!can(x.user, 'hr', method !== 'GET')) throw new HttpError(403, 'Not allowed for your role');
  if (method === 'GET') return x.Q('SELECT l.id,l.employee_id,l.type,l.start,l."end",l.status, e.name AS employee FROM nw_leaves l JOIN nw_employees e ON e.ws=l.ws AND e.id=l.employee_id WHERE l.ws=$1 ORDER BY l.start DESC, l.id DESC', x.ws);
  if (method === 'POST' && !id) {
    const eid = Number(body.employee_id);
    const e = await x.Q('SELECT id FROM nw_employees WHERE ws=$1 AND id=$2', x.ws, eid); if (!e.length) throw bad('Choose an employee');
    const type = ['annual', 'sick', 'unpaid'].includes(body.type) ? body.type : 'annual';
    const s = str(body.start, 'start', true), en = str(body.end, 'end', true);
    if (!/^\d{4}-\d\d-\d\d$/.test(s) || !/^\d{4}-\d\d-\d\d$/.test(en) || en < s) throw bad('Invalid dates');
    const lid = await x.nextId('nw_leaves');
    await x.Q('INSERT INTO nw_leaves (ws,id,employee_id,type,start,"end") VALUES ($1,$2,$3,$4,$5,$6)', x.ws, lid, eid, type, s, en);
    return {id: lid};
  }
  if (id && (action === 'approve' || action === 'reject')) {
    await x.Q("UPDATE nw_leaves SET status=$3 WHERE ws=$1 AND id=$2 AND status='pending'", x.ws, id, action === 'approve' ? 'approved' : 'rejected'); return {ok: true};
  }
  throw new HttpError(404, 'Unknown action');
}

async function users(method: string, id: number | null, body: any, x: Ctx) {
  if (!can(x.user, 'admin', true)) throw new HttpError(403, 'Admins only');
  if (method === 'GET') return {users: await x.Q('SELECT id,username,name,role FROM nw_users WHERE ws=$1 ORDER BY id', x.ws), roles: ROLES};
  if (method === 'PUT' && id) {
    if (!ROLES[body.role]) throw bad('Unknown role');
    if (id === x.user.id && body.role !== 'admin') throw new HttpError(409, 'You cannot remove your own admin role');
    await x.Q('UPDATE nw_users SET role=$3 WHERE ws=$1 AND id=$2', x.ws, id, body.role); return {ok: true};
  }
  throw new HttpError(404, 'Unknown');
}

async function adjust(id: number, body: any, x: Ctx) {
  if (!can(x.user, 'inventory', true)) throw new HttpError(403, 'Not allowed for your role');
  const q = num(body.qty, 'qty', -1e6); if (!Number.isInteger(q) || q === 0) throw bad('qty must be a non-zero whole number');
  const [p] = await x.Q('SELECT * FROM nw_products WHERE ws=$1 AND id=$2', x.ws, id); if (!p) throw new HttpError(404, 'Not found');
  if (p.stock + q < 0) throw new HttpError(409, 'Stock cannot go below zero');
  const mid = await x.nextId('nw_stock_moves');
  await x.tx(moveQ(x, mid, id, q, 'adjustment', str(body.note) || 'Manual adjustment')); return {ok: true};
}

async function reports(x: Ctx) {
  if (!can(x.user, 'reports', false)) throw new HttpError(403, 'Not allowed');
  const ws = x.ws, month = today().slice(0, 7);
  const [inv0, sal, pur, prods, emps, depts, lv, topP, topC] = await Promise.all([
    x.Q(INV + ' WHERE i.ws=$1', ws),
    x.Q("SELECT date,total,status FROM nw_sales WHERE ws=$1", ws),
    x.Q("SELECT date,total,status FROM nw_purchases WHERE ws=$1", ws),
    x.Q('SELECT id,sku,name,category,stock,reorder,cost FROM nw_products WHERE ws=$1', ws),
    x.Q('SELECT department_id,salary,status FROM nw_employees WHERE ws=$1', ws),
    x.Q('SELECT id,name FROM nw_departments WHERE ws=$1', ws),
    x.Q("SELECT count(*)::int n FROM nw_leaves WHERE ws=$1 AND status='pending'", ws),
    x.Q("SELECT p.name, SUM(l.qty)::int qty, SUM(l.qty*l.price) revenue FROM nw_sale_lines l JOIN nw_sales s ON s.ws=l.ws AND s.id=l.sale_id JOIN nw_products p ON p.ws=l.ws AND p.id=l.product_id WHERE l.ws=$1 AND s.status='confirmed' GROUP BY p.id, p.name ORDER BY revenue DESC LIMIT 6", ws),
    x.Q("SELECT c.name, SUM(s.total) revenue FROM nw_sales s JOIN nw_customers c ON c.ws=s.ws AND c.id=s.customer_id WHERE s.ws=$1 AND s.status='confirmed' GROUP BY c.id, c.name ORDER BY revenue DESC LIMIT 5", ws)
  ]);
  const inv = inv0.map(withStatus);
  const aging = {current: 0, d1_30: 0, d31_60: 0, d60plus: 0};
  for (const i of inv) if (i.balance > 0.005) {
    const late = Math.floor((Date.now() - Date.parse(i.due)) / 864e5);
    aging[late <= 0 ? 'current' : late <= 30 ? 'd1_30' : late <= 60 ? 'd31_60' : 'd60plus'] += i.balance;
  }
  const months: string[] = [];
  for (let k = 5; k >= 0; k--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - k); months.push(d.toISOString().slice(0, 7)); }
  const sumBy = (rows: any[], status: string) => { const o: Record<string, number> = {}; for (const r of rows) if (r.status === status) o[r.date.slice(0, 7)] = (o[r.date.slice(0, 7)] ?? 0) + r.total; return o; };
  const byMonth = sumBy(sal, 'confirmed'), buyByMonth = sumBy(pur, 'received');
  const active = emps.filter((e) => e.status !== 'left');
  const low = prods.filter((p) => p.stock <= p.reorder);
  const cats = new Map<string, {category: string; value: number; units: number}>();
  for (const p of prods) { const c = cats.get(p.category) ?? {category: p.category, value: 0, units: 0}; c.value += p.stock * p.cost; c.units += p.stock; cats.set(p.category, c); }
  return {
    kpis: {
      revenue_month: round(sal.filter((s) => s.status === 'confirmed' && s.date.slice(0, 7) === month).reduce((a, s) => a + s.total, 0)),
      revenue_total: round(sal.filter((s) => s.status === 'confirmed').reduce((a, s) => a + s.total, 0)),
      receivable: round(inv.reduce((s, i) => s + i.balance, 0)),
      overdue: round(inv.filter((i) => i.status === 'overdue').reduce((s, i) => s + i.balance, 0)),
      stock_value: round(prods.reduce((s, p) => s + p.stock * p.cost, 0)),
      low_stock: low.length,
      open_sales: sal.filter((s) => s.status === 'draft').length,
      open_purchases: pur.filter((s) => s.status === 'ordered').length,
      headcount: active.length,
      payroll: round(active.reduce((s, e) => s + e.salary, 0)),
      pending_leaves: lv[0].n
    },
    monthly: months.map((m) => ({month: m, sales: round(byMonth[m] || 0), purchases: round(buyByMonth[m] || 0)})),
    top_products: topP.map((r) => ({...r, revenue: round(r.revenue)})),
    top_customers: topC.map((r) => ({...r, revenue: round(r.revenue)})),
    low_stock: low.sort((a, b) => a.stock - a.reorder - (b.stock - b.reorder)).slice(0, 10).map(({id, sku, name, stock, reorder}) => ({id, sku, name, stock, reorder})),
    stock_by_category: [...cats.values()].sort((a, b) => b.value - a.value).map((c) => ({...c, value: round(c.value)})),
    aging: Object.fromEntries(Object.entries(aging).map(([k, v]) => [k, round(v)])),
    headcount_by_dept: depts.map((d) => { const es = active.filter((e) => e.department_id === d.id); return {name: d.name, n: es.length, payroll: es.reduce((s, e) => s + e.salary, 0)}; }).sort((a, b) => b.n - a.n)
  };
}

export function createApp() {
  const app = new Hono<{Bindings: Env}>();

  app.use('*', async (c, next) => {
    const allowed = (c.env.ALLOWED_ORIGINS ?? '*').split(',').map((s) => s.trim());
    return cors({
      origin: (o) => (allowed.includes('*') || allowed.includes(o) ? o : ''),
      allowHeaders: ['Content-Type', 'X-Workspace', 'Authorization'],
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      maxAge: 86400
    })(c, next);
  });

  app.get('/api/health', async (c) => {
    const sql = neon(c.env.DATABASE_URL) as any;
    const r = await sql`SELECT 1 AS ok`;
    return c.json({ok: r[0].ok === 1, service: 'northwind-erp-api'});
  });

  app.post('/api/migrate', async (c) => {
    if (!c.env.ADMIN_KEY || c.req.header('X-Admin') !== c.env.ADMIN_KEY) return c.json({error: 'forbidden'}, 403);
    await migrate(neon(c.env.DATABASE_URL));
    return c.json({ok: true});
  });

  app.all('/api/*', async (c) => {
    const send = (code: number, obj: any) => c.json(obj, code as any);
    try {
      const ws = c.req.header('X-Workspace') ?? '';
      if (!uuidRe.test(ws)) throw bad('missing-workspace');
      const sql = neon(c.env.DATABASE_URL) as any;
      await ensureWorkspace(sql, ws);
      const Q = (t: string, ...p: any[]) => sql.query(t, p) as Promise<any[]>;
      const tx = (qs: [string, any[]][]) => sql.transaction(qs.map(([t, p]) => sql.query(t, p)));
      const nextId = async (table: string) => (await Q(`SELECT COALESCE(MAX(id),0)+1 AS n FROM ${table} WHERE ws=$1`, ws))[0].n as number;
      const secret = c.env.SESSION_SECRET ?? c.env.ADMIN_KEY ?? 'dev';
      const method = c.req.method;
      let body: any = {};
      if (method !== 'GET' && method !== 'DELETE') body = await c.req.json().catch(() => ({}));
      const path = c.req.path;

      if (path === '/api/login' && method === 'POST') {
        const u = (await Q('SELECT id,username,name,role FROM nw_users WHERE ws=$1 AND username=$2', ws, String(body.username || '').toLowerCase()))[0];
        if (!u || !same(String(body.password || ''), c.env.DEMO_PASSWORD ?? 'demo123')) throw new HttpError(401, 'Wrong username or password');
        const b = btoa(JSON.stringify({id: u.id, ws, exp: Date.now() + 12 * 3600e3}));
        return send(200, {token: b + '.' + (await hmac(secret, b)), user: u});
      }
      const [b, sig] = (c.req.header('Authorization') ?? '').replace('Bearer ', '').split('.');
      if (!b || !sig || !same(await hmac(secret, b), sig)) throw new HttpError(401, 'Please sign in');
      let d: any; try { d = JSON.parse(atob(b)); } catch { throw new HttpError(401, 'Please sign in'); }
      if (d.exp < Date.now() || d.ws !== ws) throw new HttpError(401, 'Please sign in');
      const user = (await Q('SELECT id,username,name,role FROM nw_users WHERE ws=$1 AND id=$2', ws, d.id))[0] as User;
      if (!user) throw new HttpError(401, 'Please sign in');
      const x: Ctx = {Q, tx, ws, user, nextId};

      const parts = path.split('/').filter(Boolean).slice(1);
      const [res, a, bb] = parts;
      const id = a && /^\d+$/.test(a) ? Number(a) : null;
      const action = id ? bb : a;
      if (res === 'products' && id && (action === 'adjust' || action === 'moves')) {
        if (action === 'adjust' && method === 'POST') return send(200, await adjust(id, body, x));
        if (action === 'moves' && method === 'GET') {
          if (!can(user, 'inventory', false)) throw new HttpError(403, 'Not allowed');
          return send(200, await Q('SELECT id,product_id,qty,reason,ref,"at" FROM nw_stock_moves WHERE ws=$1 AND product_id=$2 ORDER BY id DESC LIMIT 30', ws, id));
        }
      }
      if (res === 'me') return send(200, {user, perms: ROLES[user.role]});
      if (MASTER[res]) return send(200, await crud(res, MASTER[res], method, id, body, x));
      if (res === 'departments') return send(200, await Q('SELECT id,name FROM nw_departments WHERE ws=$1 ORDER BY name', ws));
      if (res === 'sales') return send(200, await sales(method, id, action, body, x));
      if (res === 'purchases') return send(200, await purchases(method, id, action, body, x));
      if (res === 'invoices') return send(200, await invoices(method, id, action, body, x));
      if (res === 'leaves') return send(200, await leaves(method, id, action, body, x));
      if (res === 'users') return send(200, await users(method, id, body, x));
      if (res === 'reports') return send(200, await reports(x));
      throw new HttpError(404, 'Unknown endpoint');
    } catch (e: any) {
      if (e instanceof HttpError) return send(e.code, {error: e.message});
      const m = String(e?.message ?? '');
      if (/foreign key/i.test(m)) return send(409, {error: 'This record is in use and cannot be deleted'});
      if (/duplicate key|unique/i.test(m)) return send(409, {error: 'That value already exists'});
      console.error(e);
      return send(500, {error: 'Server error'});
    }
  });
  return app;
}

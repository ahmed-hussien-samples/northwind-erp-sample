import seedData from './seed.json';

export type Sql = any;

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS nw_workspaces (id uuid PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now(), last_seen timestamptz NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS nw_users (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, username text NOT NULL, name text NOT NULL, role text NOT NULL, PRIMARY KEY (ws, id), UNIQUE (ws, username))`,
  `CREATE TABLE IF NOT EXISTS nw_products (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, sku text NOT NULL, name text NOT NULL, category text NOT NULL DEFAULT '', unit text NOT NULL DEFAULT 'pcs', price float8 NOT NULL DEFAULT 0, cost float8 NOT NULL DEFAULT 0, stock int NOT NULL DEFAULT 0, reorder int NOT NULL DEFAULT 0, PRIMARY KEY (ws, id), UNIQUE (ws, sku))`,
  `CREATE TABLE IF NOT EXISTS nw_stock_moves (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, product_id int NOT NULL, qty int NOT NULL, reason text NOT NULL, ref text NOT NULL DEFAULT '', "at" text NOT NULL, PRIMARY KEY (ws, id), FOREIGN KEY (ws, product_id) REFERENCES nw_products(ws, id))`,
  `CREATE TABLE IF NOT EXISTS nw_customers (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, name text NOT NULL, email text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', city text NOT NULL DEFAULT '', credit_limit float8 NOT NULL DEFAULT 0, PRIMARY KEY (ws, id))`,
  `CREATE TABLE IF NOT EXISTS nw_suppliers (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, name text NOT NULL, email text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', city text NOT NULL DEFAULT '', terms text NOT NULL DEFAULT 'Net 30', PRIMARY KEY (ws, id))`,
  `CREATE TABLE IF NOT EXISTS nw_sales (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, customer_id int NOT NULL, date text NOT NULL, status text NOT NULL DEFAULT 'draft', total float8 NOT NULL DEFAULT 0, PRIMARY KEY (ws, id), FOREIGN KEY (ws, customer_id) REFERENCES nw_customers(ws, id))`,
  `CREATE TABLE IF NOT EXISTS nw_sale_lines (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, sale_id int NOT NULL, product_id int NOT NULL, qty int NOT NULL, price float8 NOT NULL, PRIMARY KEY (ws, id), FOREIGN KEY (ws, sale_id) REFERENCES nw_sales(ws, id), FOREIGN KEY (ws, product_id) REFERENCES nw_products(ws, id))`,
  `CREATE TABLE IF NOT EXISTS nw_purchases (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, supplier_id int NOT NULL, date text NOT NULL, status text NOT NULL DEFAULT 'ordered', total float8 NOT NULL DEFAULT 0, PRIMARY KEY (ws, id), FOREIGN KEY (ws, supplier_id) REFERENCES nw_suppliers(ws, id))`,
  `CREATE TABLE IF NOT EXISTS nw_purchase_lines (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, purchase_id int NOT NULL, product_id int NOT NULL, qty int NOT NULL, cost float8 NOT NULL, PRIMARY KEY (ws, id), FOREIGN KEY (ws, purchase_id) REFERENCES nw_purchases(ws, id), FOREIGN KEY (ws, product_id) REFERENCES nw_products(ws, id))`,
  `CREATE TABLE IF NOT EXISTS nw_invoices (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, sale_id int NOT NULL, customer_id int NOT NULL, date text NOT NULL, due text NOT NULL, total float8 NOT NULL, PRIMARY KEY (ws, id), UNIQUE (ws, sale_id), FOREIGN KEY (ws, sale_id) REFERENCES nw_sales(ws, id), FOREIGN KEY (ws, customer_id) REFERENCES nw_customers(ws, id))`,
  `CREATE TABLE IF NOT EXISTS nw_payments (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, invoice_id int NOT NULL, amount float8 NOT NULL, date text NOT NULL, PRIMARY KEY (ws, id), FOREIGN KEY (ws, invoice_id) REFERENCES nw_invoices(ws, id))`,
  `CREATE TABLE IF NOT EXISTS nw_departments (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, name text NOT NULL, PRIMARY KEY (ws, id), UNIQUE (ws, name))`,
  `CREATE TABLE IF NOT EXISTS nw_employees (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, name text NOT NULL, email text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', department_id int, title text NOT NULL DEFAULT '', salary float8 NOT NULL DEFAULT 0, hired text, status text NOT NULL DEFAULT 'active', PRIMARY KEY (ws, id), FOREIGN KEY (ws, department_id) REFERENCES nw_departments(ws, id))`,
  `CREATE TABLE IF NOT EXISTS nw_leaves (ws uuid NOT NULL REFERENCES nw_workspaces(id) ON DELETE CASCADE, id int NOT NULL, employee_id int NOT NULL, type text NOT NULL, start text NOT NULL, "end" text NOT NULL, status text NOT NULL DEFAULT 'pending', PRIMARY KEY (ws, id), FOREIGN KEY (ws, employee_id) REFERENCES nw_employees(ws, id) ON DELETE CASCADE)`
];

export async function migrate(sql: Sql) {
  for (const q of SCHEMA) await sql.query(q);
}

const T = 'text', I = 'int', F = 'float8';
const SPEC: Record<string, [string, string][]> = {
  users: [['id', I], ['username', T], ['name', T], ['role', T]],
  departments: [['id', I], ['name', T]],
  products: [['id', I], ['sku', T], ['name', T], ['category', T], ['unit', T], ['price', F], ['cost', F], ['stock', I], ['reorder', I]],
  customers: [['id', I], ['name', T], ['email', T], ['phone', T], ['city', T], ['credit_limit', F]],
  suppliers: [['id', I], ['name', T], ['email', T], ['phone', T], ['city', T], ['terms', T]],
  sales: [['id', I], ['customer_id', I], ['date', T], ['status', T], ['total', F]],
  sale_lines: [['id', I], ['sale_id', I], ['product_id', I], ['qty', I], ['price', F]],
  purchases: [['id', I], ['supplier_id', I], ['date', T], ['status', T], ['total', F]],
  purchase_lines: [['id', I], ['purchase_id', I], ['product_id', I], ['qty', I], ['cost', F]],
  invoices: [['id', I], ['sale_id', I], ['customer_id', I], ['date', T], ['due', T], ['total', F]],
  payments: [['id', I], ['invoice_id', I], ['amount', F], ['date', T]],
  stock_moves: [['id', I], ['product_id', I], ['qty', I], ['reason', T], ['ref', T], ['at', T]],
  employees: [['id', I], ['name', T], ['email', T], ['phone', T], ['department_id', I], ['title', T], ['salary', F], ['hired', T], ['status', T]],
  leaves: [['id', I], ['employee_id', I], ['type', T], ['start', T], ['end', T], ['status', T]]
};
const ORDER = ['users', 'departments', 'products', 'customers', 'suppliers', 'sales', 'sale_lines', 'purchases', 'purchase_lines', 'invoices', 'payments', 'stock_moves', 'employees', 'leaves'];

function dates(rows: any[]) {
  const base = Date.parse(new Date().toISOString().slice(0, 10));
  return rows.map((r) => {
    const o: any = {};
    for (const [k, v] of Object.entries(r)) o[k] = v && typeof v === 'object' ? new Date(base + (v as any).d * 864e5).toISOString().slice(0, 10) : v;
    return o;
  });
}

export function seedQueries(s: Sql, ws: string) {
  const q: any[] = [s.query('INSERT INTO nw_workspaces (id) VALUES ($1) ON CONFLICT (id) DO NOTHING', [ws])];
  for (const t of ORDER) {
    const spec = SPEC[t];
    const cols = spec.map(([c]) => `"${c}"`).join(',');
    const def = spec.map(([c, ty]) => `"${c}" ${ty}`).join(',');
    q.push(s.query(`INSERT INTO nw_${t} (ws, ${cols}) SELECT $1::uuid, ${cols} FROM jsonb_to_recordset($2::jsonb) AS x(${def})`, [ws, JSON.stringify(dates((seedData as any)[t]))]));
  }
  return q;
}

export async function ensureWorkspace(s: Sql, ws: string) {
  const rows = await s.query('UPDATE nw_workspaces SET last_seen = now() WHERE id = $1 RETURNING id', [ws]);
  if (rows.length === 0) {
    try { await s.transaction(seedQueries(s, ws)); }
    catch (e) {
      const again = await s.query('SELECT id FROM nw_workspaces WHERE id = $1', [ws]);
      if (!again.length) throw e;
    }
  }
}

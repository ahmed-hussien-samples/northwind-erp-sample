# northwind-erp-sample

SAMPLE / DEMO ERP: inventory, sales orders, purchasing, invoicing and payments, HR (employees, leave), reports, and role-based access (6 roles). EN/AR with RTL, light/dark. Northwind is a made-up company and every record is generated fictional data.

This is a static, browser-only build. There is no server. The original Node + SQLite backend was ported to run in the browser on sql.js (SQLite compiled to WebAssembly), with the same schema, business rules and role checks (src/lib/backend.ts).

## Run

    npm install
    npm run dev       # http://localhost:5173/northwind-erp-sample/
    npm run build     # static output in dist/
    npm test          # unit tests (translation parity, formatters)

Vite base: `/northwind-erp-sample/`. Routing is hash-based (`#/sales`), no 404 fallback needed. Deploy by publishing `dist/` (GitHub Pages workflow in `.github/workflows/deploy.yml`).

## Demo mode: what works and what does not

Works (all in your browser): every module and rule from the original. Confirming a sales order checks stock, deducts it and creates the invoice. Receiving a purchase order adds stock and updates cost. Overpayment and negative stock are blocked. Leave approval. Each role only sees and edits its own modules (checked in the data layer, not just hidden in the UI).

Not functional in demo mode: a shared or persistent server database (data is saved only in this browser's localStorage, so each visitor has their own copy; clear site data to reset to the seed data), real authentication (logins are fake demo accounts, passwords are not protected), email, printing to real systems, any real company data.

Demo logins (password `demo123`): admin, sales, purchasing, warehouse, hr, accountant.

## Pages (hash routes)

/dashboard, /products (Inventory), /sales, /purchases, /invoices, /customers, /suppliers, /employees, /leaves, /reports, /users. Which ones appear depends on the role.

## Layout

    src/lib/backend.ts   browser backend (sql.js), schema, seed data, rules, role checks
    src/lib/api.ts       API client, calls the backend directly
    src/pages, src/components   React + TypeScript + Tailwind v4 UI
    logo/                logo files (SVG, PNG, light/dark, wordmark, favicon)

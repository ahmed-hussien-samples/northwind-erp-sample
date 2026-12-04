# Northwind ERP (sample project)

A sample ERP built by Ahmed Hussien (Cairo): inventory, sales orders, purchasing, invoicing and payments, HR (employees, leave), reports and role-based access (6 roles). Northwind is a made-up company and all data is fictional demo data.

- `web/`: React + Vite + TypeScript + Tailwind + shadcn-style components, EN/AR with RTL, light/dark. Deployed on GitHub Pages.
- `api/`: Hono on Cloudflare Workers with Neon Postgres. Business rules (stock checks, invoice creation, payment limits, role permissions) are enforced on the server.

Each browser gets its own private demo workspace (seeded on first visit). Demo logins are shown on the sign-in page (password demo123, sample only).

Live: https://ahmed-hussien-samples.github.io/northwind-erp-sample/

Run: `cd web && npm i && npm run dev`. API secrets: DATABASE_URL, ADMIN_KEY, SESSION_SECRET.

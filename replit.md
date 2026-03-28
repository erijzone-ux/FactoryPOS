# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Mobile**: Expo / React Native (Expo Router)

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   ├── api-server/         # Express API server
│   ├── factory-pos/        # Expo mobile app (Factory POS)
│   └── mockup-sandbox/     # UI prototyping canvas
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts (single workspace package)
├── pnpm-workspace.yaml     # pnpm workspace
├── tsconfig.base.json      # Shared TS options
├── tsconfig.json           # Root TS project references
└── package.json            # Root package with hoisted devDeps
```

## Factory POS App

### Features
- **Login System**: Email + password auth with role-based routing
  - Admin → Admin dashboard with tabs (Dashboard, Products, Production, Reports)
  - Staff → POS screen with cart, product selection, sale processing, receipt/slip generation
- **Staff POS**: Searchable product list, cart management, quantity entry, sale creation, printable slip
- **Admin Dashboard**: Stats overview, low stock alerts, quick navigation
- **Products**: Full CRUD for products (admin only), with stock tracking
- **Production**: Log daily production entries, auto-increments product stock
- **Reports**: Filterable sales & production reports, CSV export

### Demo Credentials
- Admin: `admin@factory.com` / `admin123`
- Staff: `staff@factory.com` / `staff123`

### Routes
- `/login` — Login screen
- `/(admin)/dashboard` — Admin home stats
- `/(admin)/products` — Product CRUD
- `/(admin)/production` — Production logging
- `/(admin)/reports` — Filtered reports
- `/(staff)/pos` — Staff POS screen
- `/(staff)/slip` — Sale receipt modal

## API Endpoints

- `POST /api/auth/login` — Login
- `GET /api/products` — List products
- `POST /api/products` — Create product (admin)
- `PUT /api/products/:id` — Update product (admin)
- `DELETE /api/products/:id` — Delete product (admin)
- `GET /api/sales` — List sales (with date filter)
- `POST /api/sales` — Create sale (auto-decrements stock)
- `GET /api/production` — List production entries
- `POST /api/production` — Create production entry (auto-increments stock)
- `GET /api/reports/summary` — Dashboard summary stats (admin)

## Auth
Simple token-based auth (base64 JSON payload). Password hashed with SHA-256 + app salt.
Not JWT — simple enough for factory internal use.

## Database Tables
- `users` — email, password (hashed), name, role (admin|staff)
- `products` — name, price, unit, stock, low_stock_threshold, category
- `sales` — sale_number, total_amount, staff info, created_at
- `sale_items` — sale_id, product info, quantity, unit_price, subtotal
- `production` — product_id, quantity, notes, date

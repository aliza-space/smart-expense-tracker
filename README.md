# Smart Expense Tracker

ClearSpend is a full-stack personal finance application for recording transactions, organizing spending, and reviewing budgets and cash flow. It uses Indian Rupees (INR) as the default currency and supports other ISO 4217 currency codes when configured.

## Project overview

The application is organized as an npm workspaces monorepo:

| Path | Purpose |
| --- | --- |
| `apps/web` | Responsive React and TypeScript single-page application |
| `apps/api` | Express and TypeScript REST API, Prisma schema, and database migrations |
| `packages/ui` | Shared UI package |
| `docs` | Architecture overview and API specification |
| `images` | Screenshots and project images |

## Features

- Account registration and login with password hashing and signed access tokens
- Dashboard with monthly income, expenses, balance, recent transactions, cash flow, category totals, and budget progress
- Transaction creation, editing, deletion, search, type filtering, and pagination
- Multiple accounts, categories, and category-based budgets
- Recurring income and expense schedules
- CSV transaction import with row validation and duplicate detection
- Reports for summaries, monthly cash flow, and spending by category
- Currency-aware amounts with per-user base currency and transaction conversion rates
- Per-user data isolation, validated API inputs, and responsive web interface

Recurring schedules are stored and managed in Phase 1. They do not automatically create transactions. Exchange rates can be stored in the database, but the application does not fetch rates from an external provider.

## Technology

- Frontend: React 18, TypeScript, Vite, React Router, React Hook Form, Zod, Recharts
- Backend: Node.js, Express 5, TypeScript, Prisma
- Database: PostgreSQL 16
- Tests: Vitest
- Local infrastructure: Docker Compose

## Requirements

- Node.js 22 or later
- npm 10 or later
- Docker Desktop with Docker Compose, or a separately managed PostgreSQL 16 database

## Run locally

1. Copy the example environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Edit `.env`. Set a unique `JWT_SECRET` of at least 32 characters, choose a strong `POSTGRES_PASSWORD`, and use the same password in `DATABASE_URL`. Keep `.env` private and do not commit it.

3. Install dependencies:

   ```powershell
   npm install
   ```

4. Start PostgreSQL:

   ```powershell
   docker compose up -d db
   ```

5. Generate Prisma Client and apply the committed database migrations:

   ```powershell
   npm run db:generate
   npm run db:deploy
   ```

6. Start the API and frontend:

   ```powershell
   npm run dev
   ```

7. Open `http://localhost:5173`, then register an account. The API health endpoint is `http://localhost:4000/health`.

The development frontend uses `VITE_API_URL` from `.env`. When using a separately hosted PostgreSQL service, set `DATABASE_URL` to that database connection string and do not start the Compose database.

## Run with Docker Compose

Configure `.env` with a strong `JWT_SECRET` and `POSTGRES_PASSWORD`, then start the complete application:

```powershell
docker compose up --build
```

Compose starts PostgreSQL, applies committed Prisma migrations before starting the API, and serves the frontend. Open `http://localhost:5173`. To stop the services, run:

```powershell
docker compose down
```

To also delete the local PostgreSQL data volume, run `docker compose down -v`. This permanently removes the local database data.

## Common commands

Run these commands from the repository root:

| Command | Description |
| --- | --- |
| `npm run dev` | Start the API and web development servers |
| `npm run dev:api` | Start only the API development server |
| `npm run dev:web` | Start only the frontend development server |
| `npm run build` | Build the API and frontend for production |
| `npm run typecheck` | Type-check the API and frontend |
| `npm test` | Run API unit tests |
| `npm run db:generate` | Generate Prisma Client |
| `npm run db:deploy` | Apply committed migrations |
| `npm run db:migrate` | Create or apply a development migration |
| `npm run db:studio` | Open Prisma Studio |

## Environment variables

Copy `.env.example` to `.env` and update values for your machine. `.env` is ignored by Git.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string used by Prisma and the API |
| `POSTGRES_PASSWORD` | Password for the PostgreSQL Compose service |
| `POSTGRES_PORT` | Host port mapped to PostgreSQL, default `55432` |
| `JWT_SECRET` | Private signing key for access tokens, minimum 32 characters |
| `JWT_EXPIRES_IN` | Access token lifetime, default `1d` |
| `API_PORT` | API listening port, default `4000` |
| `WEB_ORIGIN` | Allowed frontend origin for API CORS |
| `VITE_API_URL` | API base URL used by the browser application |

Never use example values or development credentials in a public deployment. Configure production secrets in the hosting provider's secret manager.

## API summary

The API base URL for local development is `http://localhost:4000`. Authenticated requests use a Bearer access token.

| Area | Routes |
| --- | --- |
| Authentication | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Transactions | `GET`, `POST /transactions`, `GET`, `PATCH`, `DELETE /transactions/:id` |
| Accounts | `GET`, `POST /accounts`, `PATCH`, `DELETE /accounts/:id` |
| Categories | `GET`, `POST /categories`, `PATCH`, `DELETE /categories/:id` |
| Budgets | `GET`, `POST /budgets`, `PATCH`, `DELETE /budgets/:id` |
| Recurring schedules | `GET`, `POST /recurring`, `PATCH`, `DELETE /recurring/:id` |
| Reports | `GET /reports/summary`, `GET /reports/cashflow`, `GET /reports/categories` |
| CSV import | `POST /import/csv` |

See [the API specification](./docs/api-specification.md) for request details and [the architecture overview](./docs/architecture.md) for implementation notes.

## CSV import format

CSV files must include the following header columns:

```csv
date,description,amount,currency
2026-01-15,Groceries,-1250.50,INR
2026-01-31,Salary,55000.00,INR
```

Negative amounts are recorded as expenses and positive amounts as income. Files are limited to 2 MB and 5,000 records. Rows with invalid values or unavailable exchange rates are reported; duplicate records are skipped.

## Screenshots

The [`images/` folder](./images/) contains UI screenshots from the local application.

![ClearSpend dashboard](./images/Interface%202.png)

Additional screenshots: [Sign in](./images/Interface%201.png), [Transactions](./images/Interface%203.png), [New transaction form](./images/Interface%204.png), [Recurring schedules](./images/Interface%205.png), [Accounts](./images/Interface%206.png), and [Categories](./images/Interface%207.png).

Add future screenshots to `images/` and link to them here using repository-relative paths.

## Security and privacy

- User passwords are hashed before storage.
- API routes for user data require a signed access token and scope records to the authenticated user.
- Input is validated by Zod. The API also configures security headers, CORS, and request rate limiting.
- Browser access tokens are held in memory and are cleared on logout. Users need to sign in again after a page reload.
- Store real credentials only in the ignored `.env` file or a deployment secret manager. Do not commit credentials, private keys, or production database URLs.

## License

No license has been specified yet. Add a license before allowing others to reuse, modify, or distribute this project.

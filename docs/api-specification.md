# API specification

Base URL: `http://localhost:4000`. All responses use JSON. Success responses are `{ "data": ... }`; errors are `{ "error": { "code": "...", "message": "...", "details"?: ... } }`. Authenticated endpoints require `Authorization: Bearer <accessToken>`.

## Authentication

- `POST /auth/register` - `{ name, email, password, baseCurrency? }`; returns user and access token.
- `POST /auth/login` - `{ email, password }`; returns user and access token.
- `GET /auth/me` - current authenticated user.

## Transactions

- `GET /transactions` - paginated list; optional `page`, `limit`, `type`, `categoryId`, `from`, `to`, `search`.
- `POST /transactions` - create transaction.
- `GET /transactions/:id`, `PATCH /transactions/:id`, `DELETE /transactions/:id`.

## Categories, budgets, recurring

- Categories: `GET/POST /categories`, `PATCH/DELETE /categories/:id`.
- Accounts: `GET/POST /accounts`, `PATCH/DELETE /accounts/:id`.
- Budgets: `GET/POST /budgets`, `PATCH/DELETE /budgets/:id`.
- Recurring rules: `GET/POST /recurring`, `PATCH/DELETE /recurring/:id`.

## Reports and import

- `GET /reports/summary` - totals and recent activity for the selected period.
- `GET /reports/cashflow` - monthly income and expense series.
- `GET /reports/categories` - categorized expense totals.
- `POST /import/csv` - multipart field `file`, CSV header columns `date,description,amount,currency`.

Paginated endpoints return `{ data, meta: { page, limit, total, pages } }`. Import returns created/skipped counts and row-specific errors. All resource operations are user-scoped.

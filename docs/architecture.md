# Architecture

The repository is an npm-workspaces monorepo. `apps/web` contains the responsive React single-page application, `apps/api` contains the Express API and Prisma data layer, and `packages/ui` contains small shared API types.

## Request flow

The browser calls the API using Axios and a Bearer access token kept in React memory. Express applies security headers, CORS, rate limiting, authentication middleware, Zod request validation, and centralized JSON error handling. Authenticated Prisma queries always scope user-owned records by the verified JWT subject. Password hashes are selected explicitly for authentication and excluded from response serialization.

## Data

PostgreSQL is the source of truth. Prisma models users, accounts, categories, transactions, budgets, recurring rules, exchange rates, and notifications. Money uses fixed-precision Decimal columns. Transactions retain original and base currencies, conversion rate, and base amount. Migrations live in `apps/api/prisma/migrations`.

## Local and container operation

Local development runs PostgreSQL in Compose and the API/web processes on the host. Full Compose builds the API and static web app containers; the API waits for PostgreSQL health and applies migrations using `prisma migrate deploy` before serving requests. Configure secrets in an ignored `.env` file.

## Current scope

Recurring rules are managed as schedules but are not yet executed by a scheduler. Exchange-rate records are modeled; external rate fetching and conversion quote management are out of scope for Phase 1. CSV imports accept standard comma-separated bank exports and report row-level invalid data.

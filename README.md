# Bill Splitter

A collaborative, multi-user household expense management application (Splitwise-style) built with **Hono** on **Cloudflare Workers**, **Cloudflare D1 (SQLite)**, and **React + Vite + TanStack Router**.

## Stack

- **API:** Hono on Cloudflare Workers (`TypeScript`)
- **Database:** Cloudflare D1 (SQLite), migrations in `api/migrations/`
- **Web:** React, Vite, TanStack Router (`TypeScript`)
- **Tests:** Vitest running in the Cloudflare Workers runtime
- **Quality:** Biome (`pnpm check`) and `tsc` (`pnpm typecheck`)

## Architecture

- **`api/` (Hono + Cloudflare Workers + D1):**
  - `src/index.ts`: Hono entry point with `optionalAuth`, centralized `onError` and `notFound` JSON handlers (`{ "error": "..." }`), and `/api/health`.
  - `src/auth/`: `crypto.ts` (Web Crypto PBKDF2 password hashing + SHA-256 session tokens) and `middleware.ts` (`HttpOnly`, `SameSite=Lax` cookie sessions).
  - `src/routes/`: Route handlers for `auth.ts`, `homes.ts`, `invitations.ts`, `bills.ts`, `payments.ts`, `balances.ts`, and `activity.ts`.
  - `src/repositories/`: Parameterized D1 SQL queries and transactional `db.batch()` operations.
  - `src/domain/`: Pure integer-paise `split.ts` (equal + custom splits) and `settlements.ts` (combined net balances + simplified settlement suggestions).
- **`web/` (React + Vite + TanStack Router):**
  - `src/api/client.ts`: Typed `fetch` client (`credentials: 'include'`, 15s `AbortController` timeout, safe JSON error parsing).
  - `src/context/`: `AuthContext.tsx` (session persistence via `/api/auth/me`) and `ThemeContext.tsx` (light/dark mode persisted in `localStorage`).
  - `src/routes/`: `__root.tsx`, `index.tsx` (protected dashboard & home workspace), `login.tsx`, `register.tsx`.
  - `src/components/`: `HomeSelector`, `InvitationsPanel`, `MembersPanel`, `CreateBillForm`, `BillsPanel`, `BalancesPanel`, `ActivityLogPanel`, `ThemeToggle`.

## Database Migrations (`api/migrations/`)

- `0001_init.sql`: Core `homes`, `members`, `bills`, `bill_shares` tables with named `FOREIGN KEY`, `UNIQUE`, and `CHECK` constraints.
- `0002_auth.sql`: `users`, `sessions`, `login_rate_limits`, and `homes.created_by_user_id`.
- `0003_invitations.sql`: `members.user_id`, `members.role`, `home_invitations`, and `notifications`.
- `0004_expense_metadata.sql`: Expense `description`, `category`, `expense_date`, `split_method`, `paid_by_member_id`, `created_by_user_id`, `updated_at`, and `bill_shares.verified_by_user_id`.
- `0005_activity_logs.sql`: Append-only `activity_logs` audit trail.

## API Endpoints

- **Auth & Dashboard:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `GET /api/dashboard`
- **Homes & Invitations:** `GET /api/homes`, `POST /api/homes`, `GET /api/homes/:homeId`, `POST /api/homes/:homeId/members`, `GET /api/homes/:homeId/invitations`, `POST /api/homes/:homeId/invitations`, `POST /api/homes/:homeId/invitations/:invitationId/cancel`, `GET /api/invitations`, `POST /api/invitations/:invitationId/respond`, `GET /api/notifications`, `POST /api/notifications/:notificationId/read`
- **Expenses, Payments & Balances:** `GET /api/homes/:homeId/bills`, `POST /api/homes/:homeId/bills`, `PATCH /api/homes/:homeId/bills/:billId`, `POST /api/bills/:billId/shares/:shareId/pay` (`Idempotency-Key` required), `GET /api/homes/:homeId/balances`, `GET /api/homes/:homeId/settlements`, `GET /api/homes/:homeId/activity`

## Decisions

1. **Integer Paise and Deterministic Remainder Allocation:**
   All monetary values are stored and calculated as whole integer paise (`INTEGER` in D1, `Number.isSafeInteger` in TypeScript) and formatted as INR (`₹`) only at display time. Equal splits compute `Math.floor(total / count)` and distribute `total % count` remainder paise one by one in `members.position` order, eliminating floating-point drift.

2. **Backend-Enforced Creator Verification with Conditional Atomic SQL:**
   For authenticated homes, `payShare` enforces on the server that only the expense creator (or the home admin if the creator left the home) can verify a share as paid (`403` otherwise). The update uses `WHERE id = ? AND bill_id = ? AND paid_at IS NULL` so concurrent requests serialize cleanly: same `Idempotency-Key` replays `200`, while a different key returns `409 Conflict`.

3. **Non-Optimistic UI with Server Reconciliation:**
   The frontend disables only the active button during a request, attaches a unique `Idempotency-Key` per attempt, keeps shares unpaid on errors or timeouts, and re-fetches net balances, settlements, and activity logs after a `200` response.

## Security & Edge Cases

- **Security:** PBKDF2 password hashing (100k iterations, random 16-byte salt, constant-time comparison), SHA-256 hashed `HttpOnly` session cookies, D1-backed login rate limiting (`429` after 5 failed attempts), parameterized SQL queries, and strict home membership/role checks.
- **Preserved Assignment Compatibility:** `0001_init.sql`, `api/test/helpers.ts`, and all original visible tests (`homes.test.ts`, `bills.test.ts`, `payments.test.ts`) remain unmodified and passing.

## Local Setup & Commands

```bash
pnpm install
pnpm dev          # API on http://localhost:8787 and Web on http://localhost:5173
pnpm test         # Run all 15 Vitest suites in Cloudflare Workers runtime
pnpm check        # Biome format & lint check
pnpm typecheck    # TypeScript check across api and web
pnpm build        # Production build of web app
```

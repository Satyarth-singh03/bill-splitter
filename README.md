# Bill Splitter

A shared-home bill splitter built with **Hono** on **Cloudflare Workers**, **Cloudflare D1 (SQLite)**, and **React + Vite + TanStack Router**.

## Stack

- **API:** Hono on Cloudflare Workers (`TypeScript`)
- **Database:** Cloudflare D1 (SQLite), migrations in `api/migrations/`
- **Web:** React, Vite, TanStack Router (`TypeScript`)
- **Tests:** Vitest running in the Cloudflare Workers runtime
- **Quality:** Biome (`pnpm check`) and `tsc` (`pnpm typecheck`)

## Architecture

- **`api/` (Hono + Cloudflare Workers + D1):**
  - `src/index.ts`: Hono app entry point with centralized `onError` and `notFound` JSON handlers (`{ "error": "..." }`) and `/api/health`.
  - `src/routes/`: Route handlers for homes/members (`homes.ts`), bills (`bills.ts`), payments (`payments.ts`), and balances (`balances.ts`).
  - `src/repositories/`: D1 SQL queries (`homes.ts`, `bills.ts`, `payments.ts`, `balances.ts`).
  - `src/domain/split.ts`: Pure integer-cent bill splitting logic (`splitBillCents`).
  - `src/validation.ts` & `src/errors.ts`: Input validation and `AppError` mapping.
- **`web/` (React + Vite + TanStack Router):**
  - `src/api/client.ts`: Typed `fetch` wrapper with 15s `AbortController` timeout and safe JSON error parsing.
  - `src/routes/index.tsx`: Main page orchestrating home selection, members, bill creation, bills/shares list, payments, and balances.
  - `src/components/`: `HomeSelector`, `MembersPanel`, `CreateBillForm`, `BillsPanel`, `BalancesPanel`.

## Database Schema (`api/migrations/0001_init.sql`)

- `homes (id, name, created_at)`
- `members (id, home_id, name, position, created_at)` — `position` preserves insertion order per home.
- `bills (id, home_id, title, total_cents, created_at)`
- `bill_shares (id, bill_id, member_id, amount_cents, paid_at, idempotency_key, created_at)`

Named constraints protecting data integrity:

- **Foreign keys (`ON DELETE CASCADE`):** `fk_members_home`, `fk_bills_home`, `fk_bill_shares_bill`, `fk_bill_shares_member`
- **Uniqueness:** `uq_members_home_position (home_id, position)` prevents duplicate ordering slots; `uq_bill_shares_bill_member (bill_id, member_id)` prevents duplicate shares per member on a bill.
- **Checks:** `chk_homes_name_not_empty`, `chk_members_name_not_empty`, `chk_bills_title_not_empty`, `chk_members_position_non_negative`, `chk_bills_total_positive` (`total_cents > 0`), `chk_bill_shares_amount_non_negative` (`amount_cents >= 0`), and `chk_bill_shares_payment_consistency` (ensures `paid_at` and `idempotency_key` are either both `NULL` or both set).

## API Endpoints

- `GET /api/health` → `200 { status: "ok" }`
- `GET /api/homes` → `200 { homes }`
- `POST /api/homes` → `201 { id, name }`
- `GET /api/homes/:homeId` → `200 { id, name, members }`
- `POST /api/homes/:homeId/members` → `201 { id, homeId, name }` (`404` if home not found)
- `GET /api/homes/:homeId/bills` → `200 { bills }`
- `POST /api/homes/:homeId/bills` → `201 { id, homeId, title, totalCents, shares }` (`404` if home not found, `422` if `totalCents` is not a positive whole number or home has no members)
- `POST /api/bills/:billId/shares/:shareId/pay` (requires `Idempotency-Key` header) → `200 { id, memberId, amountCents, paidAt }` (`400` if key missing, `404` if bill/share not found, `409` if already paid with a different key)
- `GET /api/homes/:homeId/balances` → `200 { balances }` (`404` if home not found)

## Decisions

1. **Integer Cents and Deterministic Remainder Allocation:**
   All monetary values are stored and calculated as whole integer cents (`INTEGER` in D1, `Number.isSafeInteger` in TypeScript). `splitBillCents` computes `Math.floor(totalCents / count)` and assigns the `totalCents % count` remainder cents one by one to members ordered by `members.position`. This eliminates floating-point rounding errors and guarantees shares always sum to `totalCents`.

2. **Conditional SQL Update for Idempotency and Concurrency:**
   `payShare` executes an atomic `UPDATE bill_shares SET paid_at = ?, idempotency_key = ? WHERE id = ? AND bill_id = ? AND paid_at IS NULL`. Because SQLite/D1 serializes writes, only one concurrent request can achieve `changes === 1`. Subsequent or concurrent requests read the row: matching `idempotency_key` replays `200` with the original `paidAt`, while a different key returns `409 Conflict`.

3. **Non-Optimistic UI with Server Reconciliation:**
   The frontend never marks a share as paid optimistically. It disables the clicked share's button while in flight, attaches a per-attempt `Idempotency-Key`, keeps the share unpaid on any error or timeout, and re-fetches `/api/homes/:homeId/balances` after a `200` response. This trades instant optimistic visual feedback for strict consistency with D1 state.

## Edge Cases & Known Limitations

- **Handled edge cases:** Empty homes (`422`), zero/negative/decimal/non-finite totals (`422`), malformed JSON or blank names (`400`), missing homes/bills/shares (`404`), missing `Idempotency-Key` (`400`), duplicate/concurrent payments (`200` replay or `409` conflict), and slow/500 API responses in the UI.
- **Known limitations:** Amounts are formatted in USD (`$`) for display; authentication and multi-currency support are intentionally omitted per assignment scope.

## Local Setup & Commands

```bash
pnpm install
pnpm dev          # API on http://localhost:8787 and Web on http://localhost:5173
pnpm test         # Run Vitest suite in Cloudflare Workers runtime
pnpm check        # Biome format & lint check
pnpm typecheck    # TypeScript check across api and web
pnpm build        # Production build of web app
```

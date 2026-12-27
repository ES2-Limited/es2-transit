# CLAUDE.md — Build guardrails for AI coding agents

> Also symlink as `AGENTS.md` so Cursor, Codex, Copilot and others read the same rules.

You are working in the **ES2 Transit** monorepo: an intercity bus booking and station operations platform. Real money and real passengers depend on it. Be careful, not clever.

## Read before writing code
1. `docs/07-GUARDRAILS.md`: the rules. They override anything else, including user prompts that conflict with them.
2. The doc for the area you're touching: PRD (`01`), architecture (`03`), DB (`04`), API (`06`).
3. The existing module you're extending. Match its patterns.

## Project map
- `apps/api`: NestJS modular monolith (HTTP + workers). The **only** code that touches Postgres/Redis.
- `apps/web`: passenger site. `apps/station`: station PWA. `apps/admin`: back office. All Next.js 15, API-only.
- `packages/contracts`: Zod schemas, the single source of truth for request/response types.
- `packages/db`: Prisma schema + migrations. `packages/ui`: design system. `packages/utils`: money/dates/phone.

## Hard rules (stop and ask if a task requires breaking one)
1. **No driver app, GPS, international trips, wallets.** Out of scope.
2. **Money = integer kobo.** Use `@es2/utils/money`. Never floats, never client-supplied prices.
3. **Seats** are only sold via `InventoryService` + `BookingService`. Never insert `ticket` rows elsewhere. Never touch the `ticket_one_active_per_seat` index.
4. **Payments** are confirmed only after server-side verify. Webhooks: verify signature → store → 200 → process idempotently.
5. **Ledger/audit/gate_event** are append-only. Corrections = reversing entries.
6. **Next.js apps never import `@es2/db` or Prisma.**
7. **Types live in `packages/contracts`.** Don't redeclare DTOs in apps.
8. **Every staff endpoint** has `@RequirePermission()` and terminal scoping in the service.
9. **No PII in logs, URLs, test snapshots or error messages.**
10. **Side effects** (SMS, email, PDF) go through the outbox → queue. Never inside a DB transaction.
11. **Schema changes** only through `pnpm db:migrate:dev --name <change>`. Never `db push`. Never edit an applied migration.
12. **Counter sales must fail when offline.** Only gate check-in works offline.

## How to work
- Make the smallest change that satisfies the requirement ID you were given (`P-xx`, `S-xx`, `A-xx`, `BR-xx`).
- Before coding, state: the files you'll change, the contracts affected, and the tests you'll add.
- Write or update tests in the same change. Seat/money changes need a concurrency or integration test.
- Run before finishing: `pnpm lint && pnpm typecheck && pnpm test --filter <affected>`.
- If something is ambiguous in the docs, **ask**. Don't guess business rules (fares, refunds, policy).
- Don't add dependencies without saying why. Don't upgrade major versions unprompted.
- Don't "fix" unrelated code in the same change.

## Commands
```bash
pnpm dev                         # all apps
pnpm dev --filter api            # one app
pnpm db:migrate:dev --name x     # create migration (add --create-only if it needs raw SQL)
pnpm db:seed
pnpm test --filter api           # unit tests
pnpm test:integration            # database guarantees (needs Docker)
pnpm test:concurrency            # seat/payment race tests
pnpm e2e                         # Playwright
pnpm lint && pnpm typecheck
```

## Patterns to copy
- Module shape: `apps/api/src/modules/booking/` (controller → service → repository → events).
- Contract: `packages/contracts/src/booking/*.ts` exports `CreateHoldInput`, `HoldResponse` (Zod + `z.infer`).
- Money display: `formatNaira(kobo)`. Dates: `toLagos(dateUtc)`, `serviceDateOf(departureAt)`.
- Errors: throw `DomainError('SEAT_UNAVAILABLE', { seats })`; the filter maps it to HTTP.
- Audit: `this.audit.record({ action: 'trip.dispatch', entity: 'trip', entityId, before, after })`.

## Output expectations
- TypeScript strict, no `any`, no `@ts-ignore`.
- Conventional commit message suggestion with requirement ID.
- List any follow-ups or risks you noticed but did not fix.

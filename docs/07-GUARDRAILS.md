# 07 — Engineering Guardrails

These rules are **non-negotiable**. A PR that breaks one is rejected, whoever wrote it (human or AI agent). If a rule blocks you, raise it with the tech lead and write an ADR. Do not work around it.

## A. Scope guardrails

| # | Rule |
|---|---|
| A1 | Build only what is in the [PRD](01-PRD.md) §4.1. Anything else needs a change request approved by the Head of Projects. |
| A2 | **No driver app, no GPS, no live tracking, no international trips, no wallet/loyalty** in v1. Do not add tables, endpoints or UI "for later". |
| A3 | Every PR references a requirement ID (`P-03`, `S-05`, `BR-01`…) or a ticket. |

## B. Architecture guardrails

| # | Rule |
|---|---|
| B1 | TypeScript only, `strict: true`, no `any` (use `unknown` + narrowing). `// @ts-ignore` is banned; `@ts-expect-error` needs a comment with a reason. |
| B2 | Next.js apps **never** import `@es2/db` or Prisma, and never connect to Postgres/Redis. They talk only to the API. |
| B3 | Request/response shapes are defined **once**, in `packages/contracts` (Zod). API and apps import them. No duplicated interfaces. |
| B4 | API modules access only their own tables through their own repository. Cross-module access goes through exported services. |
| B5 | Controllers contain no business logic: parse → authorise → call service → map response. |
| B6 | Side effects (SMS, email, PDF, gateway calls other than payment init/verify) happen in **queue workers** after commit, via the outbox. Never inside a DB transaction. |
| B7 | Third-party services sit behind an interface in `integrations/`. No provider SDK imported outside its adapter. |
| B8 | New dependencies need a one-line justification in the PR. Prefer what is already in the repo. |

## C. Money & inventory guardrails (highest risk)

| # | Rule |
|---|---|
| C1 | Money is **integer kobo** everywhere: DB, API, state, props. Convert to naira only in the `formatNaira()` display helper. No `parseFloat`, no `toFixed` on money. |
| C2 | The client never sends a price. The server computes it (`PricingService.quote`) and locks it on the booking. |
| C3 | Seats are sold **only** through `InventoryService` + `BookingService`. No other code inserts tickets. |
| C4 | Never remove or weaken the `ticket_one_active_per_seat` partial unique index or the ledger triggers. |
| C5 | A booking is confirmed **only** after server-side payment verification (amount, currency, reference match). The redirect "success" from the browser is never trusted. |
| C6 | Webhooks: verify signature on the raw body → store in `webhook_event` (unique) → respond 200 → process idempotently. |
| C7 | Every money movement writes a balanced ledger transaction in the **same DB transaction** as the business change. |
| C8 | Ledger, audit and gate-event rows are never updated or deleted. Fix mistakes with reversing entries. |
| C9 | Every money/booking-creating `POST` requires an `Idempotency-Key`. |
| C10 | Changes to booking, inventory, payments, ledger or shifts need **two approvals**, one from the tech lead, plus passing concurrency tests. |

## D. Security & privacy guardrails

| # | Rule |
|---|---|
| D1 | Every staff endpoint has `@RequirePermission(...)`. A lint rule fails the build on a staff controller method without it. |
| D2 | Terminal scope is checked in the service layer, not only in the UI. |
| D3 | PII (passenger phone, email, NOK) is stored encrypted, never logged, never in URLs, never in analytics events. Logs use `phoneLast4` or hashes. |
| D4 | No secrets in code, `.env` files, fixtures or screenshots. `.env.example` holds placeholders only. Secret scanning (gitleaks) runs in CI. |
| D5 | Passwords use argon2id. Tokens: 15 min access, rotating refresh with reuse detection. |
| D6 | All input is validated with Zod at the API boundary, including query params and webhook payloads. |
| D7 | Raw SQL only in migrations or `$queryRaw` with tagged templates (parameterised). Never string-concatenate SQL. |
| D8 | CORS allowlist = the three app origins per environment. No `*`. |
| D9 | Production data is never copied to local or staging. Use the seed and synthetic data. |

## E. Data & migrations guardrails

| # | Rule |
|---|---|
| E1 | Schema changes only via `prisma migrate dev` → committed migration → reviewed. Never `db push` against shared databases. |
| E2 | Migrations must be backward compatible for one release (expand → migrate → contract). No dropping columns in the same release that stops using them. |
| E3 | All timestamps are UTC `timestamptz`. Use `@es2/utils/dates` for Lagos conversions. Never `new Date()` string math for service dates. |
| E4 | Every list query is paginated and indexed. No unbounded `findMany()` on bookings, tickets, ledger or audit. |

## F. Reliability guardrails

| # | Rule |
|---|---|
| F1 | Every queue job is idempotent and safe to retry (dedupe by `jobId` = business key). |
| F2 | External calls have timeouts (≤ 10 s) and retries with exponential backoff in workers. No retries in request paths except payment verify (1 retry). |
| F3 | Station offline logic lives only in `apps/station/lib/offline`. Counter sales must **refuse** to proceed offline. |
| F4 | Every log line carries `requestId`; errors go to Sentry with PII scrubbed. |
| F5 | Feature flags (DB `setting`) for risky features: WhatsApp delivery, reschedule, alternate gateways. |

## G. Code quality guardrails

| # | Rule |
|---|---|
| G1 | CI must pass: typecheck, lint, unit, integration, e2e (critical paths), build. No merging red. |
| G2 | Coverage ≥ 80% lines on `booking`, `inventory`, `payments`, `ledger`, `shifts`, `pricing` modules; ≥ 60% elsewhere. |
| G3 | Conventional Commits (`feat(booking): …`). Branches `feat/P-03-seat-hold`. Squash merge to `main`. |
| G4 | PRs ≤ 400 changed lines (excluding generated files/migrations) unless agreed. |
| G5 | UI: every data screen handles loading, empty, error and permission-denied states. |
| G6 | Use `packages/ui` components. Don't create one-off buttons, inputs or colours in apps. |
| G7 | No commented-out code, no `console.log` (use the logger), no TODO without a ticket ID. |

## H. Definition of Done (every story)

- [ ] Requirement ID referenced; acceptance criteria met
- [ ] Contracts updated in `packages/contracts`
- [ ] Unit + integration tests; concurrency test if it touches seats/money
- [ ] RBAC + terminal scope enforced and tested
- [ ] Audit log written for staff mutations
- [ ] Loading/empty/error states done; mobile checked (web) / keyboard flow checked (station)
- [ ] Docs updated (API spec, ADR if a decision was made)
- [ ] Deployed to staging and smoke-tested by QA

# 08 — Testing & QA Strategy

## 1. Test pyramid

| Layer | Tool | Where | What |
|---|---|---|---|
| Unit | Vitest | `*.spec.ts` beside code | Pricing, policy rules, money utils, state machines, QR signing, ledger posting recipes |
| Integration | Vitest + Testcontainers (Postgres, Redis) | `packages/db/test/integration` (schema guarantees), `apps/api/test/integration` | Services against a real DB: holds, confirm, refunds, shifts, ledger balance |
| Concurrency | Vitest + `Promise.all` / k6 | `apps/api/test/concurrency` | Seat races, duplicate webhooks, double-submit counter sale |
| API e2e | Supertest | `apps/api/test/e2e` | HTTP contracts, RBAC matrix, error codes |
| UI e2e | Playwright | `e2e/` at root | Critical journeys across apps |
| Load | k6 | `load/` | Search, hold, festive peak |
| Security | OWASP ZAP baseline, `pnpm audit`, gitleaks | CI | |
| Accessibility | axe (Playwright) + Lighthouse CI | CI | web + admin |

## 2. Critical test cases (must exist before UAT)

### Inventory & booking
| ID | Case | Expected |
|---|---|---|
| T-INV-01 | 200 parallel holds for seat 1A | Exactly 1 succeeds, 199 × `SEAT_UNAVAILABLE` |
| T-INV-02 | Multi-seat hold where one seat is taken | Whole hold fails; no partial holds left in Redis |
| T-INV-03 | Hold expires, another user takes seat, original payment webhook arrives | Auto-reassign to equivalent seat, or `PAID_UNFULFILLED` + refund queued + passenger notified |
| T-INV-04 | Redis flushed mid-checkout | No double booking (DB index catches it); user gets clear error |
| T-INV-05 | Counter sale and online confirm race for same seat | Exactly one ticket |
| T-INV-06 | Online cutoff passed | `BOOKING_CLOSED` online; counter still allowed |

### Payments
| ID | Case | Expected |
|---|---|---|
| T-PAY-01 | Same webhook delivered 5× | One payment, one ticket set, one ledger tx |
| T-PAY-02 | Webhook with bad signature | 401, stored with `signatureOk=false`, not processed |
| T-PAY-03 | Webhook amount ≠ booking total | Not confirmed; alert raised |
| T-PAY-04 | No webhook, user returns to confirmation page | Verify call confirms booking |
| T-PAY-05 | Gateway timeout on init | Friendly error; retry allowed with same idempotency key |
| T-PAY-06 | Refund approved | Ledger entries balanced; provider refund called once |

### Station
| ID | Case | Expected |
|---|---|---|
| T-STN-01 | Gate offline 30 min, 50 scans, reconnect | 50 events applied, 0 lost, statuses correct |
| T-STN-02 | Same ticket scanned on two devices offline | One `BOARDED`, second flagged as duplicate |
| T-STN-03 | Ticket cancelled server-side while gate offline, then scanned | Accepted locally, conflict shown after sync |
| T-STN-04 | Forged QR (bad signature) | Red result, offline and online |
| T-STN-05 | Counter sale with no open shift | `SHIFT_NOT_OPEN` |
| T-STN-06 | Counter sale while offline | Blocked with clear message |
| T-STN-07 | Depart trip → unboarded tickets | Become `NO_SHOW`; manifest frozen |
| T-STN-08 | Assign driver with expired licence | `DRIVER_LICENCE_EXPIRED` |
| T-STN-09 | Close shift with ₦2,000 short | Variance −200000 kobo, ledger variance entry, supervisor flag |

### Security / RBAC
| ID | Case | Expected |
|---|---|---|
| T-SEC-01 | Every role × every staff endpoint matrix | Only permitted combinations succeed |
| T-SEC-02 | Clerk from Terminal A acts on Terminal B trip | `OUT_OF_TERMINAL_SCOPE` |
| T-SEC-03 | Revoked device token | `DEVICE_REVOKED` immediately |
| T-SEC-04 | Refresh token reuse | Whole family revoked |
| T-SEC-05 | Attempt UPDATE on ledger_entry via SQL | DB exception |
| T-SEC-06 | PII in logs scan | No full phone/email/NOK in log output during e2e run |

## 3. UAT

- Environment: `staging`, gateway **test mode**, SMS to whitelisted numbers.
- Participants: one per role from client (clerk, marshal, supervisor, ops, accountant, admin).
- Script: role-based scenarios derived from PRD flows F1–F6, plus one "festive day" simulation (synthetic load + real staff at counter).
- Exit criteria: 0 open Sev-1/Sev-2, ≤ 5 Sev-3 with agreed fix dates, signed UAT certificate.

### Severity
| Sev | Definition |
|---|---|
| 1 | Money wrong, double booking, data loss, security breach, system down |
| 2 | Core flow blocked, no workaround |
| 3 | Core flow impaired, workaround exists |
| 4 | Cosmetic |

## 4. Pilot
Two weeks at one terminal with full counter + gate + dispatch use. Daily reconciliation review with the accountant. Go/no-go for full rollout based on: 0 Sev-1, shift variances explained, staff confident (survey).

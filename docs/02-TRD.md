# 02 — Technical Requirements Document (TRD)

Companion to the [PRD](01-PRD.md). Defines *how* the system must behave technically.

## 1. Technology constraints

| Area | Requirement |
|---|---|
| Language | TypeScript everywhere, `strict: true`. No plain JS source files. |
| Runtime | Node.js 22 LTS |
| Package manager | pnpm 9 (workspaces), Turborepo for task orchestration |
| Frontend | Next.js 15 App Router, React 19, Tailwind CSS 4, shadcn/ui (Radix) |
| Backend | NestJS 11 with Fastify adapter |
| Validation | Zod (shared schemas in `packages/contracts`, `nestjs-zod` on API) |
| ORM | Prisma 6 + PostgreSQL 16 |
| Cache / locks / queues | Redis 7, BullMQ |
| Object storage | S3-compatible (AWS S3, DO Spaces, or MinIO locally) |
| PDF | `@react-pdf/renderer` (tickets, manifests, shift reports) |
| QR | Signed tokens (Ed25519) rendered with `qrcode` |
| Offline (station) | Service worker via Serwist, IndexedDB via Dexie |
| Auth | Staff: email + password (argon2id) → JWT access (15 min) + rotating refresh (7 days, httpOnly cookie). Passengers: OTP via SMS/email for optional accounts. |
| Observability | Pino structured logs, OpenTelemetry traces, Sentry for errors, uptime checks |

## 2. Non-functional requirements

### 2.1 Performance
| ID | Requirement |
|---|---|
| NFR-P1 | Trip search API p95 < 300 ms at 100 req/s |
| NFR-P2 | Seat hold API p95 < 200 ms; correct under 200 concurrent requests for one seat |
| NFR-P3 | Seat map reflects other users' holds within 5 s (polling) — SSE optional later |
| NFR-P4 | Peak capacity: 3× normal daily load for festive periods (Dec, Easter, Sallah) without errors |
| NFR-P5 | Web LCP < 2.5 s on 4G mid-range Android |
| NFR-P6 | Gate scan decision < 2 s, online or offline |

### 2.2 Availability & resilience
| ID | Requirement |
|---|---|
| NFR-A1 | 99.5% monthly availability during 05:00–22:00 WAT |
| NFR-A2 | RPO ≤ 15 min (WAL archiving / PITR), RTO ≤ 4 h |
| NFR-A3 | Daily off-site backups, 30-day retention; restore drill before go-live and quarterly |
| NFR-A4 | External provider failure (SMS, WhatsApp, email) must never block booking confirmation |
| NFR-A5 | Station gate check-in functions for ≥ 8 h offline |

### 2.3 Security
| ID | Requirement |
|---|---|
| NFR-S1 | TLS 1.2+ everywhere; HSTS on all web apps |
| NFR-S2 | RBAC enforced on API (guards), never only in UI |
| NFR-S3 | PII (phone, email, NOK name/phone) encrypted at column level (AES-256-GCM, key from KMS/env), plus a deterministic hash column for lookups |
| NFR-S4 | Rate limiting: public endpoints 60 req/min/IP; OTP 5/hour/phone; login 10/15 min/account with lockout |
| NFR-S5 | Payment webhooks verified by provider signature; raw body preserved |
| NFR-S6 | Station devices must be registered; tokens carry `deviceId` + `terminalId`; revoked devices rejected immediately |
| NFR-S7 | OWASP ASVS L2 checklist reviewed before go-live; dependency scanning in CI |
| NFR-S8 | Secrets only in environment / secret manager; never committed |
| NFR-S9 | NDPA 2023: privacy notice, lawful basis recorded, data retention schedule, data subject request process, DPIA completed in Discovery |

### 2.4 Data
| ID | Requirement |
|---|---|
| NFR-D1 | Money: integer kobo (`Int`/`BigInt`), currency `NGN`. No floats anywhere in money paths. |
| NFR-D2 | Time: `timestamptz` in UTC; display Africa/Lagos; trip dates are local service dates |
| NFR-D3 | IDs: UUIDv7 for primary keys; human references (`ES2-7K4Q-9M`) for bookings/tickets |
| NFR-D4 | Ledger and audit tables are append-only (DB trigger blocks UPDATE/DELETE) |
| NFR-D5 | Retention: bookings & ledger 7 years; audit 7 years; webhook payloads 1 year; PII of passengers anonymised after 3 years (configurable) |

### 2.5 Accessibility & devices
- WCAG 2.1 AA on web and admin.
- Web: Android Chrome (last 3 years), iOS Safari 16+, desktop evergreen.
- Station: Chrome on Windows/Android; tablets ≥ 8"; supports USB HID barcode scanners (keyboard wedge) and camera scanning; ESC/POS thermal printers via browser print (58/80mm CSS) — no native driver dependency.

## 3. Integrations

| Integration | Purpose | Contract | Failure behaviour |
|---|---|---|---|
| Paystack (primary) | Online payments, refunds | Initialize → redirect/inline → webhook `charge.success` + verify call | Booking stays `PENDING_PAYMENT` until verified; reconciliation job verifies stuck payments every 5 min |
| Flutterwave / Monnify | Alternate gateways | Same `PaymentProvider` interface | Switchable per environment |
| SMS (e.g. Termii / Africa's Talking) | Tickets, OTP, reminders | `SmsProvider` interface | Retried with backoff via queue; logged in outbox |
| WhatsApp Business (Meta Cloud API or BSP) | E-ticket delivery | Approved templates only | Fallback to SMS |
| Email (SES / Postmark / SMTP) | E-ticket PDF, receipts | `EmailProvider` interface | Retried |
| Object storage | PDFs, receipt photos | Pre-signed URLs, private bucket | — |

All providers are behind interfaces in `apps/api/src/integrations/*` and can be swapped by config.

## 4. Seat inventory — technical requirements

1. **Hold:** `SET hold:{tripId}:{seatNo} {holdId} NX PX {holdMs}` per seat, all-or-nothing via Lua script for multi-seat holds.
2. **Booking row:** created in `PENDING_PAYMENT` with `holdId`, `holdExpiresAt`, seat numbers and locked price.
3. **Confirm:** single DB transaction inserts `Ticket` rows. A **partial unique index** on `ticket(trip_id, seat_no) WHERE status IN active statuses` is the final guard.
4. **Late payment:** if confirm hits the unique violation, attempt auto-reassign to an equivalent free seat (same trip, same class); if none, mark booking `PAID_UNFULFILLED` and enqueue automatic refund + notify passenger.
5. **Release:** holds expire by TTL; booking expiry job marks `EXPIRED` after `holdExpiresAt + 2 min`.
6. **Availability read:** `confirmed seats (DB) ∪ held seats (Redis SCAN by trip key set)`; cached per trip for 2 s.
7. **Counter:** hold + confirm + payment record in one request; no separate hold window.

## 5. Offline gate — technical requirements

1. When a trip enters `BOARDING`, and every 60 s while online, the station app caches the manifest in IndexedDB: tickets (id, seat, name, phone last 4, status, QR token id).
2. QR payload = compact signed token `{v, tid, trip, seat, exp}` signed with Ed25519. Station app verifies signature with the bundled public key **offline**.
3. Scan events are written locally first with `clientEventId` (UUIDv7) and device timestamp, then pushed via `POST /v1/station/sync/gate-events` in batches.
4. Server applies events idempotently by `clientEventId`; conflicts (ticket cancelled/rescheduled server-side) are returned and shown to the supervisor.
5. UI always shows connectivity state and count of unsynced events. Trip cannot be marked `DEPARTED` while unsynced events exist **unless** supervisor confirms "depart with pending sync".

## 6. Background jobs (BullMQ)

| Queue | Jobs |
|---|---|
| `notifications` | send-ticket (email/SMS/WhatsApp), reminders, trip-cancelled notices, OTP |
| `documents` | render ticket PDF, manifest PDF, shift report PDF |
| `payments` | verify-pending (every 5 min), process-refund, settlement import |
| `inventory` | expire-holds sweep (every 1 min), generate-trips (nightly, N days ahead) |
| `reports` | nightly aggregates for dashboard (load factor, revenue) |

Every job is idempotent and safe to retry. Use the **transactional outbox** (`outbox_event` table) so jobs are enqueued only after the DB commit.

## 7. Environments
`local` → `staging` (UAT, gateway test mode) → `production`. See [10 — Environments & ops](10-ENVIRONMENTS-OPS.md).

## 8. Traceability
Each PRD requirement ID (P-xx, S-xx, A-xx, BR-xx) must map to at least one test in [08 — Testing & QA](08-TESTING-QA.md).

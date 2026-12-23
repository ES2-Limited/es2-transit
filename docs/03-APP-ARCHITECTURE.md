# 03 — Application Architecture

## 1. System overview

```mermaid
flowchart TB
  subgraph Clients
    WEB[apps/web<br/>Passenger Next.js]
    STN[apps/station<br/>Station PWA]
    ADM[apps/admin<br/>Back office]
  end
  WEB & STN & ADM -->|HTTPS JSON /v1| API
  subgraph Backend[apps/api — NestJS modular monolith]
    API[HTTP layer: guards, validation, rate limit]
    MOD[Domain modules]
    WRK[BullMQ workers]
  end
  API --> MOD
  MOD --> PG[(PostgreSQL)]
  MOD --> RD[(Redis)]
  MOD -->|outbox| WRK
  WRK --> S3[(Object storage)]
  WRK --> PAY[Payment gateways]
  WRK --> MSG[SMS / WhatsApp / Email]
  PAY -->|webhooks| API
```

- **One deployable API** (`apps/api`) runs in two process types from the same image: `api` (HTTP) and `worker` (queues). Scale them independently.
- **Three Next.js apps** are thin: they render UI and call the API. **No business logic or DB access in Next.js** — no Prisma imports in `apps/web|station|admin`.
- Next.js server components / route handlers may call the API server-side (for SEO pages and to keep tokens in httpOnly cookies) but never the database.

## 2. Monorepo structure

```
apps/
  api/
    src/
      main.ts                 # bootstraps http
      worker.ts               # bootstraps queues only
      app.module.ts
      common/                 # guards, interceptors, filters, decorators, pagination
      modules/
        auth/                 # staff login, refresh, devices, passenger OTP
        iam/                  # users, roles, permissions
        network/              # states, terminals
        fleet/                # vehicle classes, seat layouts, vehicles, drivers
        routing/              # routes, stops, schedules, trip generation
        pricing/              # fares, policies, quote engine
        inventory/            # seat holds, availability (Redis + DB)
        booking/              # bookings, tickets, reschedule, cancel
        payments/             # providers, webhooks, verification, refunds
        station/              # counter sale, gate, luggage, dispatch, manifest, sync
        shifts/               # open/close, reconciliation
        ledger/               # double-entry ledger, reports
        notifications/        # templates, outbox consumer, providers
        documents/            # PDF rendering, storage
        reporting/            # dashboard aggregates
        audit/                # audit writer + query
      integrations/           # paystack, flutterwave, monnify, termii, whatsapp, email, s3
      jobs/                   # queue processors
    test/                     # e2e (supertest) + concurrency tests
  web/
    app/(marketing)/          # SEO route pages, FAQ, legal
    app/(booking)/search, trip/[id], checkout, confirmation/[ref], manage
  station/
    app/(auth)/login
    app/(shell)/counter, gate, dispatch, shift, trips/[id]
    lib/offline/              # dexie db, sync engine, qr verify
  admin/
    app/(shell)/dashboard, fleet, layouts, routes, schedules, fares, trips,
                bookings, finance, staff, devices, settings, audit
packages/
  contracts/   # zod schemas + inferred types, enums, error codes, permission keys
  db/          # prisma/schema.prisma, migrations, seed, client export (api only)
  ui/          # tokens, primitives, SeatMap, TicketCard, DataTable, MoneyInput...
  utils/       # money(kobo), dates(Lagos), phone(E.164 NG), reference generator
  config/      # eslint, tsconfig bases, tailwind preset, prettier
```

### Dependency rules (enforced by eslint `import/no-restricted-paths` + `dependency-cruiser`)

| Package | May import | Must not import |
|---|---|---|
| `apps/web|station|admin` | `contracts`, `ui`, `utils`, `config` | `db`, `apps/api` |
| `apps/api` | `contracts`, `db`, `utils`, `config` | `ui`, any `apps/*` |
| `packages/ui` | `utils`, `contracts` (types only) | `db` |
| `packages/contracts` | `zod` only | everything else |
| API module A | Module B's **exported service** | Module B's repositories / Prisma models directly |

## 3. Backend module design

Each module follows the same shape:

```
modules/booking/
  booking.module.ts
  booking.controller.ts         # HTTP only: parse, authorize, call service
  booking.service.ts            # use cases, transactions
  booking.repository.ts         # Prisma access for this module's tables only
  booking.events.ts             # domain events written to outbox
  dto/                          # re-exports from packages/contracts
  booking.service.spec.ts
```

- Controllers are thin; services own transactions (`prisma.$transaction`), repositories own queries.
- Cross-module calls go through exported services, e.g. `BookingService` calls `InventoryService.confirmSeats()` and `PricingService.quote()`; it never touches `inventory` tables.
- Domain events (`BookingConfirmed`, `TicketCheckedIn`, `TripDeparted`, `PaymentReceived`, `RefundIssued`) are inserted into `outbox_event` **in the same transaction**. A relay pushes them to BullMQ.

## 4. Critical flows

### 4.1 Online booking + payment

```mermaid
sequenceDiagram
  participant U as Passenger (web)
  participant A as API
  participant R as Redis
  participant D as Postgres
  participant P as Paystack
  U->>A: POST /v1/holds {tripId, seats[]}
  A->>R: Lua: SET NX PX each seat (all-or-nothing)
  A->>D: insert booking PENDING_PAYMENT (price locked, holdExpiresAt)
  A-->>U: {bookingId, expiresAt, amount}
  U->>A: PUT /v1/bookings/:id/passengers
  U->>A: POST /v1/bookings/:id/pay
  A->>P: initialize(reference, amount)
  A-->>U: authorizationUrl
  U->>P: pays
  P-->>A: webhook charge.success (signed)
  A->>D: insert webhook_event (unique provider+eventId) — duplicate? stop
  A->>P: verify(reference) — amount & currency match?
  A->>D: TX: payment SUCCEEDED, tickets INSERT (partial unique idx), ledger entries, outbox events
  alt unique violation (seat lost after hold expiry)
    A->>D: try reassign equivalent seat, else PAID_UNFULFILLED + refund job
  end
  A->>R: DEL holds
  Note over A: worker renders PDF, sends email/SMS/WhatsApp
```

The confirmation page polls `GET /v1/bookings/:ref/status` and also triggers a server-side `verify` if still pending after 10 s (handles webhook delays).

### 4.2 Counter booking
`POST /v1/station/counter-sales` — in one request: quote → hold (Redis NX, 60 s safety TTL) → TX(booking CONFIRMED, tickets, payment record with method + RRN/reference, ledger entries tied to `shiftId`) → release hold → return ticket for printing. Requires an open shift.

### 4.3 Gate (offline-capable)
```
Station app                                 API
 ├─ trip → BOARDING: GET /station/trips/:id/manifest ─► snapshot + version
 ├─ store in IndexedDB (dexie)
 ├─ scan → verify Ed25519 sig locally → lookup ticket locally
 ├─ write gate_event locally {clientEventId, ticketId, action, at}
 └─ sync loop (online): POST /station/sync/gate-events [batch] ─► idempotent apply
                         ◄─ {applied[], conflicts[], manifestVersion}
```

### 4.4 Dispatch
`BOARDING` → supervisor signs manifest (`POST /station/trips/:id/manifest/sign`) → `DEPARTED` (unboarded → `NO_SHOW`, manifest PDF frozen and stored) → destination supervisor `ARRIVED` → `CLOSED`.

Trip state machine:

```
SCHEDULED → BOARDING → DEPARTED → ARRIVED → CLOSED
     └──────────┴──→ CANCELLED
```

Booking state machine:

```
PENDING_PAYMENT → CONFIRMED → (RESCHEDULED | CANCELLED → REFUNDED)
       └→ EXPIRED
       └→ PAID_UNFULFILLED → REFUNDED
```

Ticket statuses: `ACTIVE → CHECKED_IN → BOARDED`, or `NO_SHOW`, `CANCELLED`, `MOVED` (rescheduled to another ticket).

## 5. Auth & RBAC

- Permissions are string keys in `packages/contracts/src/permissions.ts` (e.g. `booking.counter.create`, `trip.dispatch`, `ledger.read`, `refund.approve`).
- Roles are sets of permissions stored in DB; seeded defaults: `SUPER_ADMIN`, `OPS_MANAGER`, `ACCOUNTANT`, `TERMINAL_SUPERVISOR`, `TICKETING_CLERK`, `GATE_MARSHAL`.
- `@RequirePermission('trip.dispatch')` decorator + `PermissionGuard` on every staff endpoint.
- **Terminal scoping:** station staff can only act on trips departing from (or arriving at, for `ARRIVED`) their assigned terminal. Enforced in service layer via `ScopeService`.
- Station tokens include `deviceId`; `DeviceGuard` checks device is active.

## 6. Frontend architecture

| Concern | Choice |
|---|---|
| Data fetching | TanStack Query, typed client generated from `packages/contracts` |
| Forms | React Hook Form + Zod resolver (same schemas as API) |
| State | Server state in TanStack Query; minimal local state with Zustand (station offline queue status only) |
| Auth (staff apps) | httpOnly refresh cookie; access token in memory; Next.js middleware guards routes |
| Printing (station) | Dedicated print routes with `@page` CSS for 58/80mm; `window.print()` |
| Scanner | Keyboard-wedge listener + camera via `@zxing/browser` |
| i18n | English v1; strings in one catalogue per app to allow Hausa/Yoruba/Igbo later |

## 7. Deployment topology

```
                 ┌──────────── CDN / WAF ─────────────┐
                 │                                     │
   web.example   station.example   admin.example   api.example
   (Next.js)     (Next.js PWA)     (Next.js)       (NestJS http ×2+)
                                                     │
                                         worker (NestJS ×1+)
                                                     │
                     Managed PostgreSQL (primary + PITR)   Managed Redis   S3 bucket
```

- Containers (Docker) on a managed platform (e.g. AWS ECS/Fargate, DigitalOcean App Platform, or Railway for staging).
- `admin` should be IP-allowlisted or behind SSO/VPN if the client allows.
- See [10 — Environments & ops](10-ENVIRONMENTS-OPS.md) for CI/CD.

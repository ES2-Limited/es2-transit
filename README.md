# ES2 Transit — Intercity Transport Booking Platform

Monorepo for the intercity transport booking, station operations and fleet/finance platform delivered by **ES2 Limited**.

> Client name is a placeholder until contract signature: `[Client Company Name]`.

## What this system does

One live seat inventory, sold through two channels, operated from the station, controlled from the back office:

| App | Users | Purpose |
|---|---|---|
| `apps/web` | Passengers | Search trips, pick seats, pay online, get QR e-ticket, self-service reschedule/cancel |
| `apps/station` | Ticketing clerks, gate marshals, terminal supervisors | Counter booking (cash/POS/transfer), QR gate check-in (offline-capable), luggage, manifest, dispatch, end-of-shift reconciliation |
| `apps/admin` | Super admin, ops/fleet managers, accountants | Fleet, seat layouts, routes, schedules, fares, staff & roles, finance ledger, reports, audit |
| `apps/api` | — | Single Node.js (NestJS) backend, modular monolith |

**There is no driver app.** Drivers are fleet records assigned to trips; dispatch is done by station supervisors.

## Stack (one language: TypeScript)

- **Monorepo:** pnpm workspaces + Turborepo
- **Frontends:** Next.js 15 (App Router), React 19, Tailwind CSS, shadcn/ui
- **Backend:** NestJS 11 on Fastify, Node 22 LTS
- **Data:** PostgreSQL 16 (Prisma ORM), Redis 7 (seat holds, cache, BullMQ queues)
- **Storage:** S3-compatible object storage (tickets, manifests, receipts)
- **Contracts:** Zod schemas in `packages/contracts`, shared by API and apps
- **Testing:** Vitest, Supertest, Playwright, k6 (load)

## Repository layout

```
es2-transit/
├── apps/
│   ├── web/          # Passenger booking site (Next.js)
│   ├── station/      # Station portal PWA (Next.js + service worker)
│   ├── admin/        # Back office (Next.js)
│   └── api/          # NestJS API + workers
├── packages/
│   ├── contracts/    # Zod schemas, DTO types, enums, error codes
│   ├── db/           # Prisma schema, migrations, seed
│   ├── ui/           # Design system components + tokens
│   ├── utils/        # Money, dates (Africa/Lagos), phone, references
│   └── config/       # tsconfig, eslint, prettier, tailwind presets
├── docs/             # PRD, TRD, architecture, DB, design system, API, guardrails
├── CLAUDE.md         # Build guardrails for AI coding agents (read first)
└── CONTRIBUTING.md
```

## Documentation index

| # | Doc | What it answers |
|---|---|---|
| 01 | [PRD](docs/01-PRD.md) | What we're building, for whom, and what "done" means |
| 02 | [TRD](docs/02-TRD.md) | Technical requirements, NFRs, integrations |
| 03 | [App architecture](docs/03-APP-ARCHITECTURE.md) | Monorepo, modules, key flows, deployment |
| 04 | [DB architecture](docs/04-DB-ARCHITECTURE.md) | Schema, ERD, constraints, indexes, Prisma model |
| 05 | [Design system](docs/05-DESIGN-SYSTEM.md) | Tokens, components, screen inventory, UX rules |
| 06 | [API spec](docs/06-API-SPEC.md) | Endpoints, conventions, error codes |
| 07 | [Guardrails](docs/07-GUARDRAILS.md) | Non-negotiable engineering rules |
| 08 | [Testing & QA](docs/08-TESTING-QA.md) | Test strategy, critical test cases, UAT |
| 09 | [Delivery plan](docs/09-DELIVERY-PLAN.md) | Phases, milestones, sign-offs, risks |
| 10 | [Environments & ops](docs/10-ENVIRONMENTS-OPS.md) | Env vars, CI/CD, backups, monitoring |
| ADR | [Decisions](docs/adr/) | Why we chose what we chose |

## Getting started (once code exists)

```bash
corepack enable
pnpm install
cp .env.example .env            # defaults work; if a port is taken, change it here and in the matching URL
docker compose up -d            # postgres + redis + minio + mailpit
pnpm db:migrate && pnpm db:seed
pnpm dev                        # runs api, worker, web, station, admin via turbo
```

Other projects often use 5432 and 6379. To move ES2, set `POSTGRES_PORT` / `REDIS_PORT` in `.env` and use the same ports in `DATABASE_URL`, `DATABASE_MIGRATION_URL` and `REDIS_URL`.

Local ports: api `4000`, web `3000`, station `3001`, admin `3002`.

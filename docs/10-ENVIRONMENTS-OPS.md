# 10 — Environments, CI/CD & Operations

## 1. Environments

| Env | Purpose | Data | Payments | Notifications |
|---|---|---|---|---|
| local | Development | Seed + synthetic | Gateway test keys / mock adapter | Mailpit, console SMS |
| staging | QA, demos, UAT | Seed + imported master data (no real passengers) | Gateway test mode | Whitelisted numbers only |
| production | Live | Real | Live keys | Live |

## 2. `.env.example` (placeholders only)

```dotenv
# ── Shared
APP_ENV=local                         # local | staging | production
TZ=UTC
# NODE_ENV is set by the tools (next dev/build, vitest). Setting it here breaks `next build`.

# ── Local Docker ports (change if taken; update the matching URLs below too)
POSTGRES_PORT=5432
REDIS_PORT=6379

# ── API
API_PORT=4000
API_PUBLIC_URL=http://localhost:4000
CORS_ORIGINS=http://localhost:3000,http://localhost:3001,http://localhost:3002
DATABASE_URL=postgresql://app_rw:app_rw@localhost:5432/es2_transit
DATABASE_MIGRATION_URL=postgresql://app_owner:app_owner@localhost:5432/es2_transit
REDIS_URL=redis://localhost:6379
JWT_ACCESS_SECRET=change-me
JWT_REFRESH_SECRET=change-me
PII_ENCRYPTION_KEY=base64-32-bytes
PII_HASH_KEY=base64-32-bytes
QR_SIGNING_PRIVATE_KEY=base64-ed25519
QR_SIGNING_PUBLIC_KEY=base64-ed25519
SEED_SUPERADMIN_EMAIL=admin@example.com
SEED_SUPERADMIN_PASSWORD=change-me

# ── Payments
PAYMENT_PROVIDER_DEFAULT=PAYSTACK
PAYSTACK_SECRET_KEY=sk_test_xxx
PAYSTACK_PUBLIC_KEY=pk_test_xxx
FLUTTERWAVE_SECRET_KEY=
FLUTTERWAVE_WEBHOOK_HASH=
MONNIFY_API_KEY=
MONNIFY_SECRET_KEY=
MONNIFY_CONTRACT_CODE=

# ── Messaging
SMS_PROVIDER=console                  # console | termii | africastalking
SMS_API_KEY=
SMS_SENDER_ID=
WHATSAPP_ENABLED=false
WHATSAPP_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
EMAIL_PROVIDER=smtp                   # smtp | ses | postmark
SMTP_URL=smtp://localhost:1025
EMAIL_FROM="Tickets <tickets@example.com>"

# ── Storage
S3_ENDPOINT=http://localhost:9000
S3_REGION=us-east-1
S3_BUCKET=es2-transit-local
S3_ACCESS_KEY=minio
S3_SECRET_KEY=minio123

# ── Observability
SENTRY_DSN=
OTEL_EXPORTER_OTLP_ENDPOINT=
LOG_LEVEL=debug

# ── Frontends
NEXT_PUBLIC_API_URL=http://localhost:4000/v1
NEXT_PUBLIC_QR_PUBLIC_KEY=base64-ed25519   # station only
NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=pk_test_xxx
```

## 3. Local stack (`docker-compose.yml` services)
`postgres:16`, `redis:7`, `minio`, `mailpit`. Optional: `pgadmin`, `redis-insight`.

## 4. CI (GitHub Actions)

On every PR:
1. `pnpm install --frozen-lockfile`
2. `turbo run lint typecheck` (affected packages)
3. `turbo run test` (unit) + integration (Testcontainers)
4. Concurrency suite when `apps/api/src/modules/{inventory,booking,payments,ledger,shifts}` changed
5. `turbo run build`
6. Playwright smoke (critical journeys) against ephemeral stack
7. gitleaks, `pnpm audit --prod`, dependency-cruiser rules
8. Prisma: `migrate diff` check (no drift), migration review label required if migrations changed

On merge to `main`: build images → deploy to **staging** → run migrations → smoke tests.
Release to **production**: tag `vX.Y.Z` → manual approval → migrations → deploy API/worker → deploy apps → smoke → announce.

## 5. Deployment rules
- Migrations run before new code, and must be backward compatible (Guardrail E2).
- Zero-downtime rolling deploys for API; workers drain gracefully (BullMQ `close()`).
- No deploys to production between 05:00–09:00 WAT (morning departure peak) or on Fri–Sun during festive periods, except hotfixes approved by the Head of Projects.

## 6. Monitoring & alerts

| Signal | Alert when |
|---|---|
| API 5xx rate | > 1% over 5 min |
| p95 latency (hold, search) | > 500 ms over 10 min |
| Payments stuck `PENDING` | > 10 older than 15 min |
| `PAID_UNFULFILLED` bookings | any |
| Webhook signature failures | > 5 in 10 min |
| Queue backlog (`notifications`) | > 500 jobs or oldest > 5 min |
| Ledger imbalance check (nightly) | any |
| DB CPU / connections | > 80% |
| Uptime (web, station, admin, api) | down 2 checks in a row |

## 7. Backups & DR
- Managed Postgres with PITR (≥ 7 days) + nightly logical dump to off-site bucket (30 days).
- Object storage versioning on.
- Restore drill: before go-live, then quarterly; documented in runbook.

## 8. Runbooks (create in `docs/runbooks/` during build)
- Payment webhook outage / manual verification
- Gateway switch (Paystack → Flutterwave)
- Terminal offline for the whole day
- Refund backlog processing
- Revoke a lost station device
- Restore from backup
- Rotate secrets (JWT, PII keys via re-encryption job, QR keys with overlap window)

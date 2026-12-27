# 06 — API Specification (v1)

Base URL: `https://api.<domain>/v1`. JSON only. OpenAPI generated from NestJS + Zod and published at `/v1/docs` (non-production only).

## 1. Conventions

| Topic | Rule |
|---|---|
| Auth | `Authorization: Bearer <access>` for staff and logged-in customers. Station also sends `X-Device-Id`. |
| Idempotency | All `POST` that create money or bookings require `Idempotency-Key` (UUID). Same key + same body → same response for 24 h. |
| Pagination | Cursor: `?limit=50&cursor=<opaque>` → `{ data, nextCursor }` |
| Filtering | Query params, documented per endpoint; dates `YYYY-MM-DD` in Lagos time |
| Money | `amountKobo: number` (integer). Never decimals. |
| Time | ISO 8601 UTC (`2027-01-05T05:30:00Z`) |
| IDs | UUIDs; public lookups use `reference` |
| Errors | `{ error: { code, message, details?, requestId } }` with correct HTTP status |
| Versioning | URL prefix `/v1`; breaking changes → `/v2` |
| Rate limits | `429` with `Retry-After` |

### Error codes (`packages/contracts/src/errors.ts`)

| HTTP | Code | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Zod failure; `details` has field errors |
| 401 | `UNAUTHENTICATED` | Missing/expired token |
| 403 | `FORBIDDEN` / `DEVICE_REVOKED` / `OUT_OF_TERMINAL_SCOPE` | RBAC / device / scope |
| 404 | `NOT_FOUND` | |
| 409 | `SEAT_UNAVAILABLE` | Hold or confirm lost a race; `details.seats` lists them |
| 409 | `HOLD_EXPIRED` | Pay attempted after hold expiry |
| 409 | `INVALID_STATE_TRANSITION` | e.g. depart a SCHEDULED trip |
| 409 | `SHIFT_NOT_OPEN` | Counter sale without open shift |
| 409 | `IDEMPOTENCY_CONFLICT` | Same key, different body |
| 422 | `BOOKING_CLOSED` | Online cutoff passed |
| 422 | `POLICY_VIOLATION` | Reschedule/cancel outside policy |
| 422 | `DRIVER_LICENCE_EXPIRED` / `VEHICLE_UNAVAILABLE` | Dispatch rules |
| 429 | `RATE_LIMITED` | |
| 500 | `INTERNAL_ERROR` | Unexpected failure; logged with `requestId` |
| 502 | `PROVIDER_ERROR` | Gateway/SMS failure surfaced to caller |
| 503 | `SERVICE_UNAVAILABLE` | `GET /health`: Postgres or Redis down; `details.checks` says which |

## 2. Public (passenger)

| Method | Path | Purpose |
|---|---|---|
| GET | `/public/terminals` | Terminals grouped by state |
| GET | `/public/routes/:slug` | SEO route info |
| GET | `/public/trips/search?origin=&destination=&date=&adults=&children=` | Search |
| GET | `/public/trips/:id` | Trip detail + layout |
| GET | `/public/trips/:id/availability` | `{ seats: { "1A": "AVAILABLE" \| "HELD" \| "BOOKED" \| "BLOCKED" } }` |
| POST | `/public/holds` | `{ tripId, seats[], adults, children }` → `{ bookingId, reference, expiresAt, quote }` |
| DELETE | `/public/holds/:bookingId` | Release early |
| PUT | `/public/bookings/:id/passengers` | Passenger + NOK per seat, contact phone/email |
| POST | `/public/bookings/:id/pay` | `{ provider? }` → `{ authorizationUrl, providerRef }` |
| GET | `/public/bookings/:ref/status` | Polling; triggers server verify if pending > 10 s |
| POST | `/public/manage/otp` | `{ reference, phone }` → sends OTP |
| POST | `/public/manage/verify` | `{ reference, code }` → short-lived manage token |
| GET | `/public/manage/booking` | Booking + tickets (manage token) |
| POST | `/public/manage/reschedule/quote` | `{ ticketIds[], newTripId, seats[] }` → fee + fare diff |
| POST | `/public/manage/reschedule` | Executes (may return payment URL for difference) |
| POST | `/public/manage/cancel/quote` | Refund preview per policy |
| POST | `/public/manage/cancel` | Executes; refund queued |
| POST | `/public/manage/resend` | Resend ticket |
| POST | `/auth/customer/otp`, `/auth/customer/verify` | Optional account login |
| GET | `/me/bookings` | Customer history |

### Example — create hold
```http
POST /v1/public/holds
Idempotency-Key: 0b8f…
{ "tripId": "0194…", "seats": ["3A","3B"], "adults": 2, "children": 0 }
```
```json
201
{ "bookingId": "0194…", "reference": "ES2-7K4Q9M", "expiresAt": "2027-01-05T05:10:00Z",
  "quote": { "fareTier": "PEAK", "lines": [{ "seatNo": "3A", "priceKobo": 1850000 }, { "seatNo": "3B", "priceKobo": 1850000 }],
             "subtotalKobo": 3700000, "feesKobo": 0, "totalKobo": 3700000 } }
```
```json
409
{ "error": { "code": "SEAT_UNAVAILABLE", "message": "Seat 3B was just taken.", "details": { "seats": ["3B"] }, "requestId": "req_…" } }
```

## 3. Webhooks

| Method | Path | Notes |
|---|---|---|
| POST | `/webhooks/paystack` | Verify `x-paystack-signature` (HMAC-SHA512 of raw body). Store → 200 fast → process async |
| POST | `/webhooks/flutterwave` | Verify `verif-hash` |
| POST | `/webhooks/monnify` | Verify signature |

Always return `200` once stored, even if processing later fails (processing retries internally).

## 4. Staff auth

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/staff/login` | `{ email, password, deviceId? }` → access token + refresh cookie |
| POST | `/auth/staff/refresh` | Rotate refresh |
| POST | `/auth/staff/logout` | Revoke family |
| GET | `/auth/staff/me` | Profile, roles, permissions, terminal |
| POST | `/devices/register` | Supervisor+ registers current browser for a terminal → `deviceId` |

## 5. Station

All require `X-Device-Id` and terminal scope.

| Method | Path | Permission |
|---|---|---|
| GET | `/station/departures?date=` | `station.read` |
| POST | `/station/counter-sales` | `booking.counter.create` — `{ tripId, seats[], passengers[], payment: { method, providerRef? } }` |
| GET | `/station/tickets/lookup?q=` | `gate.scan` |
| GET | `/station/trips/:id/manifest?sinceVersion=` | `gate.scan` — offline snapshot |
| POST | `/station/sync/gate-events` | `gate.scan` — `{ events: [{ clientEventId, ticketId, tripId, action, occurredAt }] }` → `{ applied[], conflicts[], manifestVersion }` |
| POST | `/station/tickets/:id/luggage` | `luggage.create` |
| POST | `/station/trips/:id/open-boarding` | `trip.dispatch` |
| PUT | `/station/trips/:id/assignment` | `trip.dispatch` — `{ vehicleId, driverId }` |
| POST | `/station/trips/:id/manifest/sign` | `trip.dispatch` |
| POST | `/station/trips/:id/depart` | `trip.dispatch` — `{ allowPendingSync?: boolean }` |
| POST | `/station/trips/:id/arrive` | `trip.arrive` (destination terminal scope) |
| POST | `/station/trips/:id/expenses` | `trip.expense.create` (multipart receipt) |
| POST | `/station/shifts/open` | `shift.manage` |
| GET | `/station/shifts/current` | `shift.manage` |
| POST | `/station/shifts/:id/close` | `shift.manage` — declared totals |
| POST | `/station/shifts/:id/approve` | `shift.approve` |

## 6. Admin

Standard REST (`GET` list, `GET :id`, `POST`, `PATCH :id`, `DELETE :id` = soft delete) for:
`/admin/states`, `/admin/terminals`, `/admin/vehicle-classes`, `/admin/seat-layouts`, `/admin/vehicles`, `/admin/drivers`, `/admin/routes`, `/admin/schedules`, `/admin/fares`, `/admin/staff`, `/admin/roles`, `/admin/devices`.

Plus:

| Method | Path | Permission |
|---|---|---|
| POST | `/admin/schedules/generate-trips` | `schedule.manage` — `{ from, to, dryRun }` |
| GET | `/admin/trips` | `trip.read` |
| POST | `/admin/trips/:id/cancel` | `trip.cancel` — `{ reason, action: "REFUND" \| "OFFER_REBOOK" }` |
| GET | `/admin/bookings`, `/admin/bookings/:ref` | `booking.read` |
| POST | `/admin/refunds` | `refund.request` |
| POST | `/admin/refunds/:id/approve` \| `/reject` | `refund.approve` |
| GET | `/admin/finance/ledger` | `ledger.read` |
| GET | `/admin/finance/sales?groupBy=terminal\|channel\|staff\|route&from&to` | `ledger.read` |
| GET | `/admin/finance/shifts` | `ledger.read` |
| GET | `/admin/finance/settlements` | `ledger.read` |
| GET | `/admin/reports/dashboard?from&to` | `report.read` |
| GET/PUT | `/admin/settings/policy` | `settings.manage` (PUT creates new version) |
| GET | `/admin/audit` | `audit.read` |
| GET | `*/export.csv` | same permission as list |

## 7. Permission keys (seed)

```
station.read, booking.counter.create, gate.scan, luggage.create,
trip.dispatch, trip.arrive, trip.expense.create, shift.manage, shift.approve,
trip.read, trip.cancel, schedule.manage, fare.manage, fleet.manage, network.manage,
booking.read, refund.request, refund.approve, ledger.read, report.read,
staff.manage, device.manage, settings.manage, audit.read
```

| Role | Permissions |
|---|---|
| TICKETING_CLERK | station.read, booking.counter.create, luggage.create, shift.manage |
| GATE_MARSHAL | station.read, gate.scan, luggage.create |
| TERMINAL_SUPERVISOR | clerk + marshal + trip.dispatch, trip.arrive, trip.expense.create, shift.approve, device.manage (own terminal) |
| OPS_MANAGER | trip.read, trip.cancel, schedule.manage, fare.manage, fleet.manage, network.manage, booking.read, refund.request, report.read |
| ACCOUNTANT | booking.read, refund.request, refund.approve, ledger.read, report.read |
| SUPER_ADMIN | all |

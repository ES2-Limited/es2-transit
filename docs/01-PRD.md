# 01 — Product Requirements Document (PRD)

| | |
|---|---|
| Product | ES2 Transit — Intercity Transport Booking & Station Operations Platform |
| Client | `[Client Company Name]` |
| Vendor | ES2 Limited |
| Owner | Head of Projects, ES2 Limited |
| Status | Draft v1.0 |
| Last updated | 2026-12-21 |

---

## 1. Problem

Intercity operators sell seats through two disconnected channels: online and the station counter. Manifests are written by hand, cash at counters is hard to reconcile, and management cannot see load factors or revenue per terminal until days later. The results are double-sold seats, revenue leakage, slow boarding and weak compliance with manifest/next-of-kin requirements.

## 2. Goal

One system where **every seat is sold from one live inventory**, every naira is traceable to a ticket and a staff member, and management sees the business in real time.

### Success metrics (measured 60 days after go-live)

| Metric | Target |
|---|---|
| Double-booked seats | **0** |
| Share of tickets sold online | Baseline + 15 pts |
| Counter ticket issue time | ≤ 60 seconds per passenger |
| Gate scan-to-result time | ≤ 2 seconds (online or offline) |
| Shift reconciliation variance flagged same day | 100% of shifts |
| Manifest generated before departure | 100% of trips |
| Unplanned downtime during operating hours | < 0.5% per month |

## 3. Users & roles

| Role | App | Core jobs |
|---|---|---|
| Passenger (guest or registered) | Web | Find a trip, pick a seat, pay, get a ticket, change or cancel |
| Ticketing clerk | Station | Sell walk-in tickets fast, take cash/POS/transfer, print/SMS tickets |
| Gate marshal | Station | Scan tickets, mark boarded / no-show, log luggage |
| Terminal supervisor | Station | Assign bus + driver, sign off manifest, mark departed/arrived, reconcile shifts, log trip incidents/expenses |
| Operations / fleet manager | Admin | Fleet, seat layouts, routes, schedules, fares, trip generation |
| Accountant | Admin | Ledger, settlements, refunds approval, reconciliation reports |
| Super admin | Admin | Everything above + staff, roles, terminals, devices, system settings, audit log |

Drivers are **not users**. They exist as records (name, phone, licence, expiry, status) assigned to trips.

## 4. Scope

### 4.1 In scope (v1)

**Passenger web (`apps/web`)**
- P-01 Trip search: origin terminal (grouped by state), destination, date, passengers (adult/child), one-way or round trip.
- P-02 Results list: departure time, vehicle class, seats left, fare, duration.
- P-03 Seat map per vehicle class layout, live availability, select N seats.
- P-04 Seat hold for 10 minutes with visible countdown.
- P-05 Passenger details per seat: full name, phone, email (lead passenger), child flag, **next-of-kin name + phone (required)**.
- P-06 Guest checkout; optional account (phone/email + OTP) to see booking history.
- P-07 Payment via configured gateway (Paystack primary; Flutterwave/Monnify via adapter): card, transfer, USSD.
- P-08 Confirmation page + QR e-ticket (PDF) via email, SMS and WhatsApp.
- P-09 Departure reminder (default T-12h and T-2h, configurable).
- P-10 Manage booking: retrieve by reference + phone; reschedule (rule-based, fare difference + fee); cancel (rule-based refund).
- P-11 Static/SEO pages: route pages ("Abuja to Lagos"), terminals, FAQ, terms, privacy.

**Station portal (`apps/station`)** — PWA on desktop, tablet or phone
- S-01 Staff login bound to a registered device and terminal.
- S-02 Counter booking: today's departures from this terminal, same live seat map as web, passenger + NOK capture, payment method (cash / card POS with RRN / bank transfer with reference), print ticket (58/80mm thermal) or send SMS.
- S-03 Gate: scan QR (camera or USB/Bluetooth scanner), search by name/phone/reference, mark Checked-in / Boarded / No-show. **Works offline** using a cached manifest.
- S-04 Luggage: tag number, weight, excess-baggage fee (charged and receipted).
- S-05 Dispatch (supervisor): assign vehicle + driver, generate manifest, sign off, mark Departed; at destination terminal mark Arrived; close trip.
- S-06 Manifest: printable + PDF export (name, seat, phone, NOK name, NOK phone, ticket ref, boarding status, vehicle plate, driver name & phone).
- S-07 Optional: SMS manifest summary to driver on dispatch.
- S-08 Shift: open shift with opening float; close shift with declared cash and POS totals; system shows variance; supervisor approves.
- S-09 Trip incidents & expenses logged by supervisor (type, amount, note, photo of receipt).

**Admin (`apps/admin`)**
- A-01 Terminals & states.
- A-02 Vehicle classes & seat-layout builder (grid editor: seat, aisle, driver, door, empty).
- A-03 Vehicles (plate, class, layout, status, maintenance due date).
- A-04 Drivers (records only; licence expiry warnings).
- A-05 Routes with intermediate stops and travel durations.
- A-06 Schedules (recurring departures by day of week) → trip generation N days ahead.
- A-07 Fares: per route + vehicle class; adult/child; peak/off-peak tiers with date ranges.
- A-08 Booking policy: hold duration, reschedule window/fee, cancellation/refund tiers, reminder times.
- A-09 Trips board: all trips by date/terminal, status, load factor; cancel trip → bulk notify + refund/rebook.
- A-10 Bookings search & detail; manual refund (accountant approval).
- A-11 Finance: ledger, daily sales by channel/terminal/staff, gateway settlement reconciliation, shift reports, refunds, expenses.
- A-12 Staff, roles, terminal assignment, device registration/revocation.
- A-13 Executive dashboard: load factor by route, revenue by terminal/vehicle, on-time departure %, channel split.
- A-14 Audit log viewer (read-only, filterable).

### 4.2 Out of scope (v1)
- Driver mobile app, live GPS tracking, ETAs.
- International / cross-border trips (data model allows it later; not built or tested in v1).
- Native passenger mobile apps (web is mobile-first and installable as a PWA).
- Integration with physical card POS terminals (we record the RRN; we do not drive the terminal).
- Loyalty/wallet, corporate accounts, dynamic (demand-based) pricing.
- Migration of historical bookings (master data import only: terminals, routes, vehicles, drivers, staff).

### 4.3 Open questions (resolve in Discovery)
1. Which gateway is primary, and are merchant accounts already active?
2. Hold duration: 10 min online confirmed? Counter holds?
3. Refund/reschedule policy tiers (by hours before departure).
4. Is NOK required for every passenger or the lead passenger only? (Default: every passenger.)
5. Do child fares apply by age band? What's the cutoff age?
6. Does the client want an SMS manifest to drivers?
7. Hosting: client cloud account, ES2-managed, or Nigerian data centre requirement?
8. Thermal printer models and scanner hardware already in use?

## 5. Key user flows

### F1 — Online booking
Search → pick trip → pick seats (hold starts) → passenger + NOK details → pay → webhook confirms → tickets issued → e-ticket sent.
**Edge cases:** hold expires before payment; payment succeeds after hold expired; payment fails; user closes tab mid-payment (status recovered via verify call + webhook).

### F2 — Counter booking
Clerk picks departure → seat map → passenger + NOK → payment method → confirm → print/SMS ticket. Target ≤ 60 s.

### F3 — Boarding
Supervisor assigns vehicle + driver → gate opens boarding → marshal scans tickets (offline OK) → luggage logged → supervisor signs off manifest → marks Departed → unscanned tickets become No-show.

### F4 — Arrival & close
Destination supervisor marks Arrived → trip Closed after incidents/expenses logged.

### F5 — Shift reconciliation
Clerk opens shift → sales accrue → closes shift with declared totals → variance computed → supervisor approves or flags.

### F6 — Trip cancellation by operator
Ops cancels trip → all passengers notified → choose rebook (next trip) or refund → refunds go to accountant queue.

## 6. Business rules

| ID | Rule |
|---|---|
| BR-01 | A seat on a trip can have at most one active ticket. Enforced in the database. |
| BR-02 | Online holds expire after `hold_minutes` (default 10). Expired holds release seats immediately. |
| BR-03 | Price is always computed by the server from the fare table at hold time and locked on the booking. |
| BR-04 | Counter sales require connectivity. Offline mode covers gate check-in only. |
| BR-05 | Every money movement creates ledger entries. Ledger entries are never edited or deleted; corrections are reversing entries. |
| BR-06 | Every staff write action is audit-logged with actor, device, terminal and before/after. |
| BR-07 | Booking closes for online sale `online_cutoff_minutes` (default 60) before departure; counter sales continue until Departed. |
| BR-08 | A ticket not boarded when the trip is marked Departed becomes No-show. |
| BR-09 | Refunds above `refund_approval_threshold` need accountant approval. |
| BR-10 | Driver with expired licence cannot be assigned to a trip. Vehicle in maintenance cannot be assigned. |
| BR-11 | All times stored in UTC, displayed in Africa/Lagos. All money stored as integer kobo. |

## 7. Acceptance criteria (release-level)

- 200 concurrent attempts on the last free seat produce exactly one ticket (load test evidence).
- Webhook replayed 5 times creates one payment and one set of tickets.
- Gate check-in works with network disabled for 30 minutes and syncs with zero data loss.
- Shift report totals equal sum of ledger entries for that shift, to the kobo.
- Each role sees only the screens and data permitted (RBAC test matrix passes).
- Lighthouse mobile ≥ 85 performance and ≥ 95 accessibility on web search and seat pages.

## 8. Release plan
See [09 — Delivery plan](09-DELIVERY-PLAN.md). Pilot at one terminal for 2 weeks before full cutover.

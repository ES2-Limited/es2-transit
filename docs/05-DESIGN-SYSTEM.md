# 05 — Design System & UI Schema

Lives in `packages/ui`. Built on Tailwind CSS 4 + shadcn/ui (Radix primitives). All three apps share it; each app can override the brand layer only.

## 1. Principles

1. **Speed over decoration at the station.** Counter and gate screens are tools used 300+ times a day. Every action reachable by keyboard; primary action always bottom-right; no confirmation dialogs except for money and irreversible actions.
2. **Mobile-first for passengers.** Most bookings will come from Android phones on 3G/4G. Design at 360 px first.
3. **Status is always visible.** Hold countdown, connectivity, sync queue, shift open/closed, trip status.
4. **Money is unmistakable.** Always `₦12,500` format, tabular numerals, never shown without currency.
5. **Accessible by default.** WCAG 2.1 AA, 4.5:1 contrast, 44×44 px targets on touch, visible focus rings.

## 2. Design tokens

Defined as CSS variables in `packages/ui/src/tokens.css`; Tailwind preset maps them. Brand values are placeholders until client brand guidelines arrive.

### 2.1 Colour

| Token | Light | Use |
|---|---|---|
| `--brand-600` | `#0F5FA6` | Primary buttons, links, selected seat |
| `--brand-50` | `#E8F1FA` | Selected backgrounds |
| `--accent-500` | `#F2A51A` | Highlights, peak fare badge |
| `--neutral-900…50` | slate scale | Text, borders, surfaces |
| `--success-600` | `#15803D` | Boarded, paid, synced |
| `--warning-600` | `#B45309` | Hold expiring, pending sync, maintenance due |
| `--danger-600` | `#B91C1C` | Errors, cancelled, variance |
| `--info-600` | `#0369A1` | Checked-in |

Dark mode: admin only (v1). Station and web are light-only; stations are often in bright daylight.

### 2.2 Seat states (shared by web + station)

| State | Fill | Border | Icon / label | Meaning |
|---|---|---|---|---|
| Available | white | `neutral-300` | seat no. | Free |
| Selected | `brand-600` | `brand-700` | ✓ + seat no. | Chosen by this user |
| Held | `neutral-200` (hatched) | `neutral-300` | lock | Held by someone else |
| Booked | `neutral-400` | none | seat no. struck | Sold |
| Blocked | `neutral-100` | dashed | — | Not for sale (crew, broken) |
| Driver / door / aisle | transparent | — | icon | Layout only |

Never rely on colour alone. Every state has a pattern or icon.

### 2.3 Typography
- Font: **Inter** (variable), fallback `system-ui`. Numbers use `font-variant-numeric: tabular-nums`.
- Scale (rem): 0.75 / 0.875 / **1 (body)** / 1.125 / 1.25 / 1.5 / 1.875 / 2.25.
- Station counter minimum body size 1.125 rem (readable at arm's length).

### 2.4 Spacing, radius, elevation
- 4 px base grid: `1=4px … 12=48px`.
- Radius: `sm 4px`, `md 8px` (default), `lg 12px` (cards), `full` (pills).
- Elevation: border-based; one shadow level for popovers/dialogs only.

### 2.5 Breakpoints
`sm 640`, `md 768` (station tablet), `lg 1024` (station desktop/admin), `xl 1280`.

## 3. Component inventory (`packages/ui`)

| Component | Notes |
|---|---|
| `Button`, `IconButton` | Variants: primary, secondary, ghost, danger. Sizes: sm, md, lg (station uses lg) |
| `Input`, `PhoneInput` (+234 E.164), `MoneyInput` (kobo in, naira display), `Select`, `Combobox` (terminal picker grouped by state), `DatePicker` (Lagos tz) | All wired to RHF + Zod |
| `SeatMap` | Renders `seat_layout.grid`; props: `layout`, `seatStates`, `maxSelectable`, `onChange`, `readonly`. Keyboard: arrows move, space toggles. ARIA grid |
| `HoldTimer` | Countdown with warning at 2:00 and expiry callback |
| `TripCard` | Departure, arrival ETA, class, seats left, fare, badges (peak, few seats) |
| `TicketCard` | Passenger, seat, trip, QR, reference — also used in print view |
| `StatusBadge` | Maps every enum (trip, booking, ticket, payment, shift) to colour + label |
| `ConnectivityPill` | Online / Offline / Syncing (n pending) — station only |
| `ScanResult` | Full-screen green (valid), amber (already boarded / wrong trip), red (invalid / cancelled) with sound + vibration |
| `DataTable` | TanStack Table; server pagination, column filters, CSV export |
| `KpiTile`, `TrendChart` | Admin dashboard (Recharts) |
| `ConfirmDialog` | Required for: refunds, trip cancel, depart with pending sync, shift close |
| `EmptyState`, `ErrorState`, `Skeleton` | Every list/page must handle all three |
| `PrintLayout` | 58 mm / 80 mm / A4 print CSS wrappers |
| `SeatLayoutEditor` | Admin grid editor (click to cycle cell type, auto-number seats) |

## 4. Screen inventory

### 4.1 Passenger web (`apps/web`)

| Route | Screen | Key elements |
|---|---|---|
| `/` | Home + search | Origin/destination combobox, date, passengers, one-way/round-trip |
| `/routes/[slug]` | SEO route page | "Abuja to Lagos" — schedules, fares from, terminals, FAQ |
| `/search` | Results | `TripCard` list, filters (time of day, class), sort |
| `/trip/[id]/seats` | Seat selection | `SeatMap`, legend, selected summary, "Continue" sticky footer |
| `/checkout/[bookingId]` | Passenger details | One block per seat: name, phone, child toggle, NOK name + phone; `HoldTimer` sticky |
| `/checkout/[bookingId]/pay` | Review & pay | Price breakdown, terms checkbox, Pay button → gateway |
| `/confirmation/[ref]` | Success / pending | Polls status; tickets, download PDF, add to WhatsApp |
| `/manage` | Find booking | Reference + phone → OTP |
| `/manage/[ref]` | Booking detail | Reschedule, cancel (shows refund amount per policy), resend ticket |
| `/account` | Optional | Booking history |
| `/terminals`, `/faq`, `/terms`, `/privacy` | Static | |

### 4.2 Station portal (`apps/station`)

Layout: top bar (terminal, staff, `ConnectivityPill`, shift status) + left nav (Counter, Gate, Dispatch, Trips, Shift).

| Route | Role | Key elements |
|---|---|---|
| `/login` | all | Email/password; device must be registered |
| `/counter` | Clerk | Today's departures list (left) → seat map (centre) → passenger form + payment (right). Shortcuts: `F2` new sale, `F4` pay cash, `F5` pay POS, `F8` print |
| `/gate` | Marshal | Trip picker → scan screen (camera or wedge input focused), `ScanResult`, counters (boarded / expected), search fallback |
| `/gate/[tripId]/luggage` | Marshal | Ticket lookup → tag no., pieces, weight, excess fee |
| `/dispatch` | Supervisor | Trips by status; assign vehicle + driver (only eligible shown) |
| `/trips/[id]` | Supervisor | Manifest preview, sign-off, Depart, Arrive, expenses/incidents |
| `/shift` | Clerk/Supervisor | Open (float), live totals, close (declared amounts), approve list for supervisors |
| `/print/ticket/[id]`, `/print/manifest/[tripId]`, `/print/shift/[id]` | — | Print layouts |

### 4.3 Admin (`apps/admin`)

| Route | Key elements |
|---|---|
| `/dashboard` | KPI tiles: today's revenue, tickets, load factor, on-time %, channel split; charts by route/terminal |
| `/network/terminals` | CRUD |
| `/fleet/classes`, `/fleet/layouts`, `/fleet/vehicles`, `/fleet/drivers` | CRUD + `SeatLayoutEditor`; licence/maintenance warnings |
| `/routes`, `/routes/[id]` | Route + stops editor |
| `/schedules` | Recurring departures; "generate trips" preview |
| `/fares` | Fare matrix (route × class × tier) with date ranges |
| `/trips` | Board with filters; trip detail; cancel trip flow |
| `/bookings` | Search by ref/phone/date; detail; manual refund request |
| `/finance/ledger`, `/finance/shifts`, `/finance/refunds`, `/finance/settlements`, `/finance/expenses` | Reports + CSV/PDF export; refund approvals |
| `/staff`, `/roles`, `/devices` | IAM |
| `/settings/policy` | Booking policy (versioned) |
| `/audit` | Read-only log viewer |

## 5. UX rules

- **Forms:** validate on blur, show errors inline under the field, keep entered data on failure. Phone inputs accept `080…`, `+234…`, `234…` and normalise.
- **Loading:** skeletons for content > 300 ms; never block the whole screen except during payment redirect.
- **Errors:** human message + reference code (`requestId`) so support can trace it.
- **Destructive / money actions:** confirm dialog that restates the amount and target ("Refund ₦12,500 to card ending 4081?").
- **Station sounds:** distinct tones for valid / warning / invalid scan; can be muted per device.
- **Print:** tickets fit 58 mm; include ticket ref, seat, route, departure, passenger name, QR, terminal phone.
- **Copy tone:** plain English, Nigerian context ("Park", "Terminal", "Next of kin").
- **Empty states** tell the user the next action ("No departures today. Ask Ops to publish schedules.").

## 6. E-ticket & manifest templates

**E-ticket (PDF, A6 / mobile)**: operator logo, booking ref, ticket ref, passenger name, seat, route (origin terminal → destination terminal), departure date & time (WAT), vehicle class, QR, boarding instructions, terminal phone, cancellation policy summary.

**Manifest (A4)**: header (operator, trip ref, route, departure, vehicle plate, driver name & phone, supervisor), table (#, seat, passenger name, phone, NOK name, NOK phone, ticket ref, status, luggage tags), footer (total boarded / no-show, signature lines, generated timestamp, manifest version).

## 7. Figma handoff (if used)
File pages: `00 Tokens`, `01 Components`, `02 Web`, `03 Station`, `04 Admin`, `05 Print`. Component names must match `packages/ui` exports exactly.

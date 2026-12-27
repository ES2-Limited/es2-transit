# 04 — Database Architecture

PostgreSQL 16, accessed **only** by `apps/api` through Prisma (`packages/db`).

## 1. Conventions

| Rule | Detail |
|---|---|
| Naming | Tables and columns `snake_case` (`booking.trip_id`); Prisma models `PascalCase` with `@@map`, fields `camelCase` with `@map` |
| Primary keys | `uuid` (UUIDv7 generated in app for time-ordering) |
| Money | `integer` kobo (`amount_kobo`). Max ticket total fits in int4 (₦21m). Ledger totals use `bigint`. |
| Time | `timestamptz`, UTC. `service_date` is `date` in Africa/Lagos |
| Soft delete | Only on master data (`deleted_at`). Never on bookings, tickets, payments, ledger, audit |
| Audit columns | `created_at`, `updated_at`, `created_by_id` (staff) where relevant |
| PII | `*_enc` (bytea, AES-256-GCM) + `*_hash` (HMAC-SHA256 for lookup) for phone/email/NOK |
| Foreign keys | Every reference has one; new ones use `onDelete: Restrict`, because Prisma's default for optional relations silently nulls the reference. Exceptions (`audit_log`, mixed-type `ref_id`, provider/client IDs) are listed with reasons in `packages/db/test/integration/guarantees.spec.ts` |
| Enums | Postgres enums via Prisma |
| Migrations | `prisma migrate` only. Raw SQL for partial indexes/triggers lives in migration files, never applied by hand |

## 2. Domain map

| Domain | Tables |
|---|---|
| IAM | `staff_user`, `role`, `role_permission`, `staff_role`, `device`, `refresh_token` |
| Network | `state`, `terminal` |
| Fleet | `vehicle_class`, `seat_layout`, `vehicle`, `driver` |
| Routing | `route`, `route_stop`, `schedule`, `trip` |
| Pricing | `fare`, `booking_policy` |
| Customers | `customer`, `otp_challenge` |
| Booking | `booking`, `ticket`, `luggage`, `gate_event` |
| Payments | `payment`, `refund`, `webhook_event` |
| Station ops | `shift`, `trip_manifest`, `trip_expense` |
| Ledger | `ledger_transaction`, `ledger_entry` |
| Platform | `outbox_event`, `notification`, `audit_log`, `setting` |

## 3. ERD (core)

```mermaid
erDiagram
  STATE ||--o{ TERMINAL : has
  TERMINAL ||--o{ ROUTE : origin
  ROUTE ||--o{ ROUTE_STOP : has
  ROUTE ||--o{ SCHEDULE : has
  ROUTE ||--o{ FARE : priced_by
  VEHICLE_CLASS ||--o{ FARE : priced_by
  VEHICLE_CLASS ||--o{ VEHICLE : groups
  SEAT_LAYOUT ||--o{ VEHICLE : uses
  SCHEDULE ||--o{ TRIP : generates
  TRIP }o--|| VEHICLE : assigned
  TRIP }o--|| DRIVER : assigned
  TRIP ||--o{ TICKET : carries
  BOOKING ||--o{ TICKET : contains
  CUSTOMER ||--o{ BOOKING : makes
  BOOKING ||--o{ PAYMENT : paid_by
  PAYMENT ||--o{ REFUND : reversed_by
  TICKET ||--o{ LUGGAGE : has
  TICKET ||--o{ GATE_EVENT : scanned
  SHIFT ||--o{ PAYMENT : collects
  STAFF_USER ||--o{ SHIFT : works
  TRIP ||--o| TRIP_MANIFEST : signed
  LEDGER_TRANSACTION ||--|{ LEDGER_ENTRY : lines
```

## 4. Prisma schema (starter)

> Lives at `packages/db/prisma/schema.prisma`. Treat as the v1 baseline; change only through migrations.

```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["postgresqlExtensions"]
}

datasource db {
  provider   = "postgresql"
  url        = env("DATABASE_URL")
  directUrl  = env("DATABASE_MIGRATION_URL")
  extensions = [citext]
}

// ───────────── Enums ─────────────
enum TripStatus {
  SCHEDULED
  BOARDING
  DEPARTED
  ARRIVED
  CLOSED
  CANCELLED
}
enum BookingStatus {
  PENDING_PAYMENT
  CONFIRMED
  RESCHEDULED
  CANCELLED
  EXPIRED
  PAID_UNFULFILLED
  REFUNDED
}
enum TicketStatus {
  ACTIVE
  CHECKED_IN
  BOARDED
  NO_SHOW
  CANCELLED
  MOVED
}
enum Channel {
  WEB
  COUNTER
}
enum PaymentMethod {
  CARD
  BANK_TRANSFER
  USSD
  CASH
  CARD_POS
}
enum PaymentStatus {
  PENDING
  SUCCEEDED
  FAILED
  REVERSED
}
enum PaymentProvider {
  PAYSTACK
  FLUTTERWAVE
  MONNIFY
  MANUAL
}
enum RefundStatus {
  REQUESTED
  APPROVED
  PROCESSING
  COMPLETED
  FAILED
  REJECTED
}
enum FareTier {
  STANDARD
  PEAK
  OFF_PEAK
}
enum ShiftStatus {
  OPEN
  CLOSED
  APPROVED
  FLAGGED
}
enum GateAction {
  CHECK_IN
  BOARD
  UNDO
  NO_SHOW
}
enum VehicleStatus {
  ACTIVE
  MAINTENANCE
  RETIRED
}
enum DriverStatus {
  ACTIVE
  SUSPENDED
  INACTIVE
}
enum LedgerAccount  {
  CASH_ON_HAND        // per terminal/shift
  POS_CLEARING
  BANK_TRANSFER_CLEARING
  GATEWAY_CLEARING    // per provider
  TICKET_REVENUE
  BAGGAGE_REVENUE
  RESCHEDULE_FEE_REVENUE
  REFUNDS_PAYABLE
  GATEWAY_FEES
  TRIP_EXPENSES
  SHIFT_VARIANCE
}
enum EntrySide {
  DEBIT
  CREDIT
}

// ───────────── IAM ─────────────
model StaffUser {
  id            String    @id @db.Uuid
  email         String    @unique @db.Citext
  fullName      String @map("full_name")
  phone         String?
  passwordHash  String @map("password_hash")
  terminalId    String?   @db.Uuid @map("terminal_id")
  isActive      Boolean   @default(true) @map("is_active")
  failedLogins  Int       @default(0) @map("failed_logins")
  lockedUntil   DateTime? @db.Timestamptz @map("locked_until")
  lastLoginAt   DateTime? @db.Timestamptz @map("last_login_at")
  createdAt     DateTime  @default(now()) @db.Timestamptz @map("created_at")
  updatedAt     DateTime  @updatedAt @db.Timestamptz @map("updated_at")
  terminal      Terminal? @relation(fields: [terminalId], references: [id])
  roles         StaffRole[]
  shifts        Shift[]
  devices Device[]
  refreshTokens RefreshToken[]
  bookings Booking[]
  luggage Luggage[]
  gateEvents GateEvent[]
  payments Payment[]
  requestedRefunds Refund[] @relation("RefundRequestedBy")
  approvedRefunds Refund[] @relation("RefundApprovedBy")
  approvedShifts Shift[] @relation("ShiftApprovedBy")
  tripManifests TripManifest[]
  tripExpenses TripExpense[]
  ledgerTransactions LedgerTransaction[]
  @@map("staff_user")
}

model Role {
  id          String           @id @db.Uuid
  key         String           @unique   // SUPER_ADMIN, TICKETING_CLERK...
  name        String
  isSystem    Boolean          @default(false) @map("is_system")
  permissions RolePermission[]
  staff       StaffRole[]
  @@map("role")
}

model RolePermission {
  roleId     String @db.Uuid @map("role_id")
  permission String          // e.g. "trip.dispatch" — keys defined in packages/contracts
  role       Role   @relation(fields: [roleId], references: [id], onDelete: Cascade)
  @@id([roleId, permission])
  @@map("role_permission")
}

model StaffRole {
  staffId String    @db.Uuid @map("staff_id")
  roleId  String    @db.Uuid @map("role_id")
  staff   StaffUser @relation(fields: [staffId], references: [id], onDelete: Cascade)
  role    Role      @relation(fields: [roleId], references: [id])
  @@id([staffId, roleId])
  @@map("staff_role")
}

model Device {
  id           String    @id @db.Uuid
  terminalId   String    @db.Uuid @map("terminal_id")
  label        String                 // "Lagos Jibowu Counter 2"
  registeredBy String    @db.Uuid @map("registered_by")
  registeredAt DateTime  @default(now()) @db.Timestamptz @map("registered_at")
  lastSeenAt   DateTime? @db.Timestamptz @map("last_seen_at")
  revokedAt    DateTime? @db.Timestamptz @map("revoked_at")
  terminal     Terminal  @relation(fields: [terminalId], references: [id])
  registeredByStaff StaffUser @relation(fields: [registeredBy], references: [id], onDelete: Restrict)
  refreshTokens RefreshToken[]
  gateEvents GateEvent[]
  shifts Shift[]
  @@map("device")
}

model RefreshToken {
  id         String    @id @db.Uuid
  staffId    String    @db.Uuid @map("staff_id")
  deviceId   String?   @db.Uuid @map("device_id")
  tokenHash  String    @unique @map("token_hash")
  familyId   String    @db.Uuid @map("family_id") // rotation reuse detection
  expiresAt  DateTime  @db.Timestamptz @map("expires_at")
  revokedAt  DateTime? @db.Timestamptz @map("revoked_at")
  createdAt  DateTime  @default(now()) @db.Timestamptz @map("created_at")
  staff StaffUser @relation(fields: [staffId], references: [id], onDelete: Restrict)
  device Device? @relation(fields: [deviceId], references: [id], onDelete: Restrict)
  @@index([staffId])
  @@map("refresh_token")
}

// ───────────── Network ─────────────
model State {
  id        String     @id @db.Uuid
  name      String     @unique
  code      String     @unique          // "LA", "FC"
  terminals Terminal[]
  @@map("state")
}

model Terminal {
  id        String    @id @db.Uuid
  stateId   String    @db.Uuid @map("state_id")
  code      String    @unique            // "LOS-JBW"
  name      String
  address   String
  phone     String?
  isActive  Boolean   @default(true) @map("is_active")
  deletedAt DateTime? @db.Timestamptz @map("deleted_at")
  state     State     @relation(fields: [stateId], references: [id])
  devices   Device[]
  staff     StaffUser[]
  originRoutes      Route[] @relation("RouteOrigin")
  destinationRoutes Route[] @relation("RouteDestination")
  vehicles Vehicle[]
  drivers Driver[]
  routeStops RouteStop[]
  bookings Booking[]
  payments Payment[]
  shifts Shift[]
  ledgerTransactions LedgerTransaction[]
  @@map("terminal")
}

// ───────────── Fleet ─────────────
model VehicleClass {
  id        String    @id @db.Uuid
  key       String    @unique            // "MINIBUS_14", "EXEC_SHUTTLE", "LUXURY_COACH"
  name      String
  vehicles  Vehicle[]
  fares     Fare[]
  seatLayouts SeatLayout[]
  schedules Schedule[]
  trips Trip[]
  @@map("vehicle_class")
}

/// grid JSON: { rows, cols, cells: [{r,c,type:"SEAT"|"AISLE"|"DRIVER"|"DOOR"|"EMPTY", seatNo?}] }
model SeatLayout {
  id          String    @id @db.Uuid
  name        String
  vehicleClassId String @db.Uuid @map("vehicle_class_id")
  capacity    Int
  grid        Json
  version     Int       @default(1)
  isActive    Boolean   @default(true) @map("is_active")
  vehicles    Vehicle[]
  vehicleClass VehicleClass @relation(fields: [vehicleClassId], references: [id], onDelete: Restrict)
  trips Trip[]
  @@map("seat_layout")
}

model Vehicle {
  id             String        @id @db.Uuid
  plateNumber    String        @unique @map("plate_number")
  fleetNumber    String?       @unique @map("fleet_number")
  vehicleClassId String        @db.Uuid @map("vehicle_class_id")
  seatLayoutId   String        @db.Uuid @map("seat_layout_id")
  status         VehicleStatus @default(ACTIVE)
  maintenanceDue DateTime?     @db.Date @map("maintenance_due")
  homeTerminalId String?       @db.Uuid @map("home_terminal_id")
  deletedAt      DateTime?     @db.Timestamptz @map("deleted_at")
  vehicleClass   VehicleClass  @relation(fields: [vehicleClassId], references: [id])
  seatLayout     SeatLayout    @relation(fields: [seatLayoutId], references: [id])
  trips          Trip[]
  homeTerminal Terminal? @relation(fields: [homeTerminalId], references: [id], onDelete: Restrict)
  @@map("vehicle")
}

model Driver {
  id             String       @id @db.Uuid
  fullName       String @map("full_name")
  phone          String
  licenceNumber  String       @unique @map("licence_number")
  licenceExpiry  DateTime     @db.Date @map("licence_expiry")
  status         DriverStatus @default(ACTIVE)
  homeTerminalId String?      @db.Uuid @map("home_terminal_id")
  deletedAt      DateTime?    @db.Timestamptz @map("deleted_at")
  trips          Trip[]
  homeTerminal Terminal? @relation(fields: [homeTerminalId], references: [id], onDelete: Restrict)
  @@map("driver")
}

// ───────────── Routing ─────────────
model Route {
  id                    String      @id @db.Uuid
  code                  String      @unique          // "ABJ-LOS"
  originTerminalId      String      @db.Uuid @map("origin_terminal_id")
  destinationTerminalId String      @db.Uuid @map("destination_terminal_id")
  durationMinutes       Int @map("duration_minutes")
  isActive              Boolean     @default(true) @map("is_active")
  origin                Terminal    @relation("RouteOrigin", fields: [originTerminalId], references: [id])
  destination           Terminal    @relation("RouteDestination", fields: [destinationTerminalId], references: [id])
  stops                 RouteStop[]
  schedules             Schedule[]
  fares                 Fare[]
  trips                 Trip[]
  @@map("route")
}

model RouteStop {
  id            String @id @db.Uuid
  routeId       String @db.Uuid @map("route_id")
  terminalId    String @db.Uuid @map("terminal_id")
  sequence      Int
  offsetMinutes Int @map("offset_minutes") // minutes after origin departure
  route         Route  @relation(fields: [routeId], references: [id], onDelete: Cascade)
  terminal Terminal @relation(fields: [terminalId], references: [id], onDelete: Restrict)
  @@unique([routeId, sequence])
  @@map("route_stop")
}

model Schedule {
  id             String   @id @db.Uuid
  routeId        String   @db.Uuid @map("route_id")
  vehicleClassId String   @db.Uuid @map("vehicle_class_id")
  departureTime  String @map("departure_time") // "06:30" local Lagos
  daysOfWeek     Int[] @map("days_of_week") // 1=Mon..7=Sun
  validFrom      DateTime @db.Date @map("valid_from")
  validTo        DateTime? @db.Date @map("valid_to")
  isActive       Boolean  @default(true) @map("is_active")
  route          Route    @relation(fields: [routeId], references: [id])
  trips          Trip[]
  vehicleClass VehicleClass @relation(fields: [vehicleClassId], references: [id], onDelete: Restrict)
  @@map("schedule")
}

model Trip {
  id               String     @id @db.Uuid
  reference        String     @unique                 // "T-ABJLOS-20270105-0630"
  routeId          String     @db.Uuid @map("route_id")
  scheduleId       String?    @db.Uuid @map("schedule_id")
  vehicleClassId   String     @db.Uuid @map("vehicle_class_id")
  seatLayoutId     String     @db.Uuid @map("seat_layout_id") // frozen at generation
  serviceDate      DateTime   @db.Date @map("service_date")
  departureAt      DateTime   @db.Timestamptz @map("departure_at")
  arrivalEta       DateTime   @db.Timestamptz @map("arrival_eta")
  vehicleId        String?    @db.Uuid @map("vehicle_id")
  driverId         String?    @db.Uuid @map("driver_id")
  status           TripStatus @default(SCHEDULED)
  capacity         Int
  boardingOpenedAt DateTime?  @db.Timestamptz @map("boarding_opened_at")
  departedAt       DateTime?  @db.Timestamptz @map("departed_at")
  arrivedAt        DateTime?  @db.Timestamptz @map("arrived_at")
  cancelledAt      DateTime?  @db.Timestamptz @map("cancelled_at")
  cancelReason     String? @map("cancel_reason")
  manifestVersion  Int        @default(0) @map("manifest_version")
  route            Route      @relation(fields: [routeId], references: [id])
  schedule         Schedule?  @relation(fields: [scheduleId], references: [id])
  vehicle          Vehicle?   @relation(fields: [vehicleId], references: [id])
  driver           Driver?    @relation(fields: [driverId], references: [id])
  tickets          Ticket[]
  manifest         TripManifest?
  expenses         TripExpense[]
  vehicleClass VehicleClass @relation(fields: [vehicleClassId], references: [id], onDelete: Restrict)
  seatLayout SeatLayout @relation(fields: [seatLayoutId], references: [id], onDelete: Restrict)
  bookings Booking[]
  gateEvents GateEvent[]
  @@unique([scheduleId, serviceDate])
  @@index([routeId, serviceDate, status])
  @@index([departureAt])
  @@map("trip")
}

// ───────────── Pricing ─────────────
model Fare {
  id             String   @id @db.Uuid
  routeId        String   @db.Uuid @map("route_id")
  vehicleClassId String   @db.Uuid @map("vehicle_class_id")
  tier           FareTier @default(STANDARD)
  adultKobo      Int @map("adult_kobo")
  childKobo      Int @map("child_kobo")
  validFrom      DateTime @db.Date @map("valid_from")
  validTo        DateTime? @db.Date @map("valid_to")
  route          Route        @relation(fields: [routeId], references: [id])
  vehicleClass   VehicleClass @relation(fields: [vehicleClassId], references: [id])
  @@index([routeId, vehicleClassId, validFrom])
  @@map("fare")
}

/// Single active row; versioned for history
model BookingPolicy {
  id                       String   @id @db.Uuid
  version                  Int      @unique
  holdMinutes              Int      @default(10) @map("hold_minutes")
  onlineCutoffMinutes      Int      @default(60) @map("online_cutoff_minutes")
  rescheduleMinHours       Int      @default(12) @map("reschedule_min_hours")
  rescheduleFeeKobo        Int      @default(0) @map("reschedule_fee_kobo")
  refundTiers              Json @map("refund_tiers") // [{minHoursBefore:24, percent:90}, ...]
  refundApprovalThresholdKobo Int   @default(5000000) @map("refund_approval_threshold_kobo")
  childMaxAge              Int      @default(11) @map("child_max_age")
  reminderOffsetsMinutes   Int[] @map("reminder_offsets_minutes") // [720, 120]
  effectiveFrom            DateTime @db.Timestamptz @map("effective_from")
  bookings Booking[]
  @@map("booking_policy")
}

// ───────────── Customers ─────────────
model Customer {
  id          String    @id @db.Uuid
  phoneHash   String    @unique @map("phone_hash")
  phoneEnc    Bytes @map("phone_enc")
  emailHash   String?   @unique @map("email_hash")
  emailEnc    Bytes? @map("email_enc")
  fullName    String? @map("full_name")
  createdAt   DateTime  @default(now()) @db.Timestamptz @map("created_at")
  bookings    Booking[]
  @@map("customer")
}

model OtpChallenge {
  id          String   @id @db.Uuid
  targetHash  String @map("target_hash")
  codeHash    String @map("code_hash")
  attempts    Int      @default(0)
  expiresAt   DateTime @db.Timestamptz @map("expires_at")
  consumedAt  DateTime? @db.Timestamptz @map("consumed_at")
  @@index([targetHash])
  @@map("otp_challenge")
}

// ───────────── Booking ─────────────
model Booking {
  id                String        @id @db.Uuid
  reference         String        @unique                 // "ES2-7K4Q9M"
  channel           Channel
  status            BookingStatus
  tripId            String        @db.Uuid @map("trip_id")
  customerId        String?       @db.Uuid @map("customer_id")
  contactPhoneHash  String @map("contact_phone_hash")
  contactPhoneEnc   Bytes @map("contact_phone_enc")
  contactEmailEnc   Bytes? @map("contact_email_enc")
  heldSeats         String[] @map("held_seats") // seat numbers held at checkout
  holdId            String?       @db.Uuid @map("hold_id")
  holdExpiresAt     DateTime?     @db.Timestamptz @map("hold_expires_at")
  fareTier          FareTier @map("fare_tier")
  subtotalKobo      Int @map("subtotal_kobo")
  feesKobo          Int           @default(0) @map("fees_kobo")
  totalKobo         Int @map("total_kobo")
  policyVersion     Int @map("policy_version")
  terminalId        String?       @db.Uuid @map("terminal_id") // counter sales
  shiftId           String?       @db.Uuid @map("shift_id")
  createdByStaffId  String?       @db.Uuid @map("created_by_staff_id")
  rescheduledFromId String?       @db.Uuid @map("rescheduled_from_id")
  confirmedAt       DateTime?     @db.Timestamptz @map("confirmed_at")
  cancelledAt       DateTime?     @db.Timestamptz @map("cancelled_at")
  createdAt         DateTime      @default(now()) @db.Timestamptz @map("created_at")
  updatedAt         DateTime      @updatedAt @db.Timestamptz @map("updated_at")
  customer          Customer?     @relation(fields: [customerId], references: [id])
  tickets           Ticket[]
  payments          Payment[]
  trip Trip @relation(fields: [tripId], references: [id], onDelete: Restrict)
  policy BookingPolicy @relation(fields: [policyVersion], references: [version], onDelete: Restrict)
  terminal Terminal? @relation(fields: [terminalId], references: [id], onDelete: Restrict)
  shift Shift? @relation(fields: [shiftId], references: [id], onDelete: Restrict)
  createdByStaff StaffUser? @relation(fields: [createdByStaffId], references: [id], onDelete: Restrict)
  rescheduledFrom Booking? @relation("BookingRescheduledFrom", fields: [rescheduledFromId], references: [id], onDelete: Restrict)
  rescheduledTo Booking[] @relation("BookingRescheduledFrom")
  @@index([tripId, status])
  @@index([contactPhoneHash])
  @@index([status, holdExpiresAt])
  @@map("booking")
}

model Ticket {
  id             String       @id @db.Uuid
  reference      String       @unique                     // printed on ticket
  bookingId      String       @db.Uuid @map("booking_id")
  tripId         String       @db.Uuid @map("trip_id")
  seatNo         String @map("seat_no")
  status         TicketStatus @default(ACTIVE)
  isChild        Boolean      @default(false) @map("is_child")
  priceKobo      Int @map("price_kobo")
  passengerName  String @map("passenger_name")
  phoneEnc       Bytes @map("phone_enc")
  phoneHash      String @map("phone_hash")
  phoneLast4     String @map("phone_last4")
  nokNameEnc     Bytes @map("nok_name_enc")
  nokPhoneEnc    Bytes @map("nok_phone_enc")
  qrTokenId      String       @unique @map("qr_token_id") // jti inside signed QR
  checkedInAt    DateTime?    @db.Timestamptz @map("checked_in_at")
  boardedAt      DateTime?    @db.Timestamptz @map("boarded_at")
  movedToId      String?      @db.Uuid @map("moved_to_id")
  createdAt      DateTime     @default(now()) @db.Timestamptz @map("created_at")
  updatedAt      DateTime     @updatedAt @db.Timestamptz @map("updated_at")
  booking        Booking      @relation(fields: [bookingId], references: [id])
  trip           Trip         @relation(fields: [tripId], references: [id])
  luggage        Luggage[]
  gateEvents     GateEvent[]
  movedTo Ticket? @relation("TicketMovedTo", fields: [movedToId], references: [id], onDelete: Restrict)
  movedFrom Ticket[] @relation("TicketMovedTo")
  @@index([tripId, status])
  @@index([phoneHash])
  @@map("ticket")
  // PARTIAL UNIQUE INDEX (raw SQL in migration):
  // CREATE UNIQUE INDEX ticket_one_active_per_seat
  //   ON ticket (trip_id, seat_no)
  //   WHERE status IN ('ACTIVE','CHECKED_IN','BOARDED');
}

model Luggage {
  id           String   @id @db.Uuid
  ticketId     String   @db.Uuid @map("ticket_id")
  tagNumber    String   @unique @map("tag_number")
  pieces       Int      @default(1)
  weightKg     Decimal? @db.Decimal(6, 2) @map("weight_kg")
  excessFeeKobo Int     @default(0) @map("excess_fee_kobo")
  paymentId    String?  @db.Uuid @map("payment_id")
  recordedById String   @db.Uuid @map("recorded_by_id")
  createdAt    DateTime @default(now()) @db.Timestamptz @map("created_at")
  ticket       Ticket   @relation(fields: [ticketId], references: [id])
  payment Payment? @relation(fields: [paymentId], references: [id], onDelete: Restrict)
  recordedBy StaffUser @relation(fields: [recordedById], references: [id], onDelete: Restrict)
  @@map("luggage")
}

model GateEvent {
  id            String     @id @db.Uuid
  clientEventId String     @unique @db.Uuid @map("client_event_id") // idempotency for offline sync
  ticketId      String     @db.Uuid @map("ticket_id")
  tripId        String     @db.Uuid @map("trip_id")
  action        GateAction
  deviceId      String     @db.Uuid @map("device_id")
  staffId       String     @db.Uuid @map("staff_id")
  occurredAt    DateTime   @db.Timestamptz @map("occurred_at") // device clock
  receivedAt    DateTime   @default(now()) @db.Timestamptz @map("received_at")
  wasOffline    Boolean    @default(false) @map("was_offline")
  conflict      String?                                    // e.g. "TICKET_CANCELLED"
  ticket        Ticket     @relation(fields: [ticketId], references: [id])
  trip Trip @relation(fields: [tripId], references: [id], onDelete: Restrict)
  device Device @relation(fields: [deviceId], references: [id], onDelete: Restrict)
  staff StaffUser @relation(fields: [staffId], references: [id], onDelete: Restrict)
  @@index([tripId])
  @@map("gate_event")
}

// ───────────── Payments ─────────────
model Payment {
  id            String          @id @db.Uuid
  bookingId     String?         @db.Uuid @map("booking_id")
  provider      PaymentProvider
  method        PaymentMethod
  status        PaymentStatus   @default(PENDING)
  amountKobo    Int @map("amount_kobo")
  feeKobo       Int             @default(0) @map("fee_kobo")
  providerRef   String? @map("provider_ref") // gateway reference / RRN / transfer ref
  idempotencyKey String         @unique @map("idempotency_key")
  shiftId       String?         @db.Uuid @map("shift_id")
  terminalId    String?         @db.Uuid @map("terminal_id")
  receivedById  String?         @db.Uuid @map("received_by_id")
  purpose       String          @default("TICKET")       // TICKET | BAGGAGE | RESCHEDULE_FEE
  paidAt        DateTime?       @db.Timestamptz @map("paid_at")
  createdAt     DateTime        @default(now()) @db.Timestamptz @map("created_at")
  booking       Booking?        @relation(fields: [bookingId], references: [id])
  shift         Shift?          @relation(fields: [shiftId], references: [id])
  refunds       Refund[]
  luggage Luggage[]
  terminal Terminal? @relation(fields: [terminalId], references: [id], onDelete: Restrict)
  receivedBy StaffUser? @relation(fields: [receivedById], references: [id], onDelete: Restrict)
  @@unique([provider, providerRef])
  @@index([status, createdAt])
  @@map("payment")
}

model Refund {
  id            String       @id @db.Uuid
  paymentId     String       @db.Uuid @map("payment_id")
  amountKobo    Int @map("amount_kobo")
  reason        String
  status        RefundStatus @default(REQUESTED)
  requestedById String?      @db.Uuid @map("requested_by_id")
  approvedById  String?      @db.Uuid @map("approved_by_id")
  providerRef   String? @map("provider_ref")
  createdAt     DateTime     @default(now()) @db.Timestamptz @map("created_at")
  completedAt   DateTime?    @db.Timestamptz @map("completed_at")
  payment       Payment      @relation(fields: [paymentId], references: [id])
  requestedBy StaffUser? @relation("RefundRequestedBy", fields: [requestedById], references: [id], onDelete: Restrict)
  approvedBy StaffUser? @relation("RefundApprovedBy", fields: [approvedById], references: [id], onDelete: Restrict)
  @@map("refund")
}

model WebhookEvent {
  id          String          @id @db.Uuid
  provider    PaymentProvider
  eventId     String @map("event_id") // provider event id or hash of payload
  eventType   String @map("event_type")
  payload     Json
  signatureOk Boolean @map("signature_ok")
  processedAt DateTime?       @db.Timestamptz @map("processed_at")
  error       String?
  receivedAt  DateTime        @default(now()) @db.Timestamptz @map("received_at")
  @@unique([provider, eventId])
  @@map("webhook_event")
}

// ───────────── Station ops ─────────────
model Shift {
  id                 String      @id @db.Uuid
  terminalId         String      @db.Uuid @map("terminal_id")
  staffId            String      @db.Uuid @map("staff_id")
  deviceId           String      @db.Uuid @map("device_id")
  status             ShiftStatus @default(OPEN)
  openingFloatKobo   Int         @default(0) @map("opening_float_kobo")
  declaredCashKobo   Int? @map("declared_cash_kobo")
  declaredPosKobo    Int? @map("declared_pos_kobo")
  declaredTransferKobo Int? @map("declared_transfer_kobo")
  systemCashKobo     Int? @map("system_cash_kobo")
  systemPosKobo      Int? @map("system_pos_kobo")
  systemTransferKobo Int? @map("system_transfer_kobo")
  varianceKobo       Int? @map("variance_kobo")
  openedAt           DateTime    @default(now()) @db.Timestamptz @map("opened_at")
  closedAt           DateTime?   @db.Timestamptz @map("closed_at")
  approvedById       String?     @db.Uuid @map("approved_by_id")
  approvedAt         DateTime?   @db.Timestamptz @map("approved_at")
  note               String?
  staff              StaffUser   @relation(fields: [staffId], references: [id])
  payments           Payment[]
  bookings Booking[]
  terminal Terminal @relation(fields: [terminalId], references: [id], onDelete: Restrict)
  device Device @relation(fields: [deviceId], references: [id], onDelete: Restrict)
  approvedBy StaffUser? @relation("ShiftApprovedBy", fields: [approvedById], references: [id], onDelete: Restrict)
  ledgerTransactions LedgerTransaction[]
  @@index([terminalId, openedAt])
  @@map("shift")
  // PARTIAL UNIQUE: one OPEN shift per staff
  // CREATE UNIQUE INDEX shift_one_open_per_staff ON shift (staff_id) WHERE status = 'OPEN';
}

model TripManifest {
  id           String   @id @db.Uuid
  tripId       String   @unique @db.Uuid @map("trip_id")
  version      Int
  signedById   String   @db.Uuid @map("signed_by_id")
  signedAt     DateTime @db.Timestamptz @map("signed_at")
  pdfKey       String @map("pdf_key") // object storage key
  snapshot     Json                                        // frozen passenger list at sign-off
  trip         Trip     @relation(fields: [tripId], references: [id])
  signedBy StaffUser @relation(fields: [signedById], references: [id], onDelete: Restrict)
  @@map("trip_manifest")
}

model TripExpense {
  id           String   @id @db.Uuid
  tripId       String   @db.Uuid @map("trip_id")
  category     String                                      // FUEL | TOLL | LEVY | REPAIR | INCIDENT
  amountKobo   Int      @default(0) @map("amount_kobo")
  note         String?
  receiptKey   String? @map("receipt_key")
  recordedById String   @db.Uuid @map("recorded_by_id")
  createdAt    DateTime @default(now()) @db.Timestamptz @map("created_at")
  trip         Trip     @relation(fields: [tripId], references: [id])
  recordedBy StaffUser @relation(fields: [recordedById], references: [id], onDelete: Restrict)
  @@map("trip_expense")
}

// ───────────── Ledger (append-only) ─────────────
model LedgerTransaction {
  id          String        @id @db.Uuid
  occurredAt  DateTime      @default(now()) @db.Timestamptz @map("occurred_at")
  kind        String                                       // SALE | REFUND | BAGGAGE | EXPENSE | VARIANCE | REVERSAL
  refType     String @map("ref_type") // booking | payment | refund | shift | trip_expense
  refId       String        @db.Uuid @map("ref_id")
  terminalId  String?       @db.Uuid @map("terminal_id")
  shiftId     String?       @db.Uuid @map("shift_id")
  createdById String?       @db.Uuid @map("created_by_id")
  reversesId  String?       @db.Uuid @map("reverses_id")
  memo        String?
  entries     LedgerEntry[]
  terminal Terminal? @relation(fields: [terminalId], references: [id], onDelete: Restrict)
  shift Shift? @relation(fields: [shiftId], references: [id], onDelete: Restrict)
  createdBy StaffUser? @relation(fields: [createdById], references: [id], onDelete: Restrict)
  reverses LedgerTransaction? @relation("LedgerTransactionReverses", fields: [reversesId], references: [id], onDelete: Restrict)
  reversedBy LedgerTransaction[] @relation("LedgerTransactionReverses")
  @@index([refType, refId])
  @@index([terminalId, occurredAt])
  @@map("ledger_transaction")
}

model LedgerEntry {
  id            String            @id @db.Uuid
  transactionId String            @db.Uuid @map("transaction_id")
  account       LedgerAccount
  side          EntrySide
  amountKobo    BigInt @map("amount_kobo")
  provider      PaymentProvider?
  transaction   LedgerTransaction @relation(fields: [transactionId], references: [id])
  @@index([account])
  @@map("ledger_entry")
}

// ───────────── Platform ─────────────
model OutboxEvent {
  id          String    @id @db.Uuid
  type        String                                       // BookingConfirmed, TripCancelled...
  aggregateId String    @db.Uuid @map("aggregate_id")
  payload     Json
  createdAt   DateTime  @default(now()) @db.Timestamptz @map("created_at")
  publishedAt DateTime? @db.Timestamptz @map("published_at")
  attempts    Int       @default(0)
  @@index([publishedAt, createdAt])
  @@map("outbox_event")
}

model Notification {
  id          String    @id @db.Uuid
  channel     String                                       // SMS | EMAIL | WHATSAPP
  template    String
  toHash      String @map("to_hash")
  refType     String @map("ref_type")
  refId       String    @db.Uuid @map("ref_id")
  status      String                                       // QUEUED | SENT | FAILED
  providerRef String? @map("provider_ref")
  error       String?
  createdAt   DateTime  @default(now()) @db.Timestamptz @map("created_at")
  sentAt      DateTime? @db.Timestamptz @map("sent_at")
  @@index([refType, refId])
  @@map("notification")
}

model AuditLog {
  id         String   @id @db.Uuid
  at         DateTime @default(now()) @db.Timestamptz
  actorType  String @map("actor_type") // STAFF | SYSTEM | CUSTOMER
  actorId    String?  @db.Uuid @map("actor_id")
  deviceId   String?  @db.Uuid @map("device_id")
  terminalId String?  @db.Uuid @map("terminal_id")
  action     String                                        // "trip.dispatch", "fare.update"
  entity     String
  entityId   String? @map("entity_id")
  before     Json?
  after      Json?
  ip         String?
  requestId  String? @map("request_id")
  @@index([entity, entityId])
  @@index([actorId, at])
  @@map("audit_log")
}

model Setting {
  key       String   @id
  value     Json
  updatedAt DateTime @updatedAt @db.Timestamptz @map("updated_at")
  @@map("setting")
}
```

## 5. Raw SQL that must ship in migrations

Create the migration with `--create-only`, add the SQL to the file, then apply it. Never append SQL to a migration that has already been applied.

```sql
-- 1. One active ticket per seat per trip (BR-01) — the real double-booking guard
CREATE UNIQUE INDEX ticket_one_active_per_seat
  ON ticket (trip_id, seat_no)
  WHERE status IN ('ACTIVE','CHECKED_IN','BOARDED');

-- 2. One open shift per staff member
CREATE UNIQUE INDEX shift_one_open_per_staff
  ON shift (staff_id) WHERE status = 'OPEN';

-- 3. Append-only tables (BR-05, BR-06)
CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END; $$ LANGUAGE plpgsql;

CREATE TRIGGER ledger_tx_immutable    BEFORE UPDATE OR DELETE ON ledger_transaction FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER ledger_entry_immutable BEFORE UPDATE OR DELETE ON ledger_entry       FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER audit_log_immutable    BEFORE UPDATE OR DELETE ON audit_log          FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER gate_event_immutable   BEFORE UPDATE OR DELETE ON gate_event         FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- 4. Ledger transactions must balance (checked at commit)
CREATE OR REPLACE FUNCTION assert_balanced() RETURNS trigger AS $$
DECLARE d bigint; c bigint;
BEGIN
  SELECT COALESCE(SUM(amount_kobo) FILTER (WHERE side='DEBIT'),0),
         COALESCE(SUM(amount_kobo) FILTER (WHERE side='CREDIT'),0)
    INTO d, c FROM ledger_entry WHERE transaction_id = NEW.transaction_id;
  IF d <> c THEN RAISE EXCEPTION 'ledger transaction % unbalanced (% vs %)', NEW.transaction_id, d, c; END IF;
  RETURN NULL;
END; $$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER ledger_balanced
  AFTER INSERT ON ledger_entry DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION assert_balanced();

-- 5. Money sanity
ALTER TABLE booking ADD CONSTRAINT booking_total_nonneg CHECK (total_kobo >= 0);
ALTER TABLE payment ADD CONSTRAINT payment_amount_pos  CHECK (amount_kobo > 0);
ALTER TABLE ledger_entry ADD CONSTRAINT entry_amount_pos CHECK (amount_kobo > 0);
```

The app DB role (`app_rw`) must **not** own these tables, so it cannot drop the triggers. Migrations run as `app_owner`.

## 6. Ledger posting recipes

| Event | Debit | Credit |
|---|---|---|
| Online ticket paid | `GATEWAY_CLEARING` (provider) | `TICKET_REVENUE` |
| Gateway fee recognised | `GATEWAY_FEES` | `GATEWAY_CLEARING` |
| Counter cash sale | `CASH_ON_HAND` (shift) | `TICKET_REVENUE` |
| Counter POS sale | `POS_CLEARING` | `TICKET_REVENUE` |
| Counter transfer sale | `BANK_TRANSFER_CLEARING` | `TICKET_REVENUE` |
| Excess baggage (cash) | `CASH_ON_HAND` | `BAGGAGE_REVENUE` |
| Refund approved | `TICKET_REVENUE` | `REFUNDS_PAYABLE` |
| Refund paid out | `REFUNDS_PAYABLE` | `GATEWAY_CLEARING` / `CASH_ON_HAND` |
| Trip expense | `TRIP_EXPENSES` | `CASH_ON_HAND` |
| Shift short ₦X | `SHIFT_VARIANCE` | `CASH_ON_HAND` |
| Shift over ₦X | `CASH_ON_HAND` | `SHIFT_VARIANCE` |

Shift system totals = sum of `CASH_ON_HAND` / `POS_CLEARING` / `BANK_TRANSFER_CLEARING` debits minus credits for `shift_id`.

## 7. Redis keyspace

| Key | Type | TTL | Purpose |
|---|---|---|---|
| `hold:{tripId}:{seatNo}` | string = holdId | hold window | Seat hold |
| `holds:{tripId}` | set of seatNo | hold window + 60 s | Fast availability read |
| `avail:{tripId}` | json | 2 s | Availability cache |
| `rl:{scope}:{id}` | counter | window | Rate limiting |
| `bull:*` | BullMQ | — | Queues |

Redis is **not** a source of truth. Losing Redis can at worst release a hold early; the DB unique index still prevents double booking.

## 8. Indexing & performance notes
- Trip search: `trip(route_id, service_date, status)`; route lookup by `(origin_terminal_id, destination_terminal_id)` — add index.
- Availability: `ticket(trip_id, status)`.
- Finance reports: `ledger_transaction(terminal_id, occurred_at)`; nightly materialised aggregates in `reporting` module.
- Partition `audit_log` and `gate_event` by month once > 10M rows (not needed at launch).

## 9. Seed data
`packages/db/prisma/seed.ts` creates: 36 states + FCT, sample terminals, 3 vehicle classes with layouts (14-seat minibus, 18-seat executive shuttle, 49-seat luxury coach), default roles & permissions, one super admin from env, default booking policy.

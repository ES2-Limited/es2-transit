# 04 — Database Architecture

PostgreSQL 16, accessed **only** by `apps/api` through Prisma (`packages/db`).

## 1. Conventions

| Rule | Detail |
|---|---|
| Naming | Tables `snake_case` singular (`booking`, `ticket`); Prisma models `PascalCase` with `@@map` |
| Primary keys | `uuid` (UUIDv7 generated in app for time-ordering) |
| Money | `integer` kobo (`amount_kobo`). Max ticket total fits in int4 (₦21m). Ledger totals use `bigint`. |
| Time | `timestamptz`, UTC. `service_date` is `date` in Africa/Lagos |
| Soft delete | Only on master data (`deleted_at`). Never on bookings, tickets, payments, ledger, audit |
| Audit columns | `created_at`, `updated_at`, `created_by_id` (staff) where relevant |
| PII | `*_enc` (bytea, AES-256-GCM) + `*_hash` (HMAC-SHA256 for lookup) for phone/email/NOK |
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
  fullName      String
  phone         String?
  passwordHash  String
  terminalId    String?   @db.Uuid
  isActive      Boolean   @default(true)
  failedLogins  Int       @default(0)
  lockedUntil   DateTime? @db.Timestamptz
  lastLoginAt   DateTime? @db.Timestamptz
  createdAt     DateTime  @default(now()) @db.Timestamptz
  updatedAt     DateTime  @updatedAt @db.Timestamptz
  terminal      Terminal? @relation(fields: [terminalId], references: [id])
  roles         StaffRole[]
  shifts        Shift[]
  @@map("staff_user")
}

model Role {
  id          String           @id @db.Uuid
  key         String           @unique   // SUPER_ADMIN, TICKETING_CLERK...
  name        String
  isSystem    Boolean          @default(false)
  permissions RolePermission[]
  staff       StaffRole[]
  @@map("role")
}

model RolePermission {
  roleId     String @db.Uuid
  permission String          // e.g. "trip.dispatch" — keys defined in packages/contracts
  role       Role   @relation(fields: [roleId], references: [id], onDelete: Cascade)
  @@id([roleId, permission])
  @@map("role_permission")
}

model StaffRole {
  staffId String    @db.Uuid
  roleId  String    @db.Uuid
  staff   StaffUser @relation(fields: [staffId], references: [id], onDelete: Cascade)
  role    Role      @relation(fields: [roleId], references: [id])
  @@id([staffId, roleId])
  @@map("staff_role")
}

model Device {
  id           String    @id @db.Uuid
  terminalId   String    @db.Uuid
  label        String                 // "Lagos Jibowu Counter 2"
  registeredBy String    @db.Uuid
  registeredAt DateTime  @default(now()) @db.Timestamptz
  lastSeenAt   DateTime? @db.Timestamptz
  revokedAt    DateTime? @db.Timestamptz
  terminal     Terminal  @relation(fields: [terminalId], references: [id])
  @@map("device")
}

model RefreshToken {
  id         String    @id @db.Uuid
  staffId    String    @db.Uuid
  deviceId   String?   @db.Uuid
  tokenHash  String    @unique
  familyId   String    @db.Uuid        // rotation reuse detection
  expiresAt  DateTime  @db.Timestamptz
  revokedAt  DateTime? @db.Timestamptz
  createdAt  DateTime  @default(now()) @db.Timestamptz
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
  stateId   String    @db.Uuid
  code      String    @unique            // "LOS-JBW"
  name      String
  address   String
  phone     String?
  isActive  Boolean   @default(true)
  deletedAt DateTime? @db.Timestamptz
  state     State     @relation(fields: [stateId], references: [id])
  devices   Device[]
  staff     StaffUser[]
  originRoutes      Route[] @relation("RouteOrigin")
  destinationRoutes Route[] @relation("RouteDestination")
  @@map("terminal")
}

// ───────────── Fleet ─────────────
model VehicleClass {
  id        String    @id @db.Uuid
  key       String    @unique            // "MINIBUS_14", "EXEC_SHUTTLE", "LUXURY_COACH"
  name      String
  vehicles  Vehicle[]
  fares     Fare[]
  @@map("vehicle_class")
}

/// grid JSON: { rows, cols, cells: [{r,c,type:"SEAT"|"AISLE"|"DRIVER"|"DOOR"|"EMPTY", seatNo?}] }
model SeatLayout {
  id          String    @id @db.Uuid
  name        String
  vehicleClassId String @db.Uuid
  capacity    Int
  grid        Json
  version     Int       @default(1)
  isActive    Boolean   @default(true)
  vehicles    Vehicle[]
  @@map("seat_layout")
}

model Vehicle {
  id             String        @id @db.Uuid
  plateNumber    String        @unique
  fleetNumber    String?       @unique
  vehicleClassId String        @db.Uuid
  seatLayoutId   String        @db.Uuid
  status         VehicleStatus @default(ACTIVE)
  maintenanceDue DateTime?     @db.Date
  homeTerminalId String?       @db.Uuid
  deletedAt      DateTime?     @db.Timestamptz
  vehicleClass   VehicleClass  @relation(fields: [vehicleClassId], references: [id])
  seatLayout     SeatLayout    @relation(fields: [seatLayoutId], references: [id])
  trips          Trip[]
  @@map("vehicle")
}

model Driver {
  id             String       @id @db.Uuid
  fullName       String
  phone          String
  licenceNumber  String       @unique
  licenceExpiry  DateTime     @db.Date
  status         DriverStatus @default(ACTIVE)
  homeTerminalId String?      @db.Uuid
  deletedAt      DateTime?    @db.Timestamptz
  trips          Trip[]
  @@map("driver")
}

// ───────────── Routing ─────────────
model Route {
  id                    String      @id @db.Uuid
  code                  String      @unique          // "ABJ-LOS"
  originTerminalId      String      @db.Uuid
  destinationTerminalId String      @db.Uuid
  durationMinutes       Int
  isActive              Boolean     @default(true)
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
  routeId       String @db.Uuid
  terminalId    String @db.Uuid
  sequence      Int
  offsetMinutes Int                       // minutes after origin departure
  route         Route  @relation(fields: [routeId], references: [id], onDelete: Cascade)
  @@unique([routeId, sequence])
  @@map("route_stop")
}

model Schedule {
  id             String   @id @db.Uuid
  routeId        String   @db.Uuid
  vehicleClassId String   @db.Uuid
  departureTime  String                   // "06:30" local Lagos
  daysOfWeek     Int[]                    // 1=Mon..7=Sun
  validFrom      DateTime @db.Date
  validTo        DateTime? @db.Date
  isActive       Boolean  @default(true)
  route          Route    @relation(fields: [routeId], references: [id])
  trips          Trip[]
  @@map("schedule")
}

model Trip {
  id               String     @id @db.Uuid
  reference        String     @unique                 // "T-ABJLOS-20270105-0630"
  routeId          String     @db.Uuid
  scheduleId       String?    @db.Uuid
  vehicleClassId   String     @db.Uuid
  seatLayoutId     String     @db.Uuid                // frozen at generation
  serviceDate      DateTime   @db.Date
  departureAt      DateTime   @db.Timestamptz
  arrivalEta       DateTime   @db.Timestamptz
  vehicleId        String?    @db.Uuid
  driverId         String?    @db.Uuid
  status           TripStatus @default(SCHEDULED)
  capacity         Int
  boardingOpenedAt DateTime?  @db.Timestamptz
  departedAt       DateTime?  @db.Timestamptz
  arrivedAt        DateTime?  @db.Timestamptz
  cancelledAt      DateTime?  @db.Timestamptz
  cancelReason     String?
  manifestVersion  Int        @default(0)
  route            Route      @relation(fields: [routeId], references: [id])
  schedule         Schedule?  @relation(fields: [scheduleId], references: [id])
  vehicle          Vehicle?   @relation(fields: [vehicleId], references: [id])
  driver           Driver?    @relation(fields: [driverId], references: [id])
  tickets          Ticket[]
  manifest         TripManifest?
  expenses         TripExpense[]
  @@unique([scheduleId, serviceDate])
  @@index([routeId, serviceDate, status])
  @@index([departureAt])
  @@map("trip")
}

// ───────────── Pricing ─────────────
model Fare {
  id             String   @id @db.Uuid
  routeId        String   @db.Uuid
  vehicleClassId String   @db.Uuid
  tier           FareTier @default(STANDARD)
  adultKobo      Int
  childKobo      Int
  validFrom      DateTime @db.Date
  validTo        DateTime? @db.Date
  route          Route        @relation(fields: [routeId], references: [id])
  vehicleClass   VehicleClass @relation(fields: [vehicleClassId], references: [id])
  @@index([routeId, vehicleClassId, validFrom])
  @@map("fare")
}

/// Single active row; versioned for history
model BookingPolicy {
  id                       String   @id @db.Uuid
  version                  Int      @unique
  holdMinutes              Int      @default(10)
  onlineCutoffMinutes      Int      @default(60)
  rescheduleMinHours       Int      @default(12)
  rescheduleFeeKobo        Int      @default(0)
  refundTiers              Json     // [{minHoursBefore:24, percent:90}, ...]
  refundApprovalThresholdKobo Int   @default(5000000)
  childMaxAge              Int      @default(11)
  reminderOffsetsMinutes   Int[]    // [720, 120]
  effectiveFrom            DateTime @db.Timestamptz
  @@map("booking_policy")
}

// ───────────── Customers ─────────────
model Customer {
  id          String    @id @db.Uuid
  phoneHash   String    @unique
  phoneEnc    Bytes
  emailHash   String?   @unique
  emailEnc    Bytes?
  fullName    String?
  createdAt   DateTime  @default(now()) @db.Timestamptz
  bookings    Booking[]
  @@map("customer")
}

model OtpChallenge {
  id          String   @id @db.Uuid
  targetHash  String
  codeHash    String
  attempts    Int      @default(0)
  expiresAt   DateTime @db.Timestamptz
  consumedAt  DateTime? @db.Timestamptz
  @@index([targetHash])
  @@map("otp_challenge")
}

// ───────────── Booking ─────────────
model Booking {
  id                String        @id @db.Uuid
  reference         String        @unique                 // "ES2-7K4Q9M"
  channel           Channel
  status            BookingStatus
  tripId            String        @db.Uuid
  customerId        String?       @db.Uuid
  contactPhoneHash  String
  contactPhoneEnc   Bytes
  contactEmailEnc   Bytes?
  heldSeats         String[]                              // seat numbers held at checkout
  holdId            String?       @db.Uuid
  holdExpiresAt     DateTime?     @db.Timestamptz
  fareTier          FareTier
  subtotalKobo      Int
  feesKobo          Int           @default(0)
  totalKobo         Int
  policyVersion     Int
  terminalId        String?       @db.Uuid                // counter sales
  shiftId           String?       @db.Uuid
  createdByStaffId  String?       @db.Uuid
  rescheduledFromId String?       @db.Uuid
  confirmedAt       DateTime?     @db.Timestamptz
  cancelledAt       DateTime?     @db.Timestamptz
  createdAt         DateTime      @default(now()) @db.Timestamptz
  updatedAt         DateTime      @updatedAt @db.Timestamptz
  customer          Customer?     @relation(fields: [customerId], references: [id])
  tickets           Ticket[]
  payments          Payment[]
  @@index([tripId, status])
  @@index([contactPhoneHash])
  @@index([status, holdExpiresAt])
  @@map("booking")
}

model Ticket {
  id             String       @id @db.Uuid
  reference      String       @unique                     // printed on ticket
  bookingId      String       @db.Uuid
  tripId         String       @db.Uuid
  seatNo         String
  status         TicketStatus @default(ACTIVE)
  isChild        Boolean      @default(false)
  priceKobo      Int
  passengerName  String
  phoneEnc       Bytes
  phoneHash      String
  phoneLast4     String
  nokNameEnc     Bytes
  nokPhoneEnc    Bytes
  qrTokenId      String       @unique                     // jti inside signed QR
  checkedInAt    DateTime?    @db.Timestamptz
  boardedAt      DateTime?    @db.Timestamptz
  movedToId      String?      @db.Uuid
  createdAt      DateTime     @default(now()) @db.Timestamptz
  updatedAt      DateTime     @updatedAt @db.Timestamptz
  booking        Booking      @relation(fields: [bookingId], references: [id])
  trip           Trip         @relation(fields: [tripId], references: [id])
  luggage        Luggage[]
  gateEvents     GateEvent[]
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
  ticketId     String   @db.Uuid
  tagNumber    String   @unique
  pieces       Int      @default(1)
  weightKg     Decimal? @db.Decimal(6, 2)
  excessFeeKobo Int     @default(0)
  paymentId    String?  @db.Uuid
  recordedById String   @db.Uuid
  createdAt    DateTime @default(now()) @db.Timestamptz
  ticket       Ticket   @relation(fields: [ticketId], references: [id])
  @@map("luggage")
}

model GateEvent {
  id            String     @id @db.Uuid
  clientEventId String     @unique @db.Uuid               // idempotency for offline sync
  ticketId      String     @db.Uuid
  tripId        String     @db.Uuid
  action        GateAction
  deviceId      String     @db.Uuid
  staffId       String     @db.Uuid
  occurredAt    DateTime   @db.Timestamptz                 // device clock
  receivedAt    DateTime   @default(now()) @db.Timestamptz
  wasOffline    Boolean    @default(false)
  conflict      String?                                    // e.g. "TICKET_CANCELLED"
  ticket        Ticket     @relation(fields: [ticketId], references: [id])
  @@index([tripId])
  @@map("gate_event")
}

// ───────────── Payments ─────────────
model Payment {
  id            String          @id @db.Uuid
  bookingId     String?         @db.Uuid
  provider      PaymentProvider
  method        PaymentMethod
  status        PaymentStatus   @default(PENDING)
  amountKobo    Int
  feeKobo       Int             @default(0)
  providerRef   String?                                  // gateway reference / RRN / transfer ref
  idempotencyKey String         @unique
  shiftId       String?         @db.Uuid
  terminalId    String?         @db.Uuid
  receivedById  String?         @db.Uuid
  purpose       String          @default("TICKET")       // TICKET | BAGGAGE | RESCHEDULE_FEE
  paidAt        DateTime?       @db.Timestamptz
  createdAt     DateTime        @default(now()) @db.Timestamptz
  booking       Booking?        @relation(fields: [bookingId], references: [id])
  shift         Shift?          @relation(fields: [shiftId], references: [id])
  refunds       Refund[]
  @@unique([provider, providerRef])
  @@index([status, createdAt])
  @@map("payment")
}

model Refund {
  id            String       @id @db.Uuid
  paymentId     String       @db.Uuid
  amountKobo    Int
  reason        String
  status        RefundStatus @default(REQUESTED)
  requestedById String?      @db.Uuid
  approvedById  String?      @db.Uuid
  providerRef   String?
  createdAt     DateTime     @default(now()) @db.Timestamptz
  completedAt   DateTime?    @db.Timestamptz
  payment       Payment      @relation(fields: [paymentId], references: [id])
  @@map("refund")
}

model WebhookEvent {
  id          String          @id @db.Uuid
  provider    PaymentProvider
  eventId     String                                       // provider event id or hash of payload
  eventType   String
  payload     Json
  signatureOk Boolean
  processedAt DateTime?       @db.Timestamptz
  error       String?
  receivedAt  DateTime        @default(now()) @db.Timestamptz
  @@unique([provider, eventId])
  @@map("webhook_event")
}

// ───────────── Station ops ─────────────
model Shift {
  id                 String      @id @db.Uuid
  terminalId         String      @db.Uuid
  staffId            String      @db.Uuid
  deviceId           String      @db.Uuid
  status             ShiftStatus @default(OPEN)
  openingFloatKobo   Int         @default(0)
  declaredCashKobo   Int?
  declaredPosKobo    Int?
  declaredTransferKobo Int?
  systemCashKobo     Int?
  systemPosKobo      Int?
  systemTransferKobo Int?
  varianceKobo       Int?
  openedAt           DateTime    @default(now()) @db.Timestamptz
  closedAt           DateTime?   @db.Timestamptz
  approvedById       String?     @db.Uuid
  approvedAt         DateTime?   @db.Timestamptz
  note               String?
  staff              StaffUser   @relation(fields: [staffId], references: [id])
  payments           Payment[]
  @@index([terminalId, openedAt])
  @@map("shift")
  // PARTIAL UNIQUE: one OPEN shift per staff
  // CREATE UNIQUE INDEX shift_one_open_per_staff ON shift (staff_id) WHERE status = 'OPEN';
}

model TripManifest {
  id           String   @id @db.Uuid
  tripId       String   @unique @db.Uuid
  version      Int
  signedById   String   @db.Uuid
  signedAt     DateTime @db.Timestamptz
  pdfKey       String                                      // object storage key
  snapshot     Json                                        // frozen passenger list at sign-off
  trip         Trip     @relation(fields: [tripId], references: [id])
  @@map("trip_manifest")
}

model TripExpense {
  id           String   @id @db.Uuid
  tripId       String   @db.Uuid
  category     String                                      // FUEL | TOLL | LEVY | REPAIR | INCIDENT
  amountKobo   Int      @default(0)
  note         String?
  receiptKey   String?
  recordedById String   @db.Uuid
  createdAt    DateTime @default(now()) @db.Timestamptz
  trip         Trip     @relation(fields: [tripId], references: [id])
  @@map("trip_expense")
}

// ───────────── Ledger (append-only) ─────────────
model LedgerTransaction {
  id          String        @id @db.Uuid
  occurredAt  DateTime      @default(now()) @db.Timestamptz
  kind        String                                       // SALE | REFUND | BAGGAGE | EXPENSE | VARIANCE | REVERSAL
  refType     String                                       // booking | payment | refund | shift | trip_expense
  refId       String        @db.Uuid
  terminalId  String?       @db.Uuid
  shiftId     String?       @db.Uuid
  createdById String?       @db.Uuid
  reversesId  String?       @db.Uuid
  memo        String?
  entries     LedgerEntry[]
  @@index([refType, refId])
  @@index([terminalId, occurredAt])
  @@map("ledger_transaction")
}

model LedgerEntry {
  id            String            @id @db.Uuid
  transactionId String            @db.Uuid
  account       LedgerAccount
  side          EntrySide
  amountKobo    BigInt
  provider      PaymentProvider?
  transaction   LedgerTransaction @relation(fields: [transactionId], references: [id])
  @@index([account])
  @@map("ledger_entry")
}

// ───────────── Platform ─────────────
model OutboxEvent {
  id          String    @id @db.Uuid
  type        String                                       // BookingConfirmed, TripCancelled...
  aggregateId String    @db.Uuid
  payload     Json
  createdAt   DateTime  @default(now()) @db.Timestamptz
  publishedAt DateTime? @db.Timestamptz
  attempts    Int       @default(0)
  @@index([publishedAt, createdAt])
  @@map("outbox_event")
}

model Notification {
  id          String    @id @db.Uuid
  channel     String                                       // SMS | EMAIL | WHATSAPP
  template    String
  toHash      String
  refType     String
  refId       String    @db.Uuid
  status      String                                       // QUEUED | SENT | FAILED
  providerRef String?
  error       String?
  createdAt   DateTime  @default(now()) @db.Timestamptz
  sentAt      DateTime? @db.Timestamptz
  @@index([refType, refId])
  @@map("notification")
}

model AuditLog {
  id         String   @id @db.Uuid
  at         DateTime @default(now()) @db.Timestamptz
  actorType  String                                        // STAFF | SYSTEM | CUSTOMER
  actorId    String?  @db.Uuid
  deviceId   String?  @db.Uuid
  terminalId String?  @db.Uuid
  action     String                                        // "trip.dispatch", "fare.update"
  entity     String
  entityId   String?
  before     Json?
  after      Json?
  ip         String?
  requestId  String?
  @@index([entity, entityId])
  @@index([actorId, at])
  @@map("audit_log")
}

model Setting {
  key       String   @id
  value     Json
  updatedAt DateTime @updatedAt @db.Timestamptz
  @@map("setting")
}
```

## 5. Raw SQL that must ship in migrations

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

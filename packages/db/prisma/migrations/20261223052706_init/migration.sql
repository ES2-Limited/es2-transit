-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "citext";

-- CreateEnum
CREATE TYPE "TripStatus" AS ENUM ('SCHEDULED', 'BOARDING', 'DEPARTED', 'ARRIVED', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'RESCHEDULED', 'CANCELLED', 'EXPIRED', 'PAID_UNFULFILLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('ACTIVE', 'CHECKED_IN', 'BOARDED', 'NO_SHOW', 'CANCELLED', 'MOVED');

-- CreateEnum
CREATE TYPE "Channel" AS ENUM ('WEB', 'COUNTER');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CARD', 'BANK_TRANSFER', 'USSD', 'CASH', 'CARD_POS');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'REVERSED');

-- CreateEnum
CREATE TYPE "PaymentProvider" AS ENUM ('PAYSTACK', 'FLUTTERWAVE', 'MONNIFY', 'MANUAL');

-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('REQUESTED', 'APPROVED', 'PROCESSING', 'COMPLETED', 'FAILED', 'REJECTED');

-- CreateEnum
CREATE TYPE "FareTier" AS ENUM ('STANDARD', 'PEAK', 'OFF_PEAK');

-- CreateEnum
CREATE TYPE "ShiftStatus" AS ENUM ('OPEN', 'CLOSED', 'APPROVED', 'FLAGGED');

-- CreateEnum
CREATE TYPE "GateAction" AS ENUM ('CHECK_IN', 'BOARD', 'UNDO', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "VehicleStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'RETIRED');

-- CreateEnum
CREATE TYPE "DriverStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'INACTIVE');

-- CreateEnum
CREATE TYPE "LedgerAccount" AS ENUM ('CASH_ON_HAND', 'POS_CLEARING', 'BANK_TRANSFER_CLEARING', 'GATEWAY_CLEARING', 'TICKET_REVENUE', 'BAGGAGE_REVENUE', 'RESCHEDULE_FEE_REVENUE', 'REFUNDS_PAYABLE', 'GATEWAY_FEES', 'TRIP_EXPENSES', 'SHIFT_VARIANCE');

-- CreateEnum
CREATE TYPE "EntrySide" AS ENUM ('DEBIT', 'CREDIT');

-- CreateTable
CREATE TABLE "staff_user" (
    "id" UUID NOT NULL,
    "email" CITEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT,
    "password_hash" TEXT NOT NULL,
    "terminal_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "failed_logins" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ,
    "last_login_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "staff_user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permission" (
    "role_id" UUID NOT NULL,
    "permission" TEXT NOT NULL,

    CONSTRAINT "role_permission_pkey" PRIMARY KEY ("role_id","permission")
);

-- CreateTable
CREATE TABLE "staff_role" (
    "staff_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,

    CONSTRAINT "staff_role_pkey" PRIMARY KEY ("staff_id","role_id")
);

-- CreateTable
CREATE TABLE "device" (
    "id" UUID NOT NULL,
    "terminal_id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "registered_by" UUID NOT NULL,
    "registered_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ,
    "revoked_at" TIMESTAMPTZ,

    CONSTRAINT "device_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_token" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "device_id" UUID,
    "token_hash" TEXT NOT NULL,
    "family_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_token_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "state" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,

    CONSTRAINT "state_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "terminal" (
    "id" UUID NOT NULL,
    "state_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "phone" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "terminal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_class" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "vehicle_class_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seat_layout" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "vehicle_class_id" UUID NOT NULL,
    "capacity" INTEGER NOT NULL,
    "grid" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "seat_layout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle" (
    "id" UUID NOT NULL,
    "plate_number" TEXT NOT NULL,
    "fleet_number" TEXT,
    "vehicle_class_id" UUID NOT NULL,
    "seat_layout_id" UUID NOT NULL,
    "status" "VehicleStatus" NOT NULL DEFAULT 'ACTIVE',
    "maintenance_due" DATE,
    "home_terminal_id" UUID,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver" (
    "id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "licence_number" TEXT NOT NULL,
    "licence_expiry" DATE NOT NULL,
    "status" "DriverStatus" NOT NULL DEFAULT 'ACTIVE',
    "home_terminal_id" UUID,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "driver_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "origin_terminal_id" UUID NOT NULL,
    "destination_terminal_id" UUID NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "route_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "route_stop" (
    "id" UUID NOT NULL,
    "route_id" UUID NOT NULL,
    "terminal_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "offset_minutes" INTEGER NOT NULL,

    CONSTRAINT "route_stop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedule" (
    "id" UUID NOT NULL,
    "route_id" UUID NOT NULL,
    "vehicle_class_id" UUID NOT NULL,
    "departure_time" TEXT NOT NULL,
    "days_of_week" INTEGER[],
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "schedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "route_id" UUID NOT NULL,
    "schedule_id" UUID,
    "vehicle_class_id" UUID NOT NULL,
    "seat_layout_id" UUID NOT NULL,
    "service_date" DATE NOT NULL,
    "departure_at" TIMESTAMPTZ NOT NULL,
    "arrival_eta" TIMESTAMPTZ NOT NULL,
    "vehicle_id" UUID,
    "driver_id" UUID,
    "status" "TripStatus" NOT NULL DEFAULT 'SCHEDULED',
    "capacity" INTEGER NOT NULL,
    "boarding_opened_at" TIMESTAMPTZ,
    "departed_at" TIMESTAMPTZ,
    "arrived_at" TIMESTAMPTZ,
    "cancelled_at" TIMESTAMPTZ,
    "cancel_reason" TEXT,
    "manifest_version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "trip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fare" (
    "id" UUID NOT NULL,
    "route_id" UUID NOT NULL,
    "vehicle_class_id" UUID NOT NULL,
    "tier" "FareTier" NOT NULL DEFAULT 'STANDARD',
    "adult_kobo" INTEGER NOT NULL,
    "child_kobo" INTEGER NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,

    CONSTRAINT "fare_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking_policy" (
    "id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "hold_minutes" INTEGER NOT NULL DEFAULT 10,
    "online_cutoff_minutes" INTEGER NOT NULL DEFAULT 60,
    "reschedule_min_hours" INTEGER NOT NULL DEFAULT 12,
    "reschedule_fee_kobo" INTEGER NOT NULL DEFAULT 0,
    "refund_tiers" JSONB NOT NULL,
    "refund_approval_threshold_kobo" INTEGER NOT NULL DEFAULT 5000000,
    "child_max_age" INTEGER NOT NULL DEFAULT 11,
    "reminder_offsets_minutes" INTEGER[],
    "effective_from" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "booking_policy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer" (
    "id" UUID NOT NULL,
    "phone_hash" TEXT NOT NULL,
    "phone_enc" BYTEA NOT NULL,
    "email_hash" TEXT,
    "email_enc" BYTEA,
    "full_name" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "otp_challenge" (
    "id" UUID NOT NULL,
    "target_hash" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "consumed_at" TIMESTAMPTZ,

    CONSTRAINT "otp_challenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "booking" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "channel" "Channel" NOT NULL,
    "status" "BookingStatus" NOT NULL,
    "trip_id" UUID NOT NULL,
    "customer_id" UUID,
    "contact_phone_hash" TEXT NOT NULL,
    "contact_phone_enc" BYTEA NOT NULL,
    "contact_email_enc" BYTEA,
    "held_seats" TEXT[],
    "hold_id" UUID,
    "hold_expires_at" TIMESTAMPTZ,
    "fare_tier" "FareTier" NOT NULL,
    "subtotal_kobo" INTEGER NOT NULL,
    "fees_kobo" INTEGER NOT NULL DEFAULT 0,
    "total_kobo" INTEGER NOT NULL,
    "policy_version" INTEGER NOT NULL,
    "terminal_id" UUID,
    "shift_id" UUID,
    "created_by_staff_id" UUID,
    "rescheduled_from_id" UUID,
    "confirmed_at" TIMESTAMPTZ,
    "cancelled_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "booking_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "booking_id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "seat_no" TEXT NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'ACTIVE',
    "is_child" BOOLEAN NOT NULL DEFAULT false,
    "price_kobo" INTEGER NOT NULL,
    "passenger_name" TEXT NOT NULL,
    "phone_enc" BYTEA NOT NULL,
    "phone_hash" TEXT NOT NULL,
    "phone_last4" TEXT NOT NULL,
    "nok_name_enc" BYTEA NOT NULL,
    "nok_phone_enc" BYTEA NOT NULL,
    "qr_token_id" TEXT NOT NULL,
    "checked_in_at" TIMESTAMPTZ,
    "boarded_at" TIMESTAMPTZ,
    "moved_to_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "ticket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "luggage" (
    "id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "tag_number" TEXT NOT NULL,
    "pieces" INTEGER NOT NULL DEFAULT 1,
    "weight_kg" DECIMAL(6,2),
    "excess_fee_kobo" INTEGER NOT NULL DEFAULT 0,
    "payment_id" UUID,
    "recorded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "luggage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gate_event" (
    "id" UUID NOT NULL,
    "client_event_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "action" "GateAction" NOT NULL,
    "device_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ NOT NULL,
    "received_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "was_offline" BOOLEAN NOT NULL DEFAULT false,
    "conflict" TEXT,

    CONSTRAINT "gate_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment" (
    "id" UUID NOT NULL,
    "booking_id" UUID,
    "provider" "PaymentProvider" NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "amount_kobo" INTEGER NOT NULL,
    "fee_kobo" INTEGER NOT NULL DEFAULT 0,
    "provider_ref" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "shift_id" UUID,
    "terminal_id" UUID,
    "received_by_id" UUID,
    "purpose" TEXT NOT NULL DEFAULT 'TICKET',
    "paid_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund" (
    "id" UUID NOT NULL,
    "payment_id" UUID NOT NULL,
    "amount_kobo" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "status" "RefundStatus" NOT NULL DEFAULT 'REQUESTED',
    "requested_by_id" UUID,
    "approved_by_id" UUID,
    "provider_ref" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ,

    CONSTRAINT "refund_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_event" (
    "id" UUID NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "signature_ok" BOOLEAN NOT NULL,
    "processed_at" TIMESTAMPTZ,
    "error" TEXT,
    "received_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shift" (
    "id" UUID NOT NULL,
    "terminal_id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "status" "ShiftStatus" NOT NULL DEFAULT 'OPEN',
    "opening_float_kobo" INTEGER NOT NULL DEFAULT 0,
    "declared_cash_kobo" INTEGER,
    "declared_pos_kobo" INTEGER,
    "declared_transfer_kobo" INTEGER,
    "system_cash_kobo" INTEGER,
    "system_pos_kobo" INTEGER,
    "system_transfer_kobo" INTEGER,
    "variance_kobo" INTEGER,
    "opened_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ,
    "approved_by_id" UUID,
    "approved_at" TIMESTAMPTZ,
    "note" TEXT,

    CONSTRAINT "shift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_manifest" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "signed_by_id" UUID NOT NULL,
    "signed_at" TIMESTAMPTZ NOT NULL,
    "pdf_key" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "trip_manifest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_expense" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "amount_kobo" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "receipt_key" TEXT,
    "recorded_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trip_expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_transaction" (
    "id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "ref_type" TEXT NOT NULL,
    "ref_id" UUID NOT NULL,
    "terminal_id" UUID,
    "shift_id" UUID,
    "created_by_id" UUID,
    "reverses_id" UUID,
    "memo" TEXT,

    CONSTRAINT "ledger_transaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entry" (
    "id" UUID NOT NULL,
    "transaction_id" UUID NOT NULL,
    "account" "LedgerAccount" NOT NULL,
    "side" "EntrySide" NOT NULL,
    "amount_kobo" BIGINT NOT NULL,
    "provider" "PaymentProvider",

    CONSTRAINT "ledger_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_event" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ,
    "attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "outbox_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification" (
    "id" UUID NOT NULL,
    "channel" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "to_hash" TEXT NOT NULL,
    "ref_type" TEXT NOT NULL,
    "ref_id" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "provider_ref" TEXT,
    "error" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" UUID NOT NULL,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_type" TEXT NOT NULL,
    "actor_id" UUID,
    "device_id" UUID,
    "terminal_id" UUID,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ip" TEXT,
    "request_id" TEXT,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "setting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_user_email_key" ON "staff_user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "role_key_key" ON "role"("key");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_token_token_hash_key" ON "refresh_token"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_token_staff_id_idx" ON "refresh_token"("staff_id");

-- CreateIndex
CREATE UNIQUE INDEX "state_name_key" ON "state"("name");

-- CreateIndex
CREATE UNIQUE INDEX "state_code_key" ON "state"("code");

-- CreateIndex
CREATE UNIQUE INDEX "terminal_code_key" ON "terminal"("code");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_class_key_key" ON "vehicle_class"("key");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_plate_number_key" ON "vehicle"("plate_number");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_fleet_number_key" ON "vehicle"("fleet_number");

-- CreateIndex
CREATE UNIQUE INDEX "driver_licence_number_key" ON "driver"("licence_number");

-- CreateIndex
CREATE UNIQUE INDEX "route_code_key" ON "route"("code");

-- CreateIndex
CREATE UNIQUE INDEX "route_stop_route_id_sequence_key" ON "route_stop"("route_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "trip_reference_key" ON "trip"("reference");

-- CreateIndex
CREATE INDEX "trip_route_id_service_date_status_idx" ON "trip"("route_id", "service_date", "status");

-- CreateIndex
CREATE INDEX "trip_departure_at_idx" ON "trip"("departure_at");

-- CreateIndex
CREATE UNIQUE INDEX "trip_schedule_id_service_date_key" ON "trip"("schedule_id", "service_date");

-- CreateIndex
CREATE INDEX "fare_route_id_vehicle_class_id_valid_from_idx" ON "fare"("route_id", "vehicle_class_id", "valid_from");

-- CreateIndex
CREATE UNIQUE INDEX "booking_policy_version_key" ON "booking_policy"("version");

-- CreateIndex
CREATE UNIQUE INDEX "customer_phone_hash_key" ON "customer"("phone_hash");

-- CreateIndex
CREATE UNIQUE INDEX "customer_email_hash_key" ON "customer"("email_hash");

-- CreateIndex
CREATE INDEX "otp_challenge_target_hash_idx" ON "otp_challenge"("target_hash");

-- CreateIndex
CREATE UNIQUE INDEX "booking_reference_key" ON "booking"("reference");

-- CreateIndex
CREATE INDEX "booking_trip_id_status_idx" ON "booking"("trip_id", "status");

-- CreateIndex
CREATE INDEX "booking_contact_phone_hash_idx" ON "booking"("contact_phone_hash");

-- CreateIndex
CREATE INDEX "booking_status_hold_expires_at_idx" ON "booking"("status", "hold_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_reference_key" ON "ticket"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_qr_token_id_key" ON "ticket"("qr_token_id");

-- CreateIndex
CREATE INDEX "ticket_trip_id_status_idx" ON "ticket"("trip_id", "status");

-- CreateIndex
CREATE INDEX "ticket_phone_hash_idx" ON "ticket"("phone_hash");

-- CreateIndex
CREATE UNIQUE INDEX "luggage_tag_number_key" ON "luggage"("tag_number");

-- CreateIndex
CREATE UNIQUE INDEX "gate_event_client_event_id_key" ON "gate_event"("client_event_id");

-- CreateIndex
CREATE INDEX "gate_event_trip_id_idx" ON "gate_event"("trip_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_idempotency_key_key" ON "payment"("idempotency_key");

-- CreateIndex
CREATE INDEX "payment_status_created_at_idx" ON "payment"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_provider_provider_ref_key" ON "payment"("provider", "provider_ref");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_event_provider_event_id_key" ON "webhook_event"("provider", "event_id");

-- CreateIndex
CREATE INDEX "shift_terminal_id_opened_at_idx" ON "shift"("terminal_id", "opened_at");

-- CreateIndex
CREATE UNIQUE INDEX "trip_manifest_trip_id_key" ON "trip_manifest"("trip_id");

-- CreateIndex
CREATE INDEX "ledger_transaction_ref_type_ref_id_idx" ON "ledger_transaction"("ref_type", "ref_id");

-- CreateIndex
CREATE INDEX "ledger_transaction_terminal_id_occurred_at_idx" ON "ledger_transaction"("terminal_id", "occurred_at");

-- CreateIndex
CREATE INDEX "ledger_entry_account_idx" ON "ledger_entry"("account");

-- CreateIndex
CREATE INDEX "outbox_event_published_at_created_at_idx" ON "outbox_event"("published_at", "created_at");

-- CreateIndex
CREATE INDEX "notification_ref_type_ref_id_idx" ON "notification"("ref_type", "ref_id");

-- CreateIndex
CREATE INDEX "audit_log_entity_entity_id_idx" ON "audit_log"("entity", "entity_id");

-- CreateIndex
CREATE INDEX "audit_log_actor_id_at_idx" ON "audit_log"("actor_id", "at");

-- AddForeignKey
ALTER TABLE "staff_user" ADD CONSTRAINT "staff_user_terminal_id_fkey" FOREIGN KEY ("terminal_id") REFERENCES "terminal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_role" ADD CONSTRAINT "staff_role_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_role" ADD CONSTRAINT "staff_role_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "device" ADD CONSTRAINT "device_terminal_id_fkey" FOREIGN KEY ("terminal_id") REFERENCES "terminal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "terminal" ADD CONSTRAINT "terminal_state_id_fkey" FOREIGN KEY ("state_id") REFERENCES "state"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle" ADD CONSTRAINT "vehicle_vehicle_class_id_fkey" FOREIGN KEY ("vehicle_class_id") REFERENCES "vehicle_class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle" ADD CONSTRAINT "vehicle_seat_layout_id_fkey" FOREIGN KEY ("seat_layout_id") REFERENCES "seat_layout"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route" ADD CONSTRAINT "route_origin_terminal_id_fkey" FOREIGN KEY ("origin_terminal_id") REFERENCES "terminal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route" ADD CONSTRAINT "route_destination_terminal_id_fkey" FOREIGN KEY ("destination_terminal_id") REFERENCES "terminal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "route_stop" ADD CONSTRAINT "route_stop_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "route"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedule" ADD CONSTRAINT "schedule_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "route"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip" ADD CONSTRAINT "trip_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "route"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip" ADD CONSTRAINT "trip_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip" ADD CONSTRAINT "trip_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip" ADD CONSTRAINT "trip_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fare" ADD CONSTRAINT "fare_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "route"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fare" ADD CONSTRAINT "fare_vehicle_class_id_fkey" FOREIGN KEY ("vehicle_class_id") REFERENCES "vehicle_class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "booking" ADD CONSTRAINT "booking_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket" ADD CONSTRAINT "ticket_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "luggage" ADD CONSTRAINT "luggage_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_event" ADD CONSTRAINT "gate_event_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "ticket"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment" ADD CONSTRAINT "payment_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund" ADD CONSTRAINT "refund_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift" ADD CONSTRAINT "shift_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "staff_user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_manifest" ADD CONSTRAINT "trip_manifest_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_expense" ADD CONSTRAINT "trip_expense_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entry" ADD CONSTRAINT "ledger_entry_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "ledger_transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ── Raw SQL from docs/04 §5: constraints Prisma cannot express ──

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

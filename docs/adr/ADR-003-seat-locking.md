# ADR-003: Redis holds + Postgres partial unique index for seat inventory

**Status:** Accepted, 2026-12-21

## Context
Online passengers and counter clerks sell from the same seats. Double booking is the worst possible failure. Holds must expire automatically.

## Decision
- Temporary holds: Redis `SET NX PX` per seat (Lua script for multi-seat, all-or-nothing).
- Final guard: Postgres partial unique index `ticket(trip_id, seat_no) WHERE status IN ('ACTIVE','CHECKED_IN','BOARDED')`.
- Tickets are inserted only on confirmation (payment verified or counter sale).
- Late payment after hold expiry: reassign an equivalent seat, else `PAID_UNFULFILLED` and auto-refund.

## Consequences
+ Correct even if Redis fails or is flushed. The DB is the source of truth.
+ Fast hold checks with no row locks during browsing.
− Need the late-payment path and a refund flow from day one.
− Availability reads merge two sources (DB + Redis), so they are cached for 2 s.

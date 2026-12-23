# ADR-006: Append-only double-entry ledger in Postgres

**Status:** Accepted, 2026-12-21

## Context
Revenue leakage at counters is a core client problem. Finance needs to trace every naira to a ticket, a channel, a terminal, a shift and a staff member.

## Decision
`ledger_transaction` + `ledger_entry` (debit/credit, kobo as bigint). Written in the same DB transaction as the business change. DB triggers block UPDATE/DELETE and enforce that each transaction balances. Shift and settlement reports are derived from the ledger.

## Consequences
+ Reconciliation is a query, not a spreadsheet exercise.
+ Tampering is blocked at the database level.
− Every money feature must define its posting recipe (see DB doc §6).
− Corrections need reversing entries and a reason, which adds a little friction (on purpose).

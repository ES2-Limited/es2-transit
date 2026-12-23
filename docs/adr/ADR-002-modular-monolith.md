# ADR-002: NestJS modular monolith instead of microservices

**Status:** Accepted, 2026-12-21

## Context
Booking, payments, inventory and ledger must change together in one database transaction. The team is small and the timeline is 15 weeks.

## Decision
A single NestJS application with strict module boundaries (own tables, own repository, exported services only). Deployed as two process types: `api` and `worker`.

## Consequences
+ ACID transactions across booking, payment and ledger with no distributed sagas.
+ Simple deploys, debugging and local development.
− Boundaries depend on discipline and lint rules (dependency-cruiser).
− A module can be extracted later if one needs to scale on its own (e.g. notifications).

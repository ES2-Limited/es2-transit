# ADR-004: Offline support limited to gate check-in

**Status:** Accepted, 2026-12-21

## Context
Parks have unreliable connectivity. Selling seats offline would break the single-inventory guarantee.

## Decision
- Counter sales require connectivity and fail clearly when offline.
- Gate check-in, boarding and no-show marking work offline using a cached manifest (IndexedDB) and Ed25519-signed QR codes that can be verified without a network.
- Gate events sync idempotently by `clientEventId`; conflicts are surfaced to the supervisor.

## Consequences
+ No double booking from offline sales.
+ Boarding never stops because of network drops.
− Each terminal needs reliable connectivity for sales (recommend 4G router + backup SIM).
− QR signing key rotation needs an overlap window.

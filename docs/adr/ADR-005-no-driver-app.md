# ADR-005: No driver app in v1

**Status:** Accepted, 2026-12-21

## Context
The original proposal included a driver mobile app with GPS and trip state. The client confirmed it is not required.

## Decision
Drivers are records (name, phone, licence, expiry, status) assigned to trips by station supervisors. Trip state changes (`BOARDING`, `DEPARTED`, `ARRIVED`) are made by supervisors in the station portal. Optional: SMS manifest summary to the driver's phone on dispatch.

## Consequences
+ About 3 weeks less work, no App Store/Play Store risk, no GPS battery/permission issues.
− No live location or ETA. Arrival time depends on the destination supervisor marking it.
− Road expenses/incidents are logged by supervisors, not drivers.

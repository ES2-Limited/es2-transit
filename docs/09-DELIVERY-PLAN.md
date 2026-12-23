# 09 — Delivery Plan

15 weeks to full go-live, including a 2-week pilot. The driver app was removed from scope, which shortens the original 18-week plan.

## 1. Phases

| Phase | Weeks | Deliverables | Sign-off |
|---|---|---|---|
| 0. Mobilisation | 1 | Kick-off, access to gateway/SMS accounts, hosting decision, repo + CI + staging skeleton | Kick-off minutes |
| 1. Discovery & design | 1–3 | Workshops, resolved open questions (PRD §4.3), final PRD/SRS, DPIA, UI prototypes for all three apps, print templates | **M1: SRS + designs signed** |
| 2. Core backend | 3–7 | IAM, network, fleet, routing, pricing, trip generation, **inventory + booking + payments** (load-tested), ledger, admin CRUD screens | **M2: Booking engine demo** (concurrency test evidence) |
| 3. Channels | 6–10 | Passenger web end-to-end, e-tickets + notifications, station counter, gate (offline), luggage, dispatch, manifests, shifts | **M3: Feature-complete on staging** |
| 4. Admin & finance | 9–11 | Finance reports, refunds approvals, dashboard, audit viewer, reschedule/cancel flows | |
| 5. Hardening & UAT | 11–13 | Load + security testing, bug fixing, UAT with client staff, training, master data import | **M4: UAT certificate** |
| 6. Pilot & go-live | 13–15 | Pilot at one terminal (2 weeks), fixes, full cutover, hypercare starts | **M5: Go-live acceptance** |
| Warranty | +60 days | Bug-fix and stabilisation | |

## 2. Client dependencies (must be on the schedule)

| Item | Needed by | Owner |
|---|---|---|
| Decision-maker + per-role representatives named | Week 1 | Client |
| Payment gateway merchant account (live + test keys) | Week 2 | Client |
| SMS sender ID registration submitted | Week 2 | Client (ES2 assists) |
| WhatsApp Business account + template approval | Week 3 | Client (ES2 assists) |
| Domain + DNS access | Week 2 | Client |
| Cloud account or hosting decision | Week 2 | Client |
| Brand assets | Week 2 | Client |
| Master data: terminals, routes, fares, vehicles, drivers, staff | Week 9 | Client |
| Station hardware: devices, thermal printers, scanners, connectivity | Week 11 | Client |
| UAT participants available | Weeks 11–13 | Client |

A late dependency moves the timeline by the same amount. This must be stated in the contract.

## 3. Team

| Role | Allocation |
|---|---|
| Head of Projects / TPM | 50% |
| Tech lead (full-stack, backend-leaning) | 100% |
| Backend engineer | 100% |
| Frontend engineer ×2 | 100% |
| UI/UX designer | Weeks 1–4 full, then 25% |
| QA engineer | Weeks 4–15 |
| DevOps (part-time) | 20% |

## 4. Cadence
- Weekly status report to client (progress against milestones, risks, decisions needed).
- Fortnightly demo on staging.
- Change requests: written, impact on time and cost estimated, approved before work starts.

## 5. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Gateway/SMS/WhatsApp onboarding delays | High | Med | Start week 1–2; SMS fallback for WhatsApp |
| Poor connectivity at parks | High | High | Offline gate; counter needs connectivity: recommend 4G router + backup SIM per terminal |
| Late master data | Med | High | Import templates delivered week 3; data cleanup support |
| Staff resistance to new process | Med | High | Role-based training, pilot terminal champions, laminated quick guides |
| Festive-season go-live | Med | High | Avoid go-live within 3 weeks of Christmas/Easter/Sallah peaks |
| Scope creep (driver app, GPS, international) | Med | Med | Change request process; Guardrail A2 |
| Fare/policy decisions late | Med | Med | Policy is configurable; ship defaults and adjust |

## 6. Training plan
| Audience | Format | Duration |
|---|---|---|
| Clerks & marshals | Hands-on at terminal + quick-reference card | 2 × 2 h |
| Supervisors | Hands-on: dispatch, manifest, shifts, incidents | 3 h |
| Ops managers | Fleet, routes, schedules, fares, trips | 4 h |
| Accountants | Ledger, reconciliation, refunds, reports | 3 h |
| Super admins | Everything + staff/devices/settings/audit | 4 h |
| Client IT | Ops runbook, backups, monitoring | 2 h |

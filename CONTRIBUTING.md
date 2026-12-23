# Contributing

## Workflow
1. Pick a ticket with a requirement ID (e.g. `S-03`).
2. Branch from `main`: `feat/S-03-offline-gate`, `fix/BR-01-seat-race`, `chore/ci-cache`.
3. Commit with Conventional Commits: `feat(station): cache manifest for offline gate [S-03]`.
4. Open a PR using the template below. Keep it ≤ 400 changed lines.
5. CI green + required approvals → squash merge.

## Required approvals
| Area changed | Approvals |
|---|---|
| `modules/{inventory,booking,payments,ledger,shifts,pricing}` or `packages/db/prisma/migrations` | 2 (incl. tech lead) |
| Anything else | 1 |

## PR template (`.github/pull_request_template.md`)
```markdown
## What & why
Requirement: <P-xx / S-xx / A-xx / BR-xx>

## Changes
-

## Contracts / DB
- [ ] packages/contracts updated
- [ ] Migration added (backward compatible)

## Tests
- [ ] Unit  - [ ] Integration  - [ ] Concurrency (seats/money)  - [ ] E2E

## Guardrails check
- [ ] Money in kobo, server-priced
- [ ] RBAC + terminal scope
- [ ] Audit log on staff mutations
- [ ] No PII in logs
- [ ] Loading / empty / error states

## Screenshots (UI)
```

## Code style
- Prettier + ESLint configs from `packages/config`. Don't override per app.
- File names `kebab-case.ts`; React components `PascalCase.tsx`.
- Prefer named exports. No default exports except Next.js pages/layouts.
- Tests live beside code (`*.spec.ts`), integration/e2e under `test/`.

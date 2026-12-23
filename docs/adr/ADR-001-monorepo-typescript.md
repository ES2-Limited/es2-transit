# ADR-001: TypeScript monorepo with pnpm + Turborepo

**Status:** Accepted, 2026-12-21

## Context
Three web apps and one API, built by a small team. Request/response types and validation must stay in sync across all of them.

## Decision
One repository, TypeScript everywhere. pnpm workspaces + Turborepo. Next.js 15 for all frontends, NestJS (Node 22) for the backend. Shared Zod contracts in `packages/contracts`.

## Consequences
+ One language, shared types and validation, atomic cross-app changes, one CI.
+ Any engineer can work on any app.
− CI must use affected-only builds to stay fast.
− Boundary rules must be enforced by lint (apps must not import `db`).

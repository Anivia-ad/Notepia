# Architecture Index

## Purpose
Provide the entry points for stable project structure and implementation facts.

## When to read
Read this before changing backend layering, frontend placement, auth boundaries, or schema assumptions.

## Source of truth
This is the navigation index for architecture documents. Concrete facts are in the linked files.

## Last updated with
`/docs` agent-first restructure on 2026-03-26.

## Read Order
1. [system-overview.md](./system-overview.md)
2. [backend.md](./backend.md)
3. [frontend.md](./frontend.md)
4. [auth-and-rbac.md](./auth-and-rbac.md)
5. [data-model.md](./data-model.md)

## What Lives Here
- System boundaries and current repository shape
- Backend implementation facts and layering expectations
- Frontend reality and target integration constraints
- Auth and RBAC invariants
- Data model targets vs current code reality

## Guardrails
- Keep this section factual. Do not store temporary task notes here.
- When architecture facts change, update the specific child document rather than expanding this index.

# Docs Knowledge Base

## Purpose
Use this directory as the repository system of record for agent-readable project knowledge. `AGENTS.md` is the map; this folder holds the deeper sources of truth.

## When to read
Read this file first when you need to understand where project facts, scope, lookup material, and execution plans live.

## Source of truth
This file is the top-level index for repository documentation. Deeper truths live in the linked documents below.

## Last updated with
`/docs` agent-first restructure based on OpenAI Harness Engineering guidance on 2026-03-26.

## Knowledge Map
- `architecture/`: stable project structure, current implementation shape, auth boundaries, and data model.
- `product-specs/`: intended product scope, user-facing behavior, and acceptance boundaries.
- `references/`: lookup material for APIs, permissions, demo prep, and shared terminology.
- `exec-plans/`: active plans, completed plans, and tracked tech debt.
- `generated/`: factual snapshots that can be regenerated from code or schema.
- `archive/`: legacy documents preserved for history, not primary navigation.

## Find Docs By Task
- Changing code and need current structure: [architecture/index.md](./architecture/index.md)
- Deciding what the product should do: [product-specs/index.md](./product-specs/index.md)
- Updating or consuming backend endpoints: [references/api-contracts.md](./references/api-contracts.md)
- Checking role or permission behavior: [references/permissions-matrix.md](./references/permissions-matrix.md)
- Changing tables, indexes, or foreign keys: [references/database-reference.md](./references/database-reference.md)
- Working on Markdown import: [product-specs/markdown-import.md](./product-specs/markdown-import.md)
- Working on admin pages or admin APIs: [product-specs/admin-console.md](./product-specs/admin-console.md)
- Planning new work or continuing an unfinished task: [exec-plans/active/README.md](./exec-plans/active/README.md)
- Reviewing current schema assumptions: [generated/db-schema.md](./generated/db-schema.md)

## Core Sources Of Truth
- Architecture index: [architecture/index.md](./architecture/index.md)
- Product spec index: [product-specs/index.md](./product-specs/index.md)
- API contracts: [references/api-contracts.md](./references/api-contracts.md)
- Database reference: [references/database-reference.md](./references/database-reference.md)
- Permissions matrix: [references/permissions-matrix.md](./references/permissions-matrix.md)
- Tech debt tracker: [exec-plans/tech-debt-tracker.md](./exec-plans/tech-debt-tracker.md)

## Maintenance Rules
- Keep current facts and target behavior separated.
- Prefer small, focused documents over one large overview.
- Update public contracts and permission references whenever behavior changes.
- Do not route primary links through `archive/`.
- Use ASCII filenames for core docs and keep Markdown UTF-8 encoded.

## Archive Policy
- `archive/` keeps legacy Chinese-named flat documents and historical backup material.
- Archived files can be consulted for context recovery, but must not override the active docs above.

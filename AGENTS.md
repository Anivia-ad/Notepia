# AGENTS.md

> Goal: deliver a minimum runnable, demoable course-project system: a campus Markdown note-sharing community with AI chat capabilities. Treat this file as a map, not an encyclopedia.

## Project Invariants
- Keep frontend and backend separated.
- Backend target stack: Java + Spring Boot + MyBatis.
- Frontend target stack: Vue + TypeScript + Element Plus.
- Keep the admin console inside the existing Vue project. Do not create a separate admin frontend.
- Do not introduce heavy frameworks such as RuoYi, MyBatis-Plus, or Spring Security unless the user explicitly asks.
- Use Spring AI for AI chat orchestration when AI capability is implemented.
- Use Markmap.js for mind-map rendering when note summaries are visualized as mind maps.
- Keep permissions minimal: `user.role` uses `0 = student`, `1 = admin`.
- JWT must carry `userId` and `role` once auth is implemented.
- `/api/admin/**` must be enforced on the backend. Frontend guards are UX only.
- Prefer MyBatis XML for joins, stats, and complex queries.
- Markdown import defaults to frontend `FileReader` -> editor backfill -> existing publish flow.
- Do not expand Markdown import into object storage, attachment center, or网盘-style features.
- Save code files in UTF-8.

## Current Code Reality
- Backend currently implements one real API: `GET /api/course`.
- Backend already has `Course`, `Note`, `Comment`, `User`, and `Result` entities, but note/user fields do not fully match the target product model yet.
- MyBatis underscore-to-camel-case is enabled in `backend/src/main/resources/application.yml`.
- Frontend now has a checked-in Vue 3 + Vite + TypeScript app under `frontend/src`.
- The frontend is still close to the default starter shape: `main.ts`, `App.vue`, a basic router, starter views/components, and a Pinia example store.

## Read This First
1. Start with [docs/README.md](docs/README.md).
2. For architecture and current implementation shape, read [docs/architecture/index.md](docs/architecture/index.md).
3. For product scope and acceptance boundaries, read [docs/product-specs/index.md](docs/product-specs/index.md).
4. For APIs and permissions, read [docs/references/api-contracts.md](docs/references/api-contracts.md) and [docs/references/permissions-matrix.md](docs/references/permissions-matrix.md).
5. For active work, read [docs/exec-plans/active/README.md](docs/exec-plans/active/README.md).

## Task Routing
### If you are changing backend behavior
- Read [docs/architecture/backend.md](docs/architecture/backend.md).
- Check [docs/generated/db-schema.md](docs/generated/db-schema.md).
- Update [docs/references/api-contracts.md](docs/references/api-contracts.md) if public behavior changes.

### If you are changing auth or permissions
- Read [docs/architecture/auth-and-rbac.md](docs/architecture/auth-and-rbac.md).
- Cross-check [docs/references/permissions-matrix.md](docs/references/permissions-matrix.md).

### If you are changing data model or SQL
- Read [docs/architecture/data-model.md](docs/architecture/data-model.md).
- Read [docs/references/database-reference.md](docs/references/database-reference.md).
- Treat [sheme.sql](sheme.sql) as the checked-in schema bootstrap source.
- Update [docs/generated/db-schema.md](docs/generated/db-schema.md).

### If you are changing Markdown import
- Read [docs/product-specs/markdown-import.md](docs/product-specs/markdown-import.md).
- Preserve the default frontend-import flow unless the user explicitly asks for server-side parsing.

### If you are changing AI chat or note summarization
- Read [docs/product-specs/ai-chat.md](docs/product-specs/ai-chat.md).
- Keep AI answers grounded in note Markdown content rendered or stored by the project.

### If you are changing admin pages or admin APIs
- Read [docs/product-specs/admin-console.md](docs/product-specs/admin-console.md).
- Keep admin routes inside the same Vue project.

## Documentation Rules
- `docs/architecture/*` stores stable structure and current implementation facts.
- `docs/product-specs/*` stores intended product scope, UX expectations, and acceptance rules.
- `docs/references/*` stores lookup material such as API contracts, permissions, glossary, and demo checklists.
- `docs/exec-plans/*` stores versioned task plans and debt tracking.
- `docs/generated/*` stores regenerable factual snapshots.
- `docs/archive/*` stores legacy material only. Do not treat archive files as the primary source of truth.

## Delivery Requirements
- If you change APIs, routes, permissions, or schema assumptions, update the linked docs in the same change.
- In final summaries, preserve:
  1. Architecture decisions
  2. Modified files and key changes
  3. Current verification status with pass/fail commands
  4. Open risks, TODOs, or rollback notes

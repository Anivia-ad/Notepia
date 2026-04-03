# Frontend Architecture

## Purpose
Describe the frontend reality in the repo and the structural constraints future frontend work must respect.

## When to read
Read this before adding pages, routes, admin layouts, Markdown editor flows, or frontend permission UX.

## Source of truth
Derived from repository inspection plus the project constraints in `AGENTS.md`.

## Last updated with
`/docs` agent-first restructure on 2026-03-26.

## Current Reality
- The `frontend/` workspace now contains a checked-in Vue 3 + Vite + TypeScript app.
- `main.ts` mounts `App.vue` and registers Pinia plus Vue Router.
- The project uses `pnpm` and includes scripts for `dev`, `build`, `type-check`, `lint`, and `format`.
- The current source tree is still close to the default starter layout:
  - `src/App.vue`
  - `src/router/index.ts`
  - `src/views/HomeView.vue`
  - `src/views/AboutView.vue`
  - starter components under `src/components/`
  - example store under `src/stores/counter.ts`

## Structural Constraints
- Use a single Vue 3 project for both public pages and admin pages.
- Do not create a standalone admin frontend.
- Frontend route guards may improve UX, but cannot replace backend authorization.
- Markdown import should read `.md` or `.markdown` locally and populate the editor before normal submission.
- Frontend target stack is Vue + TypeScript + Element Plus.
- Markmap.js should be used when note summaries need to be rendered as mind maps.

## Current Route Surface
- `/`
- `/about`

## Target Route Surface
- `/`
- `/login`
- `/note/:id`
- `/publish`
- `/note/:id/chat`
- `/admin`
- `/admin/dashboard`
- `/admin/notes`
- `/admin/courses`

## Gap To Product Target
- No note list, note detail, login, publish, or admin routes are implemented yet.
- No Axios, Element Plus, ECharts, Markdown editor, Spring-AI-facing chat UI, or Markmap integration is present in the checked-in source.
- The frontend exists, but it has not yet been reshaped into the campus-notes product flow.

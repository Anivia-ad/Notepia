# Admin Console

## Purpose
Define the minimum product expectations for the in-project admin console.

## When to read
Read this before implementing admin routes, admin APIs, moderation tables, or dashboard charts.

## Source of truth
Project constraints and archived frontend/product design notes.

## Last updated with
`/docs` agent-first restructure on 2026-03-26.

## Structural Constraint
The admin console must live inside the same Vue project as the public frontend.

## Minimum Admin Scope
- admin route entry and route protection UX
- dashboard with at least 4 statistic cards
- at least 1 chart
- note moderation list
- comment moderation action
- optional course CRUD as P1

## Recommended Routes
- `/admin`
- `/admin/dashboard`
- `/admin/notes`
- `/admin/courses`

## Backend Boundary
- Every `/api/admin/**` endpoint must be enforced on the backend.
- Frontend-only hiding of admin UI is insufficient.

## Preferred UI Direction
- Use Element Plus layout primitives.
- Use `el-table` for moderation-heavy pages.

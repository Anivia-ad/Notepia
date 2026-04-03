# Permissions Matrix

## Purpose
Provide a fast lookup for who can do what, and where that permission must be enforced.

## When to read
Read this before implementing mutations, moderation actions, route guards, or admin UI visibility.

## Source of truth
Project constraints plus archived permission notes; current code does not yet implement most of this matrix.

## Last updated with
`/docs` agent-first restructure on 2026-03-26.

## Role Model
- anonymous visitor
- student: `role = 0`
- admin: `role = 1`

## Permission Matrix

| Capability | Anonymous | Student | Admin | Enforcement layer |
| --- | --- | --- | --- | --- |
| Browse course list | yes | yes | yes | backend API |
| Browse note list/detail | yes | yes | yes | backend API |
| View comments | yes | yes | yes | backend API |
| Login | yes | no | no | backend API |
| Publish note | no | yes | yes | backend login check |
| Edit own note | no | yes | yes | backend service ownership check |
| Delete own note | no | yes | yes | backend service ownership check |
| Publish comment | no | yes | yes | backend login check |
| Delete own comment | no | yes | yes | backend service ownership check |
| Enter admin UI | no | no | yes | frontend guard plus backend APIs |
| Delete any note | no | no | yes | backend `/api/admin/**` |
| Delete any comment | no | no | yes | backend `/api/admin/**` |
| View admin stats | no | no | yes | backend `/api/admin/**` |
| Manage courses in admin | no | no | yes | backend `/api/admin/**` |

## Important Notes
- Frontend route guards improve UX only.
- Real security boundaries live on the backend.
- Ownership checks belong in service logic, not only in UI hiding.

# Tech Debt Tracker

## Purpose
Track repository gaps that matter to future implementation work.

## When to read
Read this before planning large features or when trying to understand why docs and target scope exceed current implementation.

## Source of truth
Derived from repository inspection during the docs restructure on 2026-03-26.

## Last updated with
`/docs` agent-first restructure on 2026-03-26.

## Open Debt
| Area | Debt | Impact |
| --- | --- | --- |
| Backend auth | No login, JWT, or admin interception exists yet | Blocks protected note/comment/admin flows |
| Backend domain coverage | Only course listing API is implemented | MVP is not closed-loop yet |
| Entity alignment | `User` and `Note` fields do not fully match target product model | Future auth and note features will need model cleanup |
| Frontend app | Frontend source now exists, but it is still a starter scaffold rather than the target campus-notes UI | Product routes, admin UI, and Markdown workflows are not yet implemented |
| AI integration | No Spring AI integration, note-grounded chat flow, or Markmap rendering exists yet | The updated course-project target is not implemented |
| Error handling | No unified exception advice was found | Error behavior may be inconsistent once endpoints grow |

## Tracking Rule
When a debt item is resolved or materially changes, update this file in the same change.

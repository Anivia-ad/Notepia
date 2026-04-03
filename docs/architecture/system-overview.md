# System Overview

## Purpose
Describe the project’s top-level shape, current implementation status, and non-negotiable architectural constraints.

## When to read
Read this when you need a fast understanding of what the system is, what exists today, and what boundaries must be preserved.

## Source of truth
Based on the checked-in repository structure, `AGENTS.md`, and current backend code as of 2026-03-26.

## Last updated with
`/docs` agent-first restructure on 2026-03-26.

## Product Shape
This project targets a course-project system centered on course-scoped Markdown notes, exam review materials, and AI-assisted study workflows. The intended closed loop is:
- browse notes by course
- read note details and comments
- publish and edit Markdown notes
- import local Markdown into the editor
- ask AI questions grounded in note content
- generate mind-map style summaries from note content
- provide a lightweight admin console for moderation and stats

## Repository Shape
- `backend/`: Spring Boot + MyBatis service
- `frontend/`: Vue 3 + Vite + TypeScript project
- `docs/`: repository knowledge base

## Current Implementation Reality
- The backend contains one real controller chain: `CourseController -> CourseService -> CourseMapper`.
- The only implemented HTTP endpoint found in code is `GET /api/course`.
- Core entities already exist for `Course`, `Note`, `Comment`, `User`, and `Result`.
- The frontend now exists as a real application scaffold with `main.ts`, `App.vue`, Vue Router, and Pinia wired in.
- The current frontend routes are still starter routes (`/` and `/about`) rather than project-specific note/community routes.
- Auth, JWT parsing, admin interceptors, note APIs, comment APIs, and admin APIs are not implemented in current checked-in code.

## Hard Boundaries
- Frontend and backend remain separated.
- Admin pages must live inside the same Vue project, not a separate frontend.
- Heavy framework substitutions are out of scope unless explicitly requested.
- `/api/admin/**` must be protected on the backend once admin endpoints exist.
- Markdown import should remain lightweight and editor-centered by default.
- AI chat should be grounded in note Markdown content rather than treated as a generic open-domain chatbot.

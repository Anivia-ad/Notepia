# Auth And RBAC

## Purpose
Define authentication and authorization boundaries for the project, clearly separating current reality from target behavior.

## When to read
Read this before implementing login, JWT handling, route guards, interceptors, admin APIs, or ownership checks.

## Source of truth
Project invariants from `AGENTS.md`, archived permission notes, and repository inspection as of 2026-03-26.

## Last updated with
BCrypt password storage policy update on 2026-04-03.

## Current Reality
- No JWT generation or parsing code is implemented in the checked-in backend.
- No login controller, login interceptor, or admin interceptor is present in the current backend code.
- No frontend auth code is checked in.

## Target Auth Model
- Login endpoint: `POST /api/user/login`
- JWT must include:
  - `userId`
  - `role`
- Roles are fixed:
  - `0 = student`
  - `1 = admin`

## Password Handling Rules
- Request passwords may appear as plaintext only at the API boundary and only for immediate verification or hashing.
- Database column `user.password` must store a BCrypt hash string, not plaintext, MD5, or reversible encrypted content.
- Password hashes must never be returned in API responses, logs, or admin statistics payloads.

## Authorization Rules
- Public browsing endpoints may be anonymous.
- Publishing, editing, deleting, and commenting require login.
- `/api/admin/**` must be enforced on the backend.
- Ownership-sensitive actions must validate author ownership in the service layer.
- Frontend admin visibility and route guards are UX helpers only.

## Ownership Rules
- Students may edit or delete only their own notes and comments.
- Admins may moderate and delete across the system.

## Implementation Guidance
- Use Spring Validation on auth DTOs for password presence and format checks.
- Use `PasswordEncoder` with `BCryptPasswordEncoder` in the backend service layer for password hashing and verification.
- Use `passwordEncoder.encode(rawPassword)` before insert or password reset persistence.
- Use `passwordEncoder.matches(rawPassword, storedHash)` during login verification.
- Put JWT parsing and user context extraction into backend infrastructure.
- Put admin checks in a dedicated backend guard/interceptor for `/api/admin/**`.
- Put ownership checks in service methods handling note/comment mutations.

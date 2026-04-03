# Database Reference

## Purpose
Provide a lookup-friendly database guide derived from the checked-in SQL schema, including table responsibilities, key constraints, and deletion behavior.

## When to read
Read this before changing `DB_SECHEME.sql`, adding mappers, writing joins, or implementing features that depend on ownership, moderation, or course-scoped browsing.

## Source of truth
Primary source: [DB_SECHEME.sql](./DB_SECHEME.sql). Secondary sources: `application.yml` and current Java entities.

## Last updated with
Database reference synced to `DB_SECHEME.sql` on 2026-04-03.

## Schema Bootstrap File
- Checked-in schema file: [DB_SECHEME.sql](./DB_SECHEME.sql)
- Database engine assumptions: MySQL 8, InnoDB, `utf8mb4`, `utf8mb4_0900_ai_ci`
- Datasource schema name in backend config: `notes`

## Table Responsibilities
- `user`: accounts, BCrypt password hashes, avatars, and coarse-grained role assignment
- `course`: course taxonomy used to group notes
- `note`: Markdown notes linked to both author and course, with stored total views
- `comment`: note discussion linked to both note and author

## Password Storage Policy
- The schema keeps the column name `user.password`, but the stored value must be a BCrypt hash string.
- Plaintext passwords are request-only values and must not be persisted, echoed in responses, or written to logs.
- The current `VARCHAR(100)` definition is sufficient for standard BCrypt output length.

## Key And Timestamp Conventions
- All primary keys and current foreign key columns use `INT UNSIGNED`.
- `create_time` and `update_time` are required `DATETIME` columns with no schema-level default values.
- Insert and update flows must populate timestamps in application code or mapper input objects.

## Relationship Graph
- `note.user_id -> user.id`
- `note.course_id -> course.id`
- `comment.note_id -> note.id`
- `comment.user_id -> user.id`

## Deletion Semantics
- Deleting a `user` is effectively restricted because child foreign keys do not declare delete cascades.
- Deleting a `course` is effectively restricted because `note.course_id` does not declare delete cascades.
- Deleting a `note` cascades to `comment`.
- Updating parent ids cascades through declared foreign keys.

## Index Strategy
- `user.role` is indexed for role-based filtering or admin-oriented queries.
- `course(name, department)` is uniquely constrained to avoid duplicate course rows in the same department.
- `note` is indexed by `(course_id, create_time)`, `(user_id, create_time)`, and `create_time` for common listing patterns.
- `comment` is indexed by `(note_id, create_time)` and `(user_id, create_time)`.

## Agent Notes
- Prefer treating `DB_SECHEME.sql` as the canonical database design until migration tooling exists.
- If Java entities disagree with SQL, document the mismatch and resolve deliberately rather than silently copying one side.
- If auth is implemented, perform password hashing and verification in the service layer with `BCryptPasswordEncoder` rather than SQL functions or manual MD5 handling.
- If public API behavior depends on delete rules or ownership semantics, cross-check this file with [permissions-matrix.md](./permissions-matrix.md) and [api-contracts.md](./api-contracts.md).

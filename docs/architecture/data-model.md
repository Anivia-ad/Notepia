# Data Model

## Purpose
Document the intended product data model and the gaps between that target and the current checked-in backend entities.

## When to read
Read this before changing entities, MyBatis mappings, schema SQL, or stats queries.

## Source of truth
Project constraints plus [DB_SECHEME.sql](../references/DB_SECHEME.sql), `backend/src/main/java/org/backend/entity/*`, and `application.yml`.

## Last updated with
Schema source renamed to `DB_SECHEME.sql` on 2026-04-03.

## SQL Schema Reality
The checked-in [DB_SECHEME.sql](../references/DB_SECHEME.sql) now defines four concrete MySQL tables:
- `user`
- `course`
- `note`
- `comment`

This SQL is closer to the target MVP model than the current Java entities.
- SQL primary keys and foreign keys use `INT UNSIGNED`.
- `create_time` and `update_time` are `DATETIME NOT NULL` columns with no database defaults or automatic update behavior.

## Target Minimum Tables
- `user(id, username, password, avatar, role)`
- `course(id, name, department)`
- `note(id, title, content, user_id, course_id, view_count, create_time)`
- `comment(id, note_id, user_id, content, create_time)`

Password note:
- `user.password` remains the column name, but its stored value should be a BCrypt hash rather than plaintext.

## Current Entity Reality
- `Course` matches the expected shape closely and includes `createTime` and `updateTime`.
- `Comment` includes `id`, `noteId`, `userId`, `content`, `createTime`, `updateTime`.
- `Note` currently has `id`, `title`, `content`, `userId`, `createTime`, `updateTime`, but no `courseId` or `viewCount`.
- `User` currently uses `isAdmin` instead of the target numeric `role`, and contains `creaTime` rather than `createTime`.

## Important SQL vs Entity Mismatches
- SQL `user.role` is the canonical role field, but Java `User` still uses `isAdmin`.
- SQL `note.user_id` and `comment.user_id` are `INT UNSIGNED`, but Java `Note.userId` is currently a `String`.
- SQL `note` already includes `course_id` and `view_count`, but Java `Note` does not.
- SQL includes foreign keys and index strategy that are not yet reflected in dedicated repository docs or mapper coverage.

## Mapping Rules
- Database columns should use underscore naming.
- Java fields should use camelCase.
- MyBatis underscore-to-camel-case is enabled.

## Notes For Future Alignment
- If auth is implemented, prefer converging `User` toward `role` rather than keeping a boolean admin flag.
- If auth is implemented, treat `User.password` as a BCrypt hash string and perform verification through `PasswordEncoder.matches(...)` rather than SQL-side plaintext comparison.
- Because SQL does not define timestamp defaults, insert and update flows must populate `create_time` and `update_time` explicitly.
- If note browsing by course and note detail stats are implemented, add the missing `courseId` and `viewCount` fields to note-related storage and mappings.
- Do not add attachment tables or object storage metadata unless explicitly requested.

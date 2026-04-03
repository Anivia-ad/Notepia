# DB Schema Snapshot

## Purpose
Provide a compact factual snapshot of current entity and schema expectations for quick agent lookup.

## When to read
Read this before touching entities, SQL, or database-related docs.

## Source of truth
Derived from [DB_SECHEME.sql](../references/DB_SECHEME.sql), `backend/src/main/java/org/backend/entity/*`, `application.yml`, and current mapper XML.

## Last updated with
Updated from `DB_SECHEME.sql` and backend code on 2026-04-03.

## Current Data Source Facts
- database: MySQL
- schema name in datasource URL: `notes`
- camel-case mapping: enabled
- schema bootstrap file: `docs/references/DB_SECHEME.sql`
- password storage policy: `user.password` stores BCrypt hashes only
- timestamp defaults: `create_time` and `update_time` have no database defaults

## SQL Table Snapshot

### `user`
| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | `INT UNSIGNED` | no | auto increment | primary key |
| `username` | `VARCHAR(50)` | no | none | unique |
| `password` | `VARCHAR(100)` | no | none | BCrypt password hash only; do not store plaintext or MD5 |
| `avatar` | `VARCHAR(255)` | yes | `NULL` | avatar URL |
| `role` | `TINYINT UNSIGNED` | no | `0` | `0=regular user/student`, `1=admin` |
| `create_time` | `DATETIME` | no | none | application must set value |
| `update_time` | `DATETIME` | no | none | application must set value |

Indexes:
- primary key: `id`
- unique: `uk_user_username(username)`
- secondary: `idx_user_role(role)`

### `course`
| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | `INT UNSIGNED` | no | auto increment | primary key |
| `name` | `VARCHAR(100)` | no | none | |
| `department` | `VARCHAR(100)` | no | none | |
| `create_time` | `DATETIME` | no | none | application must set value |
| `update_time` | `DATETIME` | no | none | application must set value |

Indexes:
- primary key: `id`
- unique: `uk_course_name_department(name, department)`

### `note`
| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | `INT UNSIGNED` | no | auto increment | primary key |
| `title` | `VARCHAR(200)` | no | none | |
| `content` | `LONGTEXT` | no | none | Markdown body |
| `user_id` | `INT UNSIGNED` | no | none | author id |
| `course_id` | `INT UNSIGNED` | no | none | course id |
| `view_count` | `INT UNSIGNED` | no | `0` | total views |
| `create_time` | `DATETIME` | no | none | application must set value |
| `update_time` | `DATETIME` | no | none | application must set value |

Indexes:
- primary key: `id`
- secondary: `idx_note_course_time(course_id, create_time)`
- secondary: `idx_note_user_time(user_id, create_time)`
- secondary: `idx_note_create_time(create_time)`

Foreign keys:
- `fk_note_user`: `user_id -> user.id`, `ON UPDATE CASCADE`, delete rule not explicitly declared in SQL
- `fk_note_course`: `course_id -> course.id`, `ON UPDATE CASCADE`, delete rule not explicitly declared in SQL

### `comment`
| Column | Type | Null | Default | Notes |
| --- | --- | --- | --- | --- |
| `id` | `INT UNSIGNED` | no | auto increment | primary key |
| `note_id` | `INT UNSIGNED` | no | none | note id |
| `user_id` | `INT UNSIGNED` | no | none | comment author id |
| `content` | `TEXT` | no | none | |
| `create_time` | `DATETIME` | no | none | application must set value |
| `update_time` | `DATETIME` | no | none | application must set value |

Indexes:
- primary key: `id`
- secondary: `idx_comment_note_time(note_id, create_time)`
- secondary: `idx_comment_user_time(user_id, create_time)`

Foreign keys:
- `fk_comment_note`: `note_id -> note.id`, `ON DELETE CASCADE`, `ON UPDATE CASCADE`
- `fk_comment_user`: `user_id -> user.id`, `ON UPDATE CASCADE`, delete rule not explicitly declared in SQL

## Entity Snapshot

### `Course`
| Field | Type |
| --- | --- |
| `id` | `Integer` |
| `name` | `String` |
| `department` | `String` |
| `createTime` | `LocalDateTime` |
| `updateTime` | `LocalDateTime` |

### `Note`
| Field | Type |
| --- | --- |
| `id` | `Integer` |
| `title` | `String` |
| `content` | `String` |
| `userId` | `String` |
| `createTime` | `LocalDateTime` |
| `updateTime` | `LocalDateTime` |

### `Comment`
| Field | Type |
| --- | --- |
| `id` | `Integer` |
| `noteId` | `Integer` |
| `userId` | `Integer` |
| `content` | `String` |
| `createTime` | `LocalDateTime` |
| `updateTime` | `LocalDateTime` |

### `User`
| Field | Type |
| --- | --- |
| `id` | `Integer` |
| `username` | `String` |
| `password` | `String (BCrypt hash)` |
| `avatar` | `String` |
| `isAdmin` | `boolean` |
| `creaTime` | `LocalDateTime` |
| `updateTime` | `LocalDateTime` |

## Mapper Snapshot
- `CourseMapper.findAll`
  - SQL: `select id, name, department, create_time, update_time from course`

## SQL vs Code Mismatches
- SQL `user.role` exists, but Java `User` still uses `isAdmin`.
- Java `User` contains `creaTime`, while SQL uses `create_time`.
- Auth code is not implemented yet, but `user.password` is now documented as BCrypt hash storage rather than plaintext.
- SQL timestamps have no defaults, so backend writes must set `create_time` and `update_time` explicitly.
- SQL `note` includes `course_id` and `view_count`, but Java `Note` does not.
- SQL `note.user_id` is numeric, while Java `Note.userId` is currently `String`.

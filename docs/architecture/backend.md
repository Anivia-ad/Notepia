# Backend Architecture

## Purpose
Capture the current backend implementation shape and the layering rules future backend work should follow.

## When to read
Read this before adding controllers, mappers, services, interceptors, exception handlers, or SQL-heavy features.

## Source of truth
Derived from `backend/src/main/java`, `backend/src/main/resources`, and current mapper XML files.

## Last updated with
`/docs` agent-first restructure on 2026-03-26.

## Current Backend Stack
- Java 17+
- Spring Boot application under `org.backend`
- MyBatis with XML mappers
- MySQL datasource configured via environment variables
- Unified `Result` response wrapper

## Target Backend Direction
- Continue with Java + Spring Boot + MyBatis as the core service stack.
- Add Spring AI when AI note-chat and summarization flows are implemented.
- Keep note retrieval, ownership checks, and stats queries in the normal service and MyBatis layers.
- Use AI orchestration on top of note content, not as a replacement for the existing persistence and API layers.

## Current Package Shape
- `controller/`
- `entity/`
- `mapper/`
- `service/`
- `service/impl/`

## Implemented Flow Today
- `GET /api/course`
- Controller: `CourseController`
- Service: `CourseService` and `CourseServiceImpl`
- Mapper: `CourseMapper`
- SQL: `CourseMapper.xml`

## Configuration Facts
- MyBatis `map-underscore-to-camel-case: true`
- Datasource points to MySQL schema `notes`
- Multipart upload limits are configured, even though no file-upload API is currently implemented

## Expected Layering
- `entity`: persistence and transport-friendly domain objects
- `mapper` + XML: database access and complex SQL
- `service`: business rules, ownership checks, orchestration
- `controller`: HTTP mapping and response shaping

## Rules For Future Work
- Prefer XML for joins, moderation queries, and stats aggregation.
- Keep login, admin checks, and ownership checks out of the frontend-only layer.
- Add exception handling and interceptors as backend infrastructure instead of repeating logic in controllers.
- Update API docs and generated schema snapshots when public backend behavior changes.

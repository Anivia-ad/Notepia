# API Contracts

## Purpose
Provide a lookup-oriented view of current backend endpoints and target API surface without mixing them together.

## When to read
Read this when integrating frontend requests, implementing new controllers, or checking whether an endpoint already exists.

## Source of truth
Current backend code under `backend/src/main/java` and archived API notes.

## Last updated with
BCrypt password handling notes added on 2026-04-03.

## Response Envelope
All implemented backend responses currently use `Result`:

| Field | Type | Meaning |
| --- | --- | --- |
| `code` | number | `1` success, `0` failure |
| `message` | string | response message |
| `data` | any | payload |

## Implemented Endpoints

### Course
| Method | Path | Status | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/course` | implemented | Returns all courses via `CourseController.list()` |

### Implemented Notes
- No login validation is present on the current course endpoint.
- No admin enforcement is present in current code.
- No global exception wrapper beyond explicit `Result` returns was found.

## Target MVP Endpoints

### Auth
| Method | Path | Target status |
| --- | --- | --- |
| `POST` | `/api/user/login` | planned MVP |

Auth notes:
- `POST /api/user/login` should accept the request password as input only, then verify it against the BCrypt hash stored in `user.password`.
- Any future registration or password-reset endpoint must hash the submitted password with BCrypt before persistence.
- Auth responses must never return the `password` field or its stored hash.

### Course
| Method | Path | Target status |
| --- | --- | --- |
| `GET` | `/api/course` | implemented and keep |
| `GET` | `/api/admin/course` | planned P1 |
| `POST` | `/api/admin/course` | planned P1 |
| `PUT` | `/api/admin/course/{id}` | planned P1 |
| `DELETE` | `/api/admin/course/{id}` | planned P1 |

### Note
| Method | Path | Target status |
| --- | --- | --- |
| `GET` | `/api/note` | planned MVP |
| `GET` | `/api/note/{id}` | planned MVP |
| `POST` | `/api/note` | planned MVP |
| `PUT` | `/api/note/{id}` | planned MVP |
| `DELETE` | `/api/note/{id}` | planned MVP |

### Comment
| Method | Path | Target status |
| --- | --- | --- |
| `GET` | `/api/note/{noteId}/comments` | planned MVP |
| `POST` | `/api/comment` | planned MVP |
| `DELETE` | `/api/comment/{id}` | planned extension |

### Admin Moderation And Stats
| Method | Path | Target status |
| --- | --- | --- |
| `GET` | `/api/admin/stats` | planned MVP |
| `DELETE` | `/api/admin/note/{id}` | planned MVP |
| `DELETE` | `/api/admin/comment/{id}` | planned MVP |

## Markdown Import Contract
- Default behavior is frontend-only import.
- No server-side import endpoint exists in current code.
- A server endpoint is optional and only justified by explicit user request.

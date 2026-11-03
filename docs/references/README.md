# References Index

## Purpose

This directory stores lookup material for APIs, permissions, testing, database references, diagrams, demo data, and project reports. Start here when you need a reference document but are not sure which file is canonical.

## Canonical Documents

| Area | Primary Document | When To Use |
| --- | --- | --- |
| API contracts | [api-contracts.md](./api-contracts.md) | Check public request/response behavior before changing frontend or backend APIs. |
| API list by epic | [api-list-by-epic.md](./api-list-by-epic.md) | Find APIs grouped by delivery story or epic. |
| Permissions | [permissions-matrix.md](./permissions-matrix.md) | Check student/admin access rules and route/API boundaries. |
| Frontend page design | [frontend-page-design-list.md](./frontend-page-design-list.md) | Plan frontend design drafts by route and UI state. |
| Testing strategy | [testing-strategy.md](./testing-strategy.md) | Check test tools, conventions, ApiFox flow, and verification commands. |
| Testing report | [testing-report.md](./testing-report.md) | Find demo evidence and test coverage by Epic/Story. |
| Content compliance operations | [content-compliance-operations.md](./content-compliance-operations.md) | Operate runtime reloads, diagnose failures, and verify safe fallback behavior. |
| Demo checklist | [demo-checklist.md](./demo-checklist.md) | Prepare course-project demonstration steps. |
| Glossary | [glossary.md](./glossary.md) | Confirm shared product and technical terms. |
| Utility/component reference | [utils-and-components.md](./utils-and-components.md) | Check frontend utilities and shared component usage. |

## Database And Data References

| Document | Purpose |
| --- | --- |
| [database-reference.md](./database-reference.md) | Compatibility entry that points to the maintained database reference under `数据库/`. |
| [数据库/database-reference.md](./数据库/database-reference.md) | Current database guide, table responsibilities, constraints, deletion semantics, and index notes. |
| [database-table-structure.md](./database-table-structure.md) | Table-structure tables for report writing. |
| [queries-schema.md](./queries-schema.md) | Parsed schema reference from `queries.sql`. |
| [queries.sql](./queries.sql) | SQL schema/data reference snapshot kept at the root for legacy links. |
| [数据库/queries.sql](./数据库/queries.sql) | Database-folder SQL snapshot used with database diagrams and local ER materials. |
| [database-view-design.md](./database-view-design.md) | Database view design notes. |
| [core-data-list.md](./core-data-list.md) | Core data list for design/report sections. |
| [data-flow-and-dictionary.md](./data-flow-and-dictionary.md) | Data flow and dictionary material. |
| [local-er-diagrams.md](./local-er-diagrams.md) | Local ER diagram explanations in Markdown. |

## Feature And Technical Reports

| Document | Purpose |
| --- | --- |
| [github-oauth-login.md](./github-oauth-login.md) | GitHub OAuth login implementation reference. |
| [oauth-class-diagram.md](./oauth-class-diagram.md) | OAuth multi-platform login UML class diagram and relationship specification. |
| [verification-code-technical-report.md](./verification-code-technical-report.md) | Email verification-code design and implementation notes. |
| [个人中心安全设置技术报告.md](./个人中心安全设置技术报告.md) | Personal center and security-settings technical report. |
| [spring-cache-note-list-pagination.md](./spring-cache-note-list-pagination.md) | Spring Cache notes for list pagination and invalidation. |
| [java-backend-evolution-roadmap.md](./java-backend-evolution-roadmap.md) | Backend learning/evolution roadmap material. |
| [git-merge-ancestor-branch-note.md](./git-merge-ancestor-branch-note.md) | Git branch ancestry note. |
| [mise-setup.md](./mise-setup.md) | Setup guide for mise-based local tooling. |

## Product, Planning, And Submission Materials

| Document | Purpose |
| --- | --- |
| [use-cases.md](./use-cases.md) | Use-case descriptions for product/report writing. |
| [story-completion-tracker.md](./story-completion-tracker.md) | Story completion tracking material. |
| [PLAN.md](./PLAN.md) | AI summary and mind-map implementation plan using Tencent Cloud agent platform. |
| [Note_19（第三章）._SpringBoot3-账号密码登录：领域模型设计与完整实现.md](./Note_19（第三章）._SpringBoot3-账号密码登录：领域模型设计与完整实现.md) | Long-form chapter/report material for account-password login. |

## Demo Data, SQL, And Markdown Samples

| File | Purpose |
| --- | --- |
| [notepia.sql](./notepia.sql) | Larger Notepia SQL dump/reference. |
| [note-seed-20.sql](./note-seed-20.sql) | Seed data for note demos. |
| [markdown-render-demo-note.sql](./markdown-render-demo-note.sql) | Seed/demo SQL for Markdown rendering. |
| [discrete-math-markdown-demo.md](./discrete-math-markdown-demo.md) | Markdown demo note content. |
| [mermaid-render-demo-note.md](./mermaid-render-demo-note.md) | Mermaid rendering demo content. |
| [console_13.sql](./console_13.sql) | Submitted schema snapshot referenced by older database docs. |

## Diagrams And Assets

| Path | Purpose |
| --- | --- |
| [diagrams/](./diagrams/) | Draw.io and text sources for system design diagrams. |
| [数据库/](./数据库/) | Database-focused ER diagrams, schema notes, and SQL snapshots. |
| [OAuth流程.png](./OAuth流程.png) | OAuth flow image. |
| [screenshots/](./screenshots/) | Canonical screenshot location for testing evidence. |
| [测试/](./测试/) | Legacy testing evidence bundle and exported screenshots. Keep for submitted materials. |

## Maintenance Rules

- Prefer linking to canonical root documents unless a subfolder document is explicitly the maintained source.
- Keep root compatibility entries when older docs already link to them.
- Do not move screenshot evidence casually; reports may reference exact paths.
- If an API, permission, route, or schema changes, update the relevant document in the same change.
- New reference files should use UTF-8 without BOM and CRLF line endings.

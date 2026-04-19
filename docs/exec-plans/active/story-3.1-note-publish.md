# Story 3.1: 发布笔记接口

Status: done

## Story

作为已登录学生，
我希望可以发布一篇归属于课程的 Markdown 笔记，
以便系统从只读浏览进入真实内容创作闭环。

## Acceptance Criteria

1. 后端提供 `POST /api/note`，仅登录用户可访问。
2. 请求字段至少包含 `title`、`content`、`courseId`。
3. 后端从 `UserContextHolder` 或等价当前用户上下文读取 `userId`，不能信任前端传入作者 ID。
4. 发布前校验课程存在；课程不存在时返回清晰失败响应。
5. 标题和正文不能为空，字段校验失败返回统一 `Result.error(...)` 响应。
6. 成功发布后写入 `note.title`、`note.content`、`note.user_id`、`note.course_id`、`view_count = 0`、`create_time`、`update_time`。
7. 成功响应返回新笔记 ID，或返回可供前端跳转详情页的最小载荷。
8. API 行为变更后同步更新 `docs/references/api-contracts.md`、`docs/references/permissions-matrix.md`；如字段或 SQL 假设变化，同步更新 `docs/architecture/data-model.md` 和 `docs/generated/db-schema.md`。

## Tasks / Subtasks

- [x] 后端发布请求模型与响应模型 (AC: 2, 5, 7)
  - [x] 新增发布请求 DTO `NoteCreateRequest`。
  - [x] 成功响应通过 `NoteCreateResponse` 返回新建笔记 ID。
- [x] 后端发布业务链路 (AC: 1, 3, 4, 6)
  - [x] 在 `NoteController` 增加 `@PostMapping`。
  - [x] 在 `NoteService` / `NoteServiceImpl` 增加创建方法。
  - [x] 在 `NoteMapper` / `NoteMapper.xml` 增加插入 SQL。
  - [x] 复用登录拦截器提供的当前用户上下文，不接收前端作者 ID。
  - [x] 校验 `courseId` 对应课程存在。
- [x] 文档与权限 (AC: 8)
  - [x] 更新 API 契约中的 `POST /api/note` 当前状态、请求字段和响应字段。
  - [x] 更新权限矩阵，标记发布笔记业务接口已实现并通过前后端联调验收。
  - [x] 同步数据模型和生成 schema 文档中的发布链路说明。
- [x] 验证
  - [x] 后端测试通过，或记录无法执行的环境前提。2026-04-18 当前尝试 `mvnw.cmd test` 失败于 wrapper 启动错误，系统 `mvn` 不可用。
  - [x] 手工验收匿名请求返回 `401`。
  - [x] 手工验收有效学生 Token 可发布笔记。
  - [x] 手工验收创建后可通过 `GET /api/note/{id}` 读取 Markdown 正文。

### Review Findings

- [x] [Review][Patch] Sprint 状态未同步 Story 3.1 完成状态 [_bmad-output/implementation-artifacts/sprint-status.yaml:19]

## Dev Notes

### Current Implementation Facts

- 当前 `LoginInterceptor` 已覆盖 `POST /api/note**`，匿名发布应被拦截为 `401`。
- 当前 `GET /api/note` 与 `GET /api/note/{id}` 已落地，可用于发布后的列表和详情验收。
- 当前 `Note` 实体包含 `title`、`content`、`userId`、`courseId`、`viewCount`、`createTime`、`updateTime`。
- 当前 SQL 快照中时间字段没有数据库默认值，插入时必须显式写入 `create_time` 与 `update_time`。
- 当前 `App.vue` 已展示“发布笔记”入口并指向 `/note/publish`，`router/index.ts` 已注册该路由并加上 `meta.requireAuth`；正式发布页已在 Story 3.4 中部分落地。
- 当前前端发布页已落地并通过前后端联调；编辑模式拆分到 Story 3.2。
- Story 2.4 浏览量支持已随详情接口落地；本 Story 新建笔记只需初始化 `viewCount = 0`，不需要额外处理浏览量递增。
- 2026-04-18 当前 main 工作区代码核对确认：`POST /api/note` 后端链路已实现，包括请求校验、当前用户读取、课程存在性校验、插入 `note` 表、初始化 `viewCount = 0`、写入 `createTime` / `updateTime` 和返回新笔记 ID。
- 2026-04-19 前后端联调测试确认：有效学生可通过发布页调用 `POST /api/note` 创建笔记，成功后跳转到详情页，并可通过 `GET /api/note/{id}` 读取 Markdown 正文；匿名访问 `/note/publish` 由前端登录守卫引导登录。

### Boundary Guidance

- 不要引入对象存储、附件中心或网盘式 Markdown 导入能力。
- 不要信任请求体中的 `userId`、`username`、`role`。
- 不要在本 Story 合并编辑或删除逻辑；这些仍属于 Story 3.2、3.3。
- 失败响应应走现有 `BusinessException` / `GlobalExceptionHandler` 机制。

### References

- [Source: docs/exec-plans/active/campus-notes-mvp-epics-stories.md#story-31-笔记发布接口]
- [Source: docs/exec-plans/active/campus-notes-mvp-sprint-plan.md#sprint-2笔记创作闭环]
- [Source: docs/references/story-completion-tracker.md#建议下一步]
- [Source: docs/references/api-contracts.md#笔记]
- [Source: docs/references/permissions-matrix.md#权限矩阵]
- [Source: docs/architecture/backend.md#当前已落地流程]
- [Source: docs/architecture/data-model.md#后续对齐说明]

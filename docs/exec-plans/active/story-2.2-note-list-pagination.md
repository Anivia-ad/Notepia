# Story 2.2: 笔记列表接口与分页

Status: done

Completion note: Ultimate context engine analysis completed - comprehensive developer guide created.

## Story

作为学生或匿名访客，
我希望按分页浏览课程下或全站的 Markdown 笔记列表，
以便从课程入口继续查看同学分享的学习资料，并为后续笔记详情页建立入口。

## Acceptance Criteria

1. 后端提供 `GET /api/note`，公开可访问，不要求登录。
2. 接口支持分页参数，至少支持 `page` 和 `pageSize`；可选支持 `courseId` 用于从课程页筛选笔记。
3. 接口返回 `Result.success(data)` 包装的数据，其中 `data` 必须包含分页总数和当前页列表。
4. 列表项返回笔记基础展示字段：`id`、`title`、`courseId`、`courseName`、`userId`、`username`、`viewCount`、`createTime`。
5. 列表接口不得返回 `note.content` 全量 Markdown 正文，避免列表页载荷过大；正文留给 Story 2.3 的详情接口。
6. 查询 SQL 使用 `note` 关联 `course`、`user`，按 `note.create_time` 倒序排列，并优先放在 MyBatis XML 中。
7. 前端新增 `/notes` 页面，调用 `GET /api/note` 并展示分页笔记列表、加载态、空状态和错误反馈。
8. 课程列表页的 `查看笔记` 按钮改为跳转到 `/notes?courseId={course.id}`，处理 Story 2.1 遗留的无行为按钮问题。
9. 前端请求继续复用 `frontend/src/utils/request.ts` 的 `get<T>()` 封装，不绕过现有 Axios 拦截器。
10. API 行为变更后同步更新 `docs/references/api-contracts.md`；如果实现中调整数据结构或实体映射，也同步更新 `docs/generated/db-schema.md`。

## Tasks / Subtasks

- [x] 后端笔记分页查询链路 (AC: 1, 2, 3, 4, 5, 6)
  - [x] 新增 `NoteController`，路径使用 `@RequestMapping("/api/note")`，`@GetMapping` 处理列表查询。
  - [x] 新增 `NoteService` / `NoteServiceImpl`，承载分页参数默认值、边界处理和 mapper 调用。
  - [x] 新增 `NoteMapper` 和 `NoteMapper.xml`，XML 中实现 `note`、`course`、`user` 联表查询。
  - [x] 新增列表响应 VO，例如 `NoteListItemVO`，避免直接返回 `Note` 实体并暴露 `content`。
  - [x] 新增分页响应结构，例如 `PageResult<T>`，至少包含 `total` 和 `rows`；也可命名为 `PageVO<T>`，但需在前后端类型中保持一致。
  - [x] 复用 `pagehelper-spring-boot-starter`，不要手写 `limit` / `offset` 分页逻辑，除非实际构建发现 PageHelper 与 Spring Boot 4 / MyBatis starter 当前版本不兼容。

- [x] 前端笔记列表页面 (AC: 7, 8, 9)
  - [x] 新增 `frontend/src/types/note.ts`，声明列表项和分页响应类型。
  - [x] 新增 `frontend/src/api/note.ts`，使用 `get<PageResult<NoteListItem>>('/note', { params })` 风格封装列表请求。
  - [x] 新增 `frontend/src/views/users/NoteListView.vue`，读取 route query 中的 `courseId`、`page`、`pageSize` 并触发查询。
  - [x] 在 `frontend/src/router/index.ts` 注册 `/notes` 路由。
  - [x] 修改 `frontend/src/views/users/CourseListView.vue` 中 `查看笔记` 按钮为路由跳转到对应课程笔记列表。
  - [x] 列表项详情入口保留为 Story 2.3 范围；当前不跳转到未注册详情路由。

- [x] 文档与验收 (AC: 10)
  - [x] 更新 `docs/references/api-contracts.md`，加入 `GET /api/note` 的请求参数、响应结构和公开访问说明。
  - [x] 修正 `docs/generated/db-schema.md` 中已过时的实体快照。
  - [x] 核对 `docs/references/permissions-matrix.md`；本 Story 的列表查询保持匿名可访问。

- [ ] 验证
  - [x] 后端测试通过：2026-04-13 使用临时 `JWT_SECRET`、`DB_USER`、`DB_PASSWORD` 环境变量执行 Maven `test` 通过；不设置 `JWT_SECRET` 时 Spring 测试上下文会因配置占位符缺失失败。
  - [x] 前端构建通过：2026-04-13 执行 `pnpm run build` 通过；Vite 仍提示 chunk size warning。
  - [ ] 手工验收 `GET /api/note?page=1&pageSize=10` 和 `GET /api/note?courseId={id}&page=1&pageSize=10`。
  - [ ] 手工验收 `/courses` 点击 `查看笔记` 能进入 `/notes?courseId={id}` 并加载列表。

### Review Findings

- [x] [Review][Patch] 笔记列表作者字段返回为 `userName`，不满足验收字段 `username`，前端会读取不到作者名 [`backend/src/main/java/org/backend/vo/NoteListItemVO.java:22`]
- [x] [Review][Patch] 接口契约文档把列表项字段写成 `userName`，与 Story 2.2 AC4 的 `username` 不一致 [`docs/references/api-contracts.md:65`]
- [x] [Review][Defer] 顶部导航仍保留 `/about` 死链 [`frontend/src/App.vue:12`] — 2026-04-13 已收尾，导航改为 `/notes`

## Dev Notes

### Current Implementation Facts

- 后端包名为 `org.backend`，当前已存在 `controller`、`service`、`service.impl`、`mapper`、`entity`、`dto`、`vo`、`interceptor`、`utils` 分层。
- 当前真实课程列表链路为 `CourseController` -> `CourseService` / `CourseServiceImpl` -> `CourseMapper` -> `CourseMapper.xml`，Story 2.2 应沿用这个分层形态。
- 当前统一响应类为 `org.backend.entity.Result`，成功响应通过 `Result.success(data)` 返回，字段为 `code`、`message`、`data`。
- 当前 `Note` 实体已经包含 `id`、`title`、`content`、`userId`、`courseId`、`viewCount`、`createTime`、`updateTime`。`docs/generated/db-schema.md` 与 `docs/architecture/data-model.md` 已在 2026-04-13 按该代码事实修正。
- `backend/pom.xml` 已有 `pagehelper-spring-boot-starter:2.1.1`，分页优先复用它；不要新增 MyBatis-Plus、RuoYi 或 Spring Security。
- `frontend/src/utils/request.ts` 已建立 Axios 实例、`/api` baseURL、认证 header 注入和 `get<T>()` 方法。
- `frontend/src/api/course.ts` 已用 `listCourse()` 调用 `get<Course[]>('/course')`；笔记 API 应保持相同风格。
- `frontend/src/router/index.ts` 当前只注册 `/` 和 `/courses`；新增 `/notes` 时要检查 `App.vue` 导航是否仍指向已删除或未注册路由。

### API Contract Guidance

建议接口形态：

```http
GET /api/note?page=1&pageSize=10&courseId=1
```

建议响应形态：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "total": 100,
    "rows": [
      {
        "id": 1,
        "title": "第一章学习笔记",
        "courseId": 1,
        "courseName": "Java 程序设计",
        "userId": 2,
        "username": "student01",
        "viewCount": 0,
        "createTime": "2026-04-12T10:30:00"
      }
    ]
  }
}
```

分页参数规则：

- `page` 默认 `1`，小于 `1` 时按 `1` 处理。
- `pageSize` 默认 `10`，建议限制最大值为 `50`，避免列表查询被大页码拖垮。
- `courseId` 可为空；为空时返回全站笔记列表，不为空时只返回该课程下笔记。
- 参数校验失败时优先返回清晰错误，不要抛出未处理异常；项目暂未落全局异常处理时，可在 Service 或 Controller 层保持保守处理。

### SQL / Data Guidance

- SQL schema 中 `note` 已包含 `course_id`、`user_id`、`view_count`、`create_time`、`update_time`，并有 `idx_note_course_time(course_id, create_time)` 和 `idx_note_create_time(create_time)` 索引，适合本 Story 的列表排序和课程筛选。
- 列表查询需要联表：
  - `note.course_id = course.id`
  - `note.user_id = user.id`
- 查询字段只选择列表页需要的列，不选择 `note.content`。
- 推荐排序：`order by n.create_time desc, n.id desc`，避免同一时间戳下翻页顺序不稳定。
- 如果数据库存在用户表字段 `role`，不要在本 Story 扩展用户权限模型；本 Story 只读公开列表。

### Frontend Guidance

- 页面位置建议使用 `frontend/src/views/users/NoteListView.vue`，保持与 `CourseListView.vue` 同一用户侧目录。
- 课程列表的 `查看笔记` 是本 Story 的入口，建议使用 `RouterLink` 或 `router.push({ path: '/notes', query: { courseId: course.id } })`。
- `/notes` 页面建议保留“全部笔记”能力：没有 `courseId` 时展示全站分页列表。
- 页面至少覆盖四种状态：加载中、错误、空列表、正常列表。
- `el-pagination` 的页码变化要同步 URL query 或至少同步组件状态；如果同步 URL query，需要避免 watcher 和 router push 造成重复请求。
- 详情页属于 Story 2.3。若当前实现详情按钮，必须避免跳到未注册路由造成空白页；可以先禁用详情入口或显示“详情页待开放”。

### Previous Story Intelligence

- Story 2.1 已完成 `/courses` 页面和 `GET /api/course` 接入，最近提交为 `fa048a2 feat(frontend): 接入课程列表页面`。
- Story 2.1 遗留两个 P2 问题已收尾：课程卡片 `查看笔记` 按钮已接到 `/notes?courseId=`；`App.vue` 的 `/about` 死链已在 2026-04-13 改为 `/notes` 导航。
- 前端构建在 Story 2.1 已通过，新增路由和页面后必须重新运行构建，避免 Vue Router 或类型定义回归。

### Project Structure Notes

- 后端新增文件建议：
  - `backend/src/main/java/org/backend/controller/NoteController.java`
  - `backend/src/main/java/org/backend/service/NoteService.java`
  - `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
  - `backend/src/main/java/org/backend/mapper/NoteMapper.java`
  - `backend/src/main/java/org/backend/vo/NoteListItemVO.java`
  - `backend/src/main/java/org/backend/vo/PageResult.java`
  - `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
- 前端新增或修改文件建议：
  - `frontend/src/api/note.ts`
  - `frontend/src/types/note.ts`
  - `frontend/src/views/users/NoteListView.vue`
  - `frontend/src/router/index.ts`
  - `frontend/src/views/users/CourseListView.vue`
- 文档文件：
  - `docs/references/api-contracts.md`
  - `docs/generated/db-schema.md`（仅当实现确认实体/映射事实变化或修正旧快照时）
  - `docs/references/story-completion-tracker.md`（实现完成后再更新状态；创建 story 文件本身不代表功能完成）

### Testing Requirements

- 后端至少验证：
  - `GET /api/note` 匿名可访问。
  - `GET /api/note?page=1&pageSize=10` 返回 `total` 和 `rows`。
  - `GET /api/note?courseId={id}&page=1&pageSize=10` 只返回指定课程笔记。
  - 返回列表项不包含 `content`。
- 前端至少验证：
  - `pnpm run build` 通过。
  - `/courses` 的 `查看笔记` 能进入 `/notes?courseId={id}`。
  - `/notes` 能展示分页、空状态、错误状态。
- 如果本地数据库没有笔记样例，需要在验收记录中说明数据前提；不要把“空列表正常返回”误写成“有数据展示已验证”。

### References

- [Source: docs/exec-plans/active/campus-notes-mvp-epics-stories.md#story-22-笔记列表接口与分页]
- [Source: docs/exec-plans/active/campus-notes-mvp-sprint-plan.md#sprint-1认证--公共浏览基础]
- [Source: docs/references/story-completion-tracker.md#story-表格]
- [Source: docs/references/api-contracts.md#目标-mvp-接口]
- [Source: docs/references/permissions-matrix.md#权限矩阵]
- [Source: docs/architecture/backend.md#当前分层现实]
- [Source: docs/architecture/frontend.md#当前现实]
- [Source: docs/generated/db-schema.md#sql-表快照]
- [Source: docs/references/console_13.sql]
- [Source: backend/pom.xml]
- [Source: backend/src/main/java/org/backend/entity/Note.java]
- [Source: frontend/src/utils/request.ts]
- [Source: frontend/src/views/users/CourseListView.vue]

## Dev Agent Record

### Agent Model Used

TBD by dev agent

### Debug Log References

### Completion Notes List

- 2026-04-12: 修复接口契约文档中的笔记列表作者字段命名，将 `userName` 改为 `username`；`/about` 导航死链继续按 review 结论 defer。
- 2026-04-12: 复审确认 Story 2.2 笔记列表作者字段已在后端 VO、Mapper、前端类型和 API 契约中统一为 `username`。
- 2026-04-13: 对齐当前代码和文档状态，确认 Story 2.2 主链路已完成；`/about` 死链 deferred work 已改为 `/notes` 导航，下一 Story 明确为 2.3 笔记详情。

### File List

- backend/src/main/java/org/backend/vo/NoteListItemVO.java
- backend/src/main/java/org/backend/vo/PageResult.java
- backend/src/main/java/org/backend/dto/NotePageQueryParam.java
- backend/src/main/java/org/backend/controller/NoteController.java
- backend/src/main/java/org/backend/service/NoteService.java
- backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java
- backend/src/main/java/org/backend/mapper/NoteMapper.java
- backend/src/main/resources/org/backend/mapper/NoteMapper.xml
- frontend/src/api/note.ts
- frontend/src/types/note.ts
- frontend/src/types/pageResult.ts
- frontend/src/views/users/NoteListView.vue
- frontend/src/views/users/CourseListView.vue
- frontend/src/router/index.ts
- frontend/src/App.vue
- docs/references/api-contracts.md
- docs/generated/db-schema.md
- docs/references/permissions-matrix.md
- docs/references/story-completion-tracker.md
- _bmad-output/implementation-artifacts/deferred-work.md

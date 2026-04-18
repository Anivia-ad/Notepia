# Story 2.3: 笔记详情页与详情接口

Status: done

## Story

作为学生或匿名访客，
我希望从笔记列表进入单篇 Markdown 笔记详情页，
以便阅读完整正文，并继续承接后续评论、AI 总结和思维导图能力。

## Acceptance Criteria

1. 后端提供 `GET /api/note/{id}`，公开可访问，不要求登录。
2. 接口返回 `Result.success(data)` 包装的数据，`data` 至少包含 `id`、`title`、`content`、`courseId`、`courseName`、`userId`、`username`、`viewCount`、`createTime`、`updateTime`。
3. 查询 SQL 使用 `note` 关联 `course`、`user`，按主键读取单篇笔记详情。
4. 找不到笔记时返回清晰失败响应，不返回空成功详情。
5. 前端新增 `/notes/:id` 详情页，调用 `GET /api/note/{id}` 并展示标题、课程、作者、发布时间、浏览量和 Markdown 正文。
6. `/notes` 列表项的详情入口从禁用状态改为跳转到 `/notes/{id}`。
7. 详情页覆盖加载态、错误态和正文为空时的展示。
8. API 行为变更后同步更新 `docs/references/api-contracts.md`；如实现调整数据结构或实体映射，同步更新 `docs/generated/db-schema.md`。
9. 当前代码已在详情访问时递增 `viewCount`；该行为按 Story 2.4 浏览量支持同步记录。

## Tasks / Subtasks

- [x] 后端笔记详情查询链路 (AC: 1, 2, 3, 4)
  - [x] 新增详情响应 VO，例如 `NoteDetailVO`，避免直接返回实体并补齐课程名、作者名。
  - [x] 在 `NoteMapper` / `NoteMapper.xml` 增加按 `id` 查询详情的方法。
  - [x] 在 `NoteService` / `NoteServiceImpl` 增加详情查询方法，并处理未找到笔记的失败响应边界。
  - [x] 在 `NoteController` 增加 `@GetMapping("/{id}")`。
- [x] 前端笔记详情页面 (AC: 5, 6, 7)
  - [x] 扩展 `frontend/src/types/note.ts` 和 `frontend/src/api/note.ts`，增加详情类型与请求封装。
  - [x] 新增 `frontend/src/views/users/NoteDetailView.vue`。
  - [x] 在 `frontend/src/router/index.ts` 注册 `/notes/:id`。
  - [x] 修改 `frontend/src/views/users/NoteListView.vue`，将“详情页待开放”按钮改为可点击详情入口。
  - [x] 选择并接入现有项目可接受的 Markdown 渲染方案；若新增依赖，同步 `frontend/package.json` 与锁文件。
- [x] 文档与验收 (AC: 8, 9)
  - [x] 更新 `docs/references/api-contracts.md` 中 `GET /api/note/{id}` 的当前实现状态、响应字段和公开访问说明。
  - [x] 核对 `docs/references/permissions-matrix.md`，详情查询保持匿名可访问。
  - [x] 当前代码已合并浏览量递增；已在相关文档中将 Story 2.4 对齐为已完成。
- [x] 验证
  - [x] 后端测试通过，或记录无法执行的环境前提。
  - [x] 前端构建通过。
  - [x] 手工验收 `GET /api/note/{id}` 正常返回正文且不存在的 id 返回清晰失败响应。
  - [x] 手工验收 `/notes` 可进入 `/notes/{id}` 并渲染 Markdown 正文。

## Dev Notes

### Current Implementation Facts

- 当前 `NoteController` 已实现 `GET /api/note` 列表接口和 `GET /api/note/{id}` 详情接口。
- 当前 `NoteMapper.xml` 的详情查询已联表 `note`、`course`、`user`，并选择 `note.content`。
- 当前前端 `/notes` 页面显示分页列表，详情按钮会跳转到 `/notes/{id}`。
- 当前路由已注册 `/courses`、`/notes` 和 `/notes/:id`。
- 当前详情页使用 `md-editor-v3` 的 `MdPreview` 渲染 Markdown 正文，并保留 `normalizeMarkdownContent()` 处理种子数据缩进内容。
- `Note` 实体已经包含 `content`、`viewCount`、`createTime`、`updateTime`，可支撑详情展示。
- Story 2.2 的 deferred work 已处理：顶部导航已从未注册的 `/about` 改为 `/notes`。
- Story 2.3 访问详情页会触发 `view_count` 递增；Story 2.4 浏览量支持已随详情接口补齐。

### Completion Notes

- 2026-04-15：Story 2.3 已按当前 `main` 分支代码事实对齐为完成状态。
- 2026-04-17：当前代码已在 `NoteServiceImpl.detail()` 中递增 `view_count`；同步将 Story 2.4 浏览量支持标记为已完成。
- 2026-04-19：详情页 Markdown 渲染从项目显式维护的 `markdown-it` / `markdown-it-texmath` / `katex` 链路切换为 `md-editor-v3` `MdPreview`；项目直接依赖已清理，`pnpm type-check` 通过，完整构建受当前沙箱 `spawn EPERM` 限制未复跑。
- 前端构建 `pnpm run build` 已通过；后端测试在当前环境未能执行，原因是全局 `mvn` 不存在且 `backend/mvnw.cmd test` 报 `Cannot start maven from wrapper`。
- 本轮文档漂移已同步到 API 契约、权限矩阵、Sprint 状态、Sprint Plan 和 Story 完成跟踪表。

### Boundary Guidance

- 详情接口保持公开读取，不能被写操作登录拦截误拦截。
- 浏览量递增已在当前详情接口中落地；后续后台统计复用 `note.view_count`。
- Markdown 渲染必须避免直接使用不受控 HTML。若渲染库支持 HTML，优先关闭 HTML 或增加可信的净化流程。

### References

- [Source: docs/exec-plans/active/campus-notes-mvp-epics-stories.md#story-23-笔记详情页与详情接口]
- [Source: docs/exec-plans/active/campus-notes-mvp-sprint-plan.md#sprint-1认证--公共浏览基础]
- [Source: docs/references/story-completion-tracker.md#建议下一步]
- [Source: docs/references/api-contracts.md#笔记]
- [Source: docs/architecture/data-model.md#后续对齐说明]
- [Source: backend/src/main/java/org/backend/controller/NoteController.java]
- [Source: backend/src/main/resources/org/backend/mapper/NoteMapper.xml]
- [Source: frontend/src/views/users/NoteListView.vue]
- [Source: frontend/src/router/index.ts]

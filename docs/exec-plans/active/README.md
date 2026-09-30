# 当前执行计划

## 目的
跟踪仍在推进中的实施计划，确保后续 agent 可以持续接力。

## 何时阅读
在开始较大范围工作前阅读，确认是否已有对应版本化计划。

## 事实来源
本目录用于存放当前仍在执行中的任务计划。在没有计划文件前可为空。

## 最后更新
`/docs` active 执行计划已复核到 2026-09-30。Epic 1-8 已完成；Story 9.1、9.2 已完成。Story 9.2 回顾中的 P0 范围决策及 P1 代码问题已关闭；定向 Java 回归 21 项、后端全量回归 83 项通过，浏览器与 Python 服务真实 SSE 联调已完成。原 Story 9.3 已拆分为 9.3-A 至 9.3-D，其中 9.3-A 已进入 `ready-for-dev`，其余切片承接 Java 工具边界、审计合规、跨请求熔断和健康检查路由。当前进度以 [`docs/STATUS.md`](../../STATUS.md) 和 [`docs/progress/status.json`](../../progress/status.json) 为准；`_bmad-output/implementation-artifacts/sprint-status.yaml` 仅作为 BMAD 兼容快照。

## 当前状态
当前已存在执行计划：
- [campus-notes-mvp-epics-stories.md](./campus-notes-mvp-epics-stories.md)
- [campus-notes-mvp-epics-overview.md](./campus-notes-mvp-epics-overview.md)
- [campus-notes-mvp-story-order.md](./campus-notes-mvp-story-order.md)
- [campus-notes-mvp-sprint-plan.md](./campus-notes-mvp-sprint-plan.md)
- [story-9.3-agent-tools.md](./story-9.3-agent-tools.md)（Epic 9.3 拆分总览）
- [story-9.3a-agent-tool-protocol-and-whitelist.md](./story-9.3a-agent-tool-protocol-and-whitelist.md)（`ready-for-dev`）
- [story-9.3b-java-tool-execution-boundary.md](./story-9.3b-java-tool-execution-boundary.md)
- [story-9.3c-agent-audit-compliance-and-prompt.md](./story-9.3c-agent-audit-compliance-and-prompt.md)
- [story-9.3d-agent-circuit-breaker-and-health-routing.md](./story-9.3d-agent-circuit-breaker-and-health-routing.md)

当前推荐下一个动作：
- 按 9.1 → 9.2 → 9.3-A → 9.3-B → 9.3-C / 9.3-D 推进 Python Agent 升级；下一条实现型 Story 为 Story 9.3-A。
- 后台页面的视觉与布局参考基线固定为 `RuoYi-Vue-Plus`：<https://github.com/dromara/RuoYi-Vue-Plus>；后续新增后台能力时优先对齐其后台导航与工作区组织方式，但继续沿用本项目既有技术栈和代码结构。

当前待验收 Story：
- 暂无。

当前进行中 Story：
- 暂无。

当前 ready-for-dev Story：
- Story 9.3-A：工具协议与 Python 白名单执行。

当前 deferred work：
- 2026-04-17 记录的 `/note/publish` 路由 / 页面缺口已关闭：正式路由、登录守卫和发布页均已落地。
- Story 3.4 的编辑模式已明确拆分到 Story 3.2，因为该能力依赖后续 `PUT /api/user/note/{id}` 与归属校验。
- Story 3.5 剩余 deferred work 已关闭：异常场景手工验收确认非法扩展名、空文件和读取失败提示均正常。
- Story 3.2 的编辑接口、编辑回显和编辑页直达路径已完成；应用内入口后续由个人中心 / 我的笔记承接，不阻塞当前 Story。
- Story 3.3 的独立 Story 文件已完成收尾并转为已完成状态。
- 2026-04-24 关闭个人中心删除能力缺口：`DELETE /api/user/note/{id}`、删除确认、成功提示和列表刷新均已在当前代码中落地。
- 2026-04-24 关闭编辑页应用内入口缺口：个人中心“我的笔记”列表已提供编辑入口并直达 `/notes/:id/edit`。
- 2026-05-04：评论详情页 deferred work 已关闭。`frontend/src/api/comment.ts`、`frontend/src/components/notes/NoteCommentsSection.vue` 与 `frontend/src/views/notes/NoteDetailView.vue` 已接入评论列表、加载态、空态、失败态和登录后评论提交。
- 2026-05-04：评论发布前端入口 deferred work 已关闭。详情页已提供评论输入、提交与成功后刷新；当前剩余评论相关缺口转为后续可能新增的评论删除治理能力，而非详情页闭环缺口。
- 2026-05-08：`Story 5.1` 的大部分前端骨架已落地，包含 `/admin/login`、`/admin/dashboard`、`/admin/notes`、`/admin/comments`、`/admin/courses`、`AdminLayout` 和后台路由守卫。
- 2026-05-09：`Story 5.1` 已完成集中验收；管理员不需要普通前台可见后台入口，该项不再作为剩余缺口。当前 deferred work 切换为 `Story 5.2` 后台统计接口与仪表盘实现。
- 2026-05-12：`Story 5.2` deferred work 已关闭。`GET /api/admin/stats`、`AdminStatsServiceImpl`、`AdminMapper.xml`、`frontend/src/api/admin.ts` 和 `frontend/src/views/admin/DashboardView.vue` 已共同形成后台统计闭环。
- 2026-05-12：`Story 5.3` deferred work 已关闭。`DELETE /api/admin/note/{id}`、`NoteService.adminDelete()`、`frontend/src/views/admin/AdminNotesView.vue` 和后台笔记管理删除交互已在当前代码中落地。
- 2026-05-13：`Story 5.4` deferred work 已关闭。`GET /api/admin/comment`、`GET /api/admin/comment/note-titles`、`DELETE /api/admin/comment/{id}`、`CommentServiceImpl.adminCommentList()`、`CommentMapper.xml`、`frontend/src/api/admin.ts` 和 `frontend/src/views/admin/AdminCommentsView.vue` 已共同形成后台评论治理闭环。
- 2026-05-15：重新核对 `backend/pom.xml`、`backend/src/main/java/org/backend/controller`、`backend/src/main/java/org/backend/service/impl` 与 `frontend/src/views/notes`，确认当前工作区仍未引入 Spring AI 依赖，也不存在 `POST /api/user/note/{id}/ai/*` 或详情页 AI 入口；Epic 6 仍未进入实现态，下一条具体功能 Story 继续保持为 `Story 6.1`。
- 2026-05-17：重新核对 `OAuthController`、`OAuthLoginServiceImpl`、`UserOauthAccountMapper.xml`、`frontend/src/router/index.ts`、`LoginView.vue` 与 `OAuthCallbackView.vue`，确认 GitHub 第三方登录已按代码事实落地；该能力属于认证增强，不改变 Sprint 4 AI 主线。
- 2026-05-21：后端缓存优化 deferred work 已关闭。重新核对 `NoteServiceImpl`、`NoteCacheService`、`CommentServiceImpl`、`UserServiceImpl`、`AdminStatsServiceImpl`、`CourseServiceImpl`、`RedisCacheConfig` 与 `OAuthController`，确认课程列表、笔记列表、顶部搜索、评论列表、后台统计、个人中心统计/笔记列表/课程归档、后台评论列表与标题筛选均已接入 Spring Cache；笔记创建/更新/删除、评论创建/删除、用户删号等写路径已补齐缓存失效；`backend/.\\mvnw.cmd -q test` 已通过。该项属于性能与一致性增强，不改变当前下一条具体功能 Story，继续保持为 `Story 6.1`。
- 2026-05-26：重新复核 `backend/src/main/java/org/backend/controller/admin/AdminCourseController.java`、`backend/src/main/java/org/backend/service/impl/AdminCourseServiceImpl.java`、`frontend/src/views/admin/AdminCoursesView.vue`、`frontend/src/api/admin.ts`、`frontend/src/views/notes/NotePublishView.vue` 与 `_bmad-output/implementation-artifacts/sprint-status.yaml`，确认 `Story 7.1` 后台课程 CRUD 与 `Story 7.4` 拖拽式 Markdown 导入均已按当前代码事实落地；Sprint 状态应同步调整为 `epic-7 = in-progress`、`7-1-admin-course-crud = done`、`7-4-drag-drop-markdown-import = done`。
- 2026-05-27：重新复核 `backend/pom.xml`、`UserNoteAiController`、`AiNoteServiceImpl`、AI 会话 Mapper / 迁移脚本、`frontend/src/api/ai.ts`、`frontend/src/components/notes/NoteAiPanel.vue`、`NoteAiSessionList.vue`、`NoteAiMessageList.vue` 与 `NoteDetailView.vue`，确认 Spring AI 依赖、AI 会话表、会话历史、最近消息记忆、SSE 流式问答和详情页 AI 入口已实现；当时 Sprint 状态同步调整为 `epic-6 = in-progress`、`6-1-note-ai-chat = done`、`6-2-note-summary = ready-for-dev`，下一条具体功能 Story 切换为 `Story 6.2`。
- 2026-05-27：用户确认当前已可通过 AI 会话直接要求模型总结当前笔记，且前后端联调测试已通过；因此 `Story 6.2` 按当前实现口径关闭为 `done`，Sprint 状态同步调整为 `6-2-note-summary = done`、`6-3-mindmap-rendering = ready-for-dev`，当前下一条具体功能 Story 切换为 `Story 6.3`。
- 2026-05-28：`Story 6.3` Markmap 思维导图渲染 deferred work 已关闭。新增 `POST /api/user/note/{id}/ai/mindmap`、`MindmapResponse` VO、`AiNoteServiceImpl.generateMindmap()` 与 `sanitizeMindmapMarkdown()`，前端新增 `frontend/src/composables/useNoteMindmap.ts`、`frontend/src/components/notes/NoteMindmapPanel.vue`，`NoteAiPanel.vue` 改为 ElTabs 容纳「AI 对话 / 思维导图」两个子面板，渲染层使用 `markmap-lib` + `markmap-view`；`pnpm type-check`、`pnpm build` 均已通过（vendor chunk 体积告警为既有问题，非本次回归）。Sprint 状态同步调整为 `epic-6 = done`、`6-3-mindmap-rendering = done`，下一条具体功能 Story 视优先级切换为 `Story 7.2` 或 `Story 7.3`。
- 2026-05-28：经 BMAD code review 与用户决策，下一条主线切换为 `Story 7.3` 全局异常处理优化。Story 文件 `docs/exec-plans/active/story-7.3-global-exception-handling.md` 已生成并落实 ready-for-dev；本 Story 边界明确为「收紧 + 抽公共工具」而非「从零搭建」，保留 `Result.code = 0/1` 二元约定，不引入业务错误码枚举，不接入 APM / 集中日志。`Story 7.2` 后台更丰富图表继续顺延。Sprint 状态同步调整为 `7-3-global-exception-handling = ready-for-dev`。
- 2026-05-30：`Story 7.3` 全局异常处理优化已实现并自测通过。后端 `GlobalExceptionHandler` 新增 5 个 Spring MVC handler（方法不支持、参数类型不匹配、请求体解析失败、媒体类型不支持、缺失参数/请求体部分）+ `MaxUploadSizeExceededException` + `NoHandlerFoundException`，所有 handler 返回类型从 raw `Result` 收敛为 `Result<Void>`，兜底 `Exception` 生成 8 位短 traceId 并在响应消息追加 `（错误编号：xxx）`；`application.yml` 增加 `spring.mvc.throw-exception-if-no-handler-found=true` 与 `spring.web.resources.add-mappings=false` 让 404 走 `NoHandlerFoundException`；`JwtTokenUserInterceptor` / `JwtTokenAdminInterceptor` 鉴权失败响应文案与前端 `handleAuthErrorStatus` 对齐。前端 `frontend/src/utils/request.ts` 抽出并 export `extractErrorMessage(error)` 工具函数（5 条分支：后端 message / ECONNABORTED / Network Error / 502/503/504 / 兜底），`useNoteMindmap.ts` 删除私有实现改 import 自 `@/utils/request`，`useNoteAiChat.ts` 三处 catch 分支统一替换为 `extractErrorMessage`；新增 `frontend/src/utils/__tests__/request.spec.ts`（vitest 风格 5+ 条断言，等待后续引入测试运行器后激活）；`backend/src/test/java/org/backend/exception/GlobalExceptionHandlerTest.java` 9 条用例全绿，`./mvnw.cmd test` 13/13 通过；`pnpm type-check` 与 `pnpm build` 均通过。Sprint 状态同步调整为 `7-3-global-exception-handling = review`，下一条具体功能 Story 切换为 `Story 7.2`。
- 2026-05-31：测试基建一次性落地。前端 `frontend/package.json` 引入 `vitest@^3.2.0` + `jsdom@^25.0.0`，新增 `frontend/vitest.config.ts`（mergeConfig 复用 `vite.config.ts`、`environment: 'jsdom'`），新增 `pnpm test` / `pnpm test:run` 两条脚本；前端测试覆盖：`frontend/src/utils/__tests__/request.spec.ts` 改写为 vitest 风格并扩到 7 条用例（含 502/503/504），新增 `frontend/src/utils/__tests__/format.spec.ts` 13 条（`formatCompactNumber` 6 + `formatDisplayDate` 7）。后端测试覆盖：新增 `LoginControllerTest`（3 条）、`JwtTokenAdminInterceptorTest`（4 条）、`NoteServiceImplTest`（6 条）、`AdminNoteControllerTest`（2 条）、`AdminCommentControllerTest`（2 条）、`CommentServiceImplTest`（3 条），全部采用 `MockMvcBuilders.standaloneSetup(...)` + Mockito mock 依赖，避免拉起完整上下文（绕开 MySQL/Redis 不可用）；删除 `Bcrpt.java` 与 `hs_err_pid*.log` / `replay_pid*.log` 残留并加 .gitignore 规则。后端 `mvn test -Dtest='!BackendApplicationTests'` 32 条全绿，前端 `pnpm test:run` 20 条全绿，`pnpm type-check` 通过。文档侧新增 `docs/architecture/testing.md`（按 Epic/Story 分类的覆盖事实清单）、`docs/references/testing-strategy.md`（工具选型与编写规范）、`docs/references/testing-report.md`（按 Story 的演示证据骨架）与 `docs/references/screenshots/` 目录约定，删除 `docs/references/testing.md` 旧副本，并在 `docs/README.md`、`docs/architecture/index.md` 补齐对应索引项。Sprint 状态不变，主线 Story 仍为 `Story 7.2`。
- 2026-06-14：项目收口复核确认 `Story 7.2` 后台更丰富图表和 `Story 7.3` 全局异常处理优化的代码、测试、文档与 review follow-up 均已完成；Sprint 状态同步视为 `Epic 7 = done`、`Story 7.2 = done`、`Story 7.3 = done`。至此课程项目 MVP 开发主线已完成，当前没有新的 `ready-for-dev` Story。
- 2026-06-17：再次复核 `UserNoteAiController`、`AiNoteServiceImpl`、`GlobalExceptionHandler`、`AdminStatsController`、`AdminCourseController`、`frontend/src/components/notes/NoteAiPanel.vue`、`frontend/src/components/notes/NoteMindmapPanel.vue`、`frontend/src/views/admin/*` 与测试基建相关文件，确认 Epic 6 / Epic 7 的完成状态未变化；当前仍无新的实现型 `ready-for-dev` Story。

当前文档漂移修正：
- `GET /api/note/{id}` 已在后端递增 `view_count`；`Story 2.4` 浏览量支持按当前代码事实视为已完成，不再排在后台统计前。
- 顶部搜索已按当前代码从 `GET /api/note/search-index` + Fuse.js 本地索引，调整为 `GET /api/note/search` 后端分页搜索；`GlobalNoteSearch` 通过组合式函数请求搜索结果，下拉面板每页展示 6 条，并继续避免调用详情接口递增浏览量。
- `POST /api/user/note` 后端发布链路已在当前 main 工作区代码中落地，包含 `NoteCreateRequest`、`NoteCreateResponse`、`NoteService.create()`、课程存在性校验和 `NoteMapper.insert()`，并已通过前后端联调验收。
- `/note/publish` 前端发布页已在当前 main 工作区代码中落地，包含课程选择、Markdown 编辑器、草稿暂存、发布提交和成功后跳转详情页，并已通过前后端联调验收。
- Markdown 文件导入已在发布页中落地，采用前端 `FileReader` 回填编辑器，不涉及后端上传或对象存储；合法导入并发布主路径已通过前后端联调。
- 2026-04-19：Story 3.5 Markdown 导入异常场景手工验收已完成，非法扩展名、空文件和读取失败提示均正常；随后已进入并完成 Story 3.2。
- 2026-04-19：Story 3.2 编辑自己的笔记已完成，包含 `GET /api/user/note/{id}/edit`、`PUT /api/user/note/{id}`、`NoteUpdateRequest`、Service 层作者归属校验、前端 `/notes/:id/edit` 编辑页和编辑保存联调；下一条实现型 Story 明确为 Story 3.3。
- 2026-04-20：当时确认 `_bmad/bmm/config.yaml` 和 `_bmad-output/implementation-artifacts/sprint-status.yaml` 均存在；Sprint 状态已与 active 计划、Sprint Plan、Story Order 和 Story 完成跟踪表重新对齐。该状态文件已自 commit `df2ef33` 起移出版本控制，当前不再作为主状态源。
- 2026-04-24：重新核对 `frontend/src/views/user/PersonalCenter.vue`、`frontend/src/api/note.ts`、`backend/src/main/java/org/backend/controller/NoteController.java` 与 `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`，确认 Story 3.3 删除自己的笔记已在当前 main 工作区代码中完成；Sprint 状态同步更新为 `3-3-note-delete-own = done`、`1-4-note-comment-ownership = in-progress`。
- 2026-04-24：基于当前 Story 顺序和已完成范围，下一条具体功能 Story 明确调整为 Story 4.1 评论列表查询。
- 2026-04-30：当前 `main` 分支已合入邮件验证码本地配置与文档补充；已重新核对 `VerificationController`、`application.yml`、`application-dev.yml.example` 与前端验证码调用，确认验证码链路文档应纳入当前代码现实。
- 2026-04-30：已新增 `story-4.1-comment-list.md`，并将 `Story 4.1` 明确提升为 `ready-for-dev`；下一步不再是“补 story 文件”，而是直接进入评论列表实现。
- 2026-05-01：重新核对 `frontend/src/router/index.ts`、`frontend/src/api/user.ts` 与当前视图目录，确认前端页面已按 `views/auth`、`views/courses`、`views/notes`、`views/user` 拆分；本轮仅修正文档路径漂移，不改变下一条 Story。
- 2026-05-01：重新核对 `backend/src/main/resources/db/migration/V3__add_user_oauth_account_table.sql`，确认第三方登录账号绑定表已进入 Flyway 迁移层；基于 JustAuth 的正式登录链路仍未实现，因此该事实记为 schema 前置已落地，不改变当前 Sprint 推荐顺序。
- 2026-05-04：重新核对 `backend/src/main/java/org/backend/controller/CommentController.java`、`backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java`、`frontend/src/api/comment.ts`、`frontend/src/components/notes/NoteCommentsSection.vue` 与 `frontend/src/views/notes/NoteDetailView.vue`，确认评论列表与评论发布前后端主路径均已落地；`pnpm type-check` 已通过，因此 `Story 4.1`、`Story 4.2` 均调整为 `done`，下一条具体功能 Story 切换为 `Story 5.1`。
- 2026-05-08：重新核对 `frontend/src/router/index.ts`、`frontend/src/App.vue`、`frontend/src/utils/auth.ts` 和 `frontend/src/views/admin/*`，确认后台路由空间、后台登录、后台布局、占位子页和前端管理员守卫已进入当前代码；`pnpm type-check` 通过，因此 Sprint 状态同步更新为 `epic-5 = in-progress`、`5-1-admin-routes-layout = in-progress`。
- 2026-05-09：根据集中验收结论，Sprint 状态同步更新为 `5-1-admin-routes-layout = done`、`5-2-admin-stats-cards = ready-for-dev`。下一条具体功能 Story 切换为 `Story 5.2`。
- 2026-05-12：重新核对 `backend/src/main/java/org/backend/controller/admin/AdminStatsController.java`、`backend/src/main/java/org/backend/controller/admin/AdminNoteController.java`、`backend/src/main/java/org/backend/service/impl/AdminStatsServiceImpl.java`、`backend/src/main/resources/org/backend/mapper/AdminMapper.xml`、`frontend/src/views/admin/DashboardView.vue` 与 `frontend/src/views/admin/AdminNotesView.vue`，确认 `Story 5.2`、`Story 5.3` 均已按当前代码事实落地；`pnpm type-check` 通过，因此 Sprint 状态同步更新为 `5-2-admin-stats-cards = done`、`5-3-admin-note-delete = done`、`5-4-admin-comment-delete = ready-for-dev`，下一条具体功能 Story 切换为 `Story 5.4`。
- 2026-05-13：重新核对 `backend/src/main/java/org/backend/controller/admin/AdminCommentController.java`、`backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java`、`backend/src/main/resources/org/backend/mapper/CommentMapper.xml`、`frontend/src/api/admin.ts` 与 `frontend/src/views/admin/AdminCommentsView.vue`，确认 `Story 5.4` 已按当前代码事实完成；当时 Sprint 状态同步更新为 `epic-5 = done`、`5-4-admin-comment-delete = done`、`epic-6 = in-progress`、`6-1-note-ai-chat = ready-for-dev`，下一条具体功能 Story 切换为 `Story 6.1`；该 Epic 6 状态已在 2026-05-15 基于“代码未开工”事实回收到 `epic-6 = backlog`。
- 2026-05-15：重新核对 `story-6.1-note-ai-chat.md`、`campus-notes-mvp-sprint-plan.md`、`campus-notes-mvp-story-order.md`、`campus-notes-mvp-epics-overview.md` 与 `_bmad-output/implementation-artifacts/sprint-status.yaml`，确认 Epic 6 当前统一采用 `6.1 AI 对话 -> 6.2 学习总结 -> 6.3 思维导图` 三段式拆分；此前状态文件里额外拆出的 `6-2-grounding-guardrails` 已并回 `Story 6.1` 的验收边界，避免 Story 编号和范围重复；同时基于当前代码未开工事实，将 Sprint 状态回收到 `epic-6 = backlog`、`6-1-note-ai-chat = ready-for-dev`。
- 2026-05-17：重新核对 `backend/pom.xml`、`backend/src/main/java/org/backend/controller`、`backend/src/main/java/org/backend/service/impl` 与 `frontend/src/views/notes/NoteDetailView.vue`，确认当前仍未引入 Spring AI，也不存在 `POST /api/user/note/{id}/ai/*`、AI Service 或详情页 AI 面板；`sprint-status.yaml` 仅更新 `last_updated`，状态继续保持 `epic-6 = backlog`、`6-1-note-ai-chat = ready-for-dev`。
- 2026-05-21：重新核对缓存相关改动与新增参考文档 `docs/references/spring-cache-note-list-pagination.md`，确认本轮变更聚焦现有公开/后台查询的缓存与失效策略，不新增新的产品 Story，也不改变 `Story 6.1` 作为当前唯一 ready-for-dev 主线。
- 2026-04-18：`pnpm build` 已通过；构建提示 Markdown 编辑器相关 chunk 偏大，后续可作为性能优化项处理。
- 2026-04-19：笔记详情页 Markdown 渲染已切换到 `md-editor-v3` `MdPreview`，并清理项目显式维护的 `markdown-it` / `markdown-it-texmath` / `katex` 直接依赖；本轮 `pnpm type-check` 通过，完整构建受当前沙箱 `spawn EPERM` 限制未复跑。
- 2026-04-19：发布页取消操作已改为清理本机草稿并重置表单 / 导入状态；本轮 `pnpm type-check` 通过，`pnpm build` 仍受当前沙箱 `spawn EPERM` 限制失败。
- 后端已接入 Flyway 基线脚本；后续 schema 变更应追加 `V2__*.sql`，不要直接扩写 `V1__init_schema.sql`。

- 2026-08-10：把此前多次 Python + FastAPI Agent 架构讨论的结论落进文档（correct-course 变更提案见 `_bmad-output/planning-artifacts/sprint-change-proposal-2026-08-10.md`）。修正 `CLAUDE.md` 核心铁律与 PRD NFR1 中"AI 编排用 Spring AI"的绝对表述为分层表述（简单单轮问答用 Spring AI，复杂 Agent 用 Python + FastAPI）；补充 Story 9.1 落地骨架细节（`uv` 初始化命令、第一版仅做 `/internal/health` 与模拟 SSE 流式接口、推进顺序）；补充安全边界（Java 使用独立 `AGENT_SERVICE_TOKEN` 调用 Python，不转发前端 JWT）。本次仅为文档表述修正与细节补充，Epic 9 仍保持 `backlog`，不代表已进入实现。
- 2026-08-11：根据 `4d66ef0` 至 `d927a3b` 的内容合规实现与修复提交复核代码：手写 AC 自动机、root fail 初始化、标题 / 正文 / 评论写入闸门、严格 UTF-8 加载、原子 runtime 替换、映射规范化和拼音候选降级均已落地；由于仓库仍缺少内容合规专项测试，`Story 8.1` 从过期的 `ready-for-dev` 修正为 `review`，`Story 8.2` 与 Epic 9 保持 `backlog`。
- 2026-08-25：根据当前 `agent-service` 代码复核，Story 9.1 已落地 FastAPI/Pydantic 服务、`/internal/health`、Bearer Token 认证、UUID 和请求字段校验、模拟 SSE 流式接口及 `tests/test_agent_service.py`；由于本地 pytest 环境仍需完成最终复跑，状态调整为 `待评审`，Story 9.2、9.3 保持 `backlog`。
- 2026-09-12：Story 9.2 按 T1～T7 三个可验证切片完成 Java Agent Client、SSE 映射、首 token fallback、取消、协议与编排测试；当时曾将熔断列入该 Story，并因缺少真实登录问答证据进入 review。2026-09-28 根据用户确认，将熔断范围改归 Story 9.3，并纳入后续回顾收口。
- 2026-09-28：Story 9.2 回顾 P0/P1 修复并收口。Python pytest 12 项和 Ruff 通过；Java 定向回归 21 项、后端全量回归 83 项通过。已提供的浏览器/Python 联调证据显示 stream 返回 200、浏览器收到 `chunk` / `done`，assistant 消息成功落库。原 Story 9.3 后续切片已拆分，跨请求熔断和健康检查路由由 Story 9.3-D 验收。
- 2026-09-30：根据开发准备评估，将 Story 9.3 拆分为 9.3-A 至 9.3-D；冻结正式工具名 `summarize`、`quiz`、`mindmap`，Story 9.3-A 标记为 `ready-for-dev`。

## 使用规则
- 每个较大的任务流或功能流新增一个 Markdown 计划文件。
- 工作完成后，将计划移动到 `../completed/`。
- 决策和验收标准应写入计划文件，不要只停留在聊天记录中。

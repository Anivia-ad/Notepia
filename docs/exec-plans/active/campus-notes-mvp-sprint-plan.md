# 校园 Markdown 笔记社区 MVP Sprint 计划

## 1. 文档目标

本文档基于 Epic / Story 拆解结果，制定适合课程项目推进的 Sprint 计划，用于跟踪每轮交付目标、范围和演示结果。

## 2. 规划原则

- 每个 Sprint 都要产出可演示结果
- 优先打通主闭环，再扩展增强能力
- Sprint 之间尽量减少依赖回滚
- 后台与 AI 能力建立在核心笔记能力稳定之后

## 3. Sprint 总览

- Sprint 1：认证 + 公共浏览基础
- Sprint 2：笔记创作闭环
- Sprint 3：评论 + 管理后台治理
- Sprint 4：AI 学习助手闭环
- Sprint 5：P1 增强项
- Sprint 6：内容合规基础
- Sprint 7：Python Agent 升级

## 4. Sprint 1：认证 + 公共浏览基础

### 目标

建立系统最小身份能力与公共内容浏览基础。

### 范围

- Story 1.1 登录接口与 JWT 签发
- Story 1.2 后端登录态解析与权限基础设施
- Story 1.3 `/api/admin/**` 管理员保护基础链路
- Story 2.1 课程列表前后端联通
- Story 2.2 笔记列表接口与分页
- Story 2.3 笔记详情页与详情接口
- Story 2.4 笔记浏览量支持（随详情接口落地）

### 预期演示

- 用户可登录
- 用户可浏览课程
- 用户可查看笔记列表和笔记详情

### 风险

- JWT 基础设施如果设计不稳定，会影响后续所有写操作
- 笔记实体和数据库映射若不一致，会延迟列表/详情交付

## 5. Sprint 2：笔记创作闭环

### 目标

打通学生从创作到维护笔记的完整流程。

### 范围

- Story 3.1 笔记发布接口
- Story 1.4 笔记与评论归属校验（随编辑、删除和评论写接口分阶段落地）
- Story 3.4 前端笔记发布页面
- Story 3.2 笔记编辑与归属校验
- Story 3.3 笔记删除与归属校验
- Story 3.5 Markdown 文件导入

### 预期演示

- 学生可创建笔记
- 学生可编辑和删除自己的笔记
- 学生可导入本地 Markdown 文件并发布

### 风险

- 编辑器体验和 Markdown 渲染一致性需尽早验证
- 归属校验若只做前端会带来安全漏洞，必须后端落地

## 6. Sprint 3：评论 + 管理后台治理

### 目标

建立社区互动和基础治理能力。

### 范围

- Story 4.1 评论列表查询
- Story 4.2 评论发布能力
- Story 5.1 后台路由与布局
- Story 5.2 后台统计接口与仪表盘
- Story 5.3 管理员删除笔记
- Story 5.4 管理员删除评论

### 预期演示

- 笔记详情页可查看并发布评论
- 管理员可进入后台并查看统计
- 管理员可删除笔记和评论

### 风险

- 后台布局与公共前台共用工程时，路由结构需要清晰隔离
- 统计接口可能依赖更完整的数据样本

## 7. Sprint 4：AI 学习助手闭环

### 目标

围绕当前笔记交付 AI 问答、总结和思维导图能力。

### 范围

- Story 6.1 笔记 AI 问答接口
- Story 6.2 笔记总结接口
- Story 6.3 笔记思维导图接口与前端渲染

### 预期演示

- 用户可在笔记详情页向 AI 提问
- 用户可查看笔记总结
- 用户可查看笔记思维导图

### 风险

- AI 结果质量依赖笔记内容质量
- 提示词边界如果没收紧，容易退化为开放域问答
- 思维导图结构格式需要与 Markmap.js 实际渲染验证一致

## 8. Sprint 5：P1 增强项

### 目标

增强后台管理与系统稳定性。

### 范围

- Story 7.1 后台课程 CRUD
- Story 7.2 更丰富的后台图表
- Story 7.3 全局异常处理优化
- Story 7.4 拖拽式 Markdown 导入

### 预期演示

- 管理员可管理课程
- 后台图表更完整
- 错误反馈更统一
- Markdown 导入交互更顺滑

## 9. Sprint 6：内容合规基础

### 目标

为笔记正文和评论建立后端写入前合规闸门，并补齐可安全重载的运行基础。

### 范围

- Story 8.1 AC 自动机敏感词检测与写入闸门
- Story 8.2 内容合规配置重载与运行保障

### 预期演示

- 发布或编辑笔记正文命中配置词时拒绝保存
- 发表评论命中配置词时拒绝保存
- 安全内容保持原有发布流程
- 词表重载失败时旧 matcher 仍可继续工作

### 风险

- 普通子串匹配可能对课程示例代码产生误杀，需要使用真实 Markdown 样本验证
- 词表配置质量直接影响误报和漏报
- 不应在日志或响应中暴露用户完整正文和具体命中词

## 10. Sprint 7：Python Agent 升级

### 目标

引入内部 Python Agent 服务，在保持 Spring Boot 业务、安全、会话和前端协议边界的前提下增强 AI 工具编排能力。

### 范围

- Story 9.1 Python Agent 服务基础与内部协议
- Story 9.2 Java-Python AI 对话迁移与 SSE 兼容
- Story 9.3-A 工具协议与 Python 白名单执行
- Story 9.3-B Java 工具执行边界与权限校验
- Story 9.3-C 工具审计、幂等、Prompt 版本与合规闸门
- Story 9.3-D Agent 跨请求熔断与健康检查路由

### 预期演示

- Spring Boot 可以通过内部认证调用 Python Agent 并流式返回结果
- 现有 AI 会话列表、消息历史和前端 SSE 交互保持可用
- 用户可触发 `summarize`、`quiz`、`mindmap` 等白名单学习工具
- Python 服务不可用时可以通过配置回切现有 Spring AI 实现

### 风险

- 双服务部署、超时和流式断连增加运维复杂度
- 内部协议若未版本化，Java 与 Python 容易发生事件结构漂移
- 自动回退必须限制在尚未发送 token 的阶段，避免重复回答和重复落库

## 11. 当前推荐状态标记

当前状态管理以 [`docs/STATUS.md`](../../STATUS.md) 和 `docs/progress/status.json` 为准；`_bmad-output/implementation-artifacts/sprint-status.yaml` 只作为 BMAD 兼容快照，Sprint Plan、Story Order 和 Story 文档继续记录范围、决策与历史证据：

- `backlog`
- `ready-for-dev`
- `in-progress`
- `review`
- `done`

## 12. 当前推荐起始 Sprint

截至 2026-09-30，Sprint 1-6 已完成，课程项目 MVP 与 Epic 8 已收口；当前为 Sprint 7：Python Agent 升级。Story 9.1 与 Story 9.2 已完成，Story 9.3 已拆分，下一条为 Story 9.3-A（ready-for-dev）。

Sprint 1 基础能力完成情况：

1. Story 1.1 登录接口与 JWT 签发：`done`
2. Story 1.2 后端登录态解析与权限基础设施：`done`
3. Story 1.3 `/api/admin/**` 管理员保护基础链路：`done`
4. Story 2.1 课程列表前后端联通：`done`
5. Story 2.2 笔记列表接口与分页：`done`
6. Story 2.3 笔记详情页与详情接口：`done`
7. Story 2.4 笔记浏览量支持：`done`

认证补充状态：

- `POST /api/user/register`、前端 `/register` 页面、`RegisterRequest`、`User.email`、默认学生角色和默认头像写入已在当前代码中落地。
- `POST /api/user/register` 当前已从 `JwtTokenUserInterceptor` 的受保护范围中显式排除，因此注册接口仍是公开可用接口。
- 该补充不改变下一 Sprint 主线；它把 Sprint 1 的本地身份闭环补齐，后续仍按 Sprint 2 推进笔记创作。
- `POST /api/verification/send-code`、前端注册 / 找回密码 / 安全设置验证码调用、Redis 验证码存储以及 SMTP 本地 dev profile 配置已在当前代码中落地；验证码属于认证增强能力，当前不改变下一条实现型 Story，继续作为 Epic 1 已实现能力的一部分服务后续主线。
- 多平台第三方登录已基于策略模式作为认证增强落地（当前已启用 GitHub 策略）：后端提供 `GET /api/oauth/authorize/{provider}`、`GET /api/oauth/callback/{provider}` 与 `POST /api/oauth/exchange`，前端 `/login` 展示已启用的 GitHub 登录入口，`/oauth/callback` 携带 ticket 调用 `/api/oauth/exchange` 完成换取并落地本项目登录态；Google 仍是后续待具备真实配置后接入的可选 provider。
- 管理后台 `Story 5.1` 已完成集中验收；整体布局以 `RuoYi-Vue-Plus` 为主要模仿对象，参考仓库为 `https://github.com/dromara/RuoYi-Vue-Plus`，但仅复用其界面组织思路，不引入其技术栈。
- 管理后台视觉规划约束：`Story 5.1` 及后台相关页面默认对齐 `RuoYi-Vue-Plus` 的后台导航骨架和内容区组织方式，但继续保持当前项目自有 Vue + TypeScript + Element Plus 实现。

浏览量补充状态：

- `GET /api/note/{id}` 当前会先递增 `note.view_count`，再返回包含最新 `viewCount` 的详情数据。
- `Story 2.4` 不再作为后台统计前的独立 backlog 项；后续统计接口复用现有 `note.view_count` 口径。

顶部搜索补充状态：

- `GET /api/note/search-index` 已被当前代码替换为 `GET /api/note/search` 后端分页搜索接口。
- 搜索接口支持 `keyword`、`page`、`pageSize`，匹配标题、正文和作者名，返回 `PageResult<NoteSearchItemVO>`，不调用详情逻辑，也不递增浏览量。
- 前端 `GlobalNoteSearch` 已移除 Fuse.js 本地全量索引方案，改由 `useNoteSearch()` 请求后端搜索结果并在下拉面板中分页展示。
- 该改动属于公共浏览体验和性能边界收敛，不改变 Sprint 2 当前主线；下一条实现型 Story 仍是 Story 3.3。

笔记详情渲染补充状态：

- `frontend/src/views/notes/NoteDetailView.vue` 当前使用 `md-editor-v3` 的 `MdPreview` 渲染 Markdown 正文，并继续保留 `normalizeMarkdownContent()` 处理种子数据中的缩进正文。
- 项目已移除对 `markdown-it`、`markdown-it-texmath`、`katex` 和 `@types/markdown-it` 的显式直接依赖；数学公式能力由 `md-editor-v3` 内部能力承接。
- 2026-04-19 本轮验证：`pnpm type-check` 通过；完整 `pnpm build` 在当前沙箱环境受 `spawn EPERM` 限制未复跑。

前端发布页状态：

- `App.vue` 已向已登录用户展示“发布笔记”入口并指向 `/note/publish`。
- `frontend/src/router/index.ts` 已注册 `/note/publish`，并通过 `meta.requireAuth` 做前端登录守卫。
- `frontend/src/views/notes/NotePublishView.vue` 已落地发布页面，包含课程选择、Markdown 编辑器、草稿暂存、发布提交和成功后跳转详情页。
- 发布页取消操作当前会清理本机草稿并重置标题、正文、课程、导入文件名和拖拽态。
- Story 3.4 当前为 `done`：发布页已落地，2026-04-19 `pnpm type-check` 通过；完整 `pnpm build` 在当前沙箱环境仍受 `spawn EPERM` 限制失败。前后端联调测试确认 `/note/publish` 可创建笔记，选择课程，编辑 Markdown 正文，导入 Markdown 文件，提交到 `POST /api/user/note`，成功后跳转到笔记详情页并可读取内容。编辑模式已明确拆分到 Story 3.2。

Markdown 导入状态：

- Story 3.5 当前为 `done`：发布页已实现前端 `FileReader` 导入 `.md` / `.markdown`，包含扩展名、2MB 大小、空文件和读取失败提示；`pnpm build` 已通过。合法导入并发布主路径已通过前后端联调，非法扩展名、空文件和读取失败提示手工验收均正常。
- Markdown 导入保持前端读取并回填编辑器，不新增后端导入接口、对象存储或附件中心。

笔记编辑状态：

- Story 3.2 当前为 `done`：后端已实现 `GET /api/user/note/{id}/edit` 编辑回显接口和 `PUT /api/user/note/{id}` 更新接口，编辑回显不递增浏览量，更新接口会校验登录态、笔记作者归属和课程存在性，并更新 `title`、`content`、`course_id`、`update_time`。
- 前端已新增 `/notes/:id/edit` 编辑页，接入 `getNoteEditDetail()` 回显和 `updateNote()` 保存；前后端联调确认笔记回显与编辑更新均正常。
- Story 3.2 code review 发现的 `update()` 未登录空值保护已修复；详情页 / 个人中心编辑入口后续作为入口增强补齐。

笔记删除状态：

- Story 3.3 当前为 `done`：后端已实现 `DELETE /api/user/note/{id}`、`NoteService.delete()`、`NoteMapper.deleteById()` 与作者归属校验；前端个人中心已接入删除确认、真实删除请求、成功提示和列表刷新。
- 2026-04-24 本轮验证：`frontend` 目录下 `pnpm type-check` 通过；`backend` 目录下 `.\mvnw.cmd -q test` 仍因 Maven wrapper 启动失败未通过。

当前 Story 3.1 状态：

1. Story 3.1 发布笔记接口：`done`

已核对代码事实：

- `POST /api/user/note` 已在 `UserNoteController` 中落地。
- `NoteCreateRequest` 已校验 `title`、`content`、`courseId`。
- `NoteServiceImpl.create()` 已从 `UserContextHolder` 读取当前用户，不信任前端作者 ID。
- 发布前已通过 `CourseMapper.countById()` 校验课程存在。
- `NoteMapper.insert()` 已写入 `title`、`content`、`user_id`、`course_id`、`view_count`、`create_time`、`update_time` 并回填新笔记 ID。
- 当前自动化测试仍受环境限制：`mvnw.cmd test` 在 PowerShell 环境中未能启动 Maven wrapper，系统 `mvn` 不可用。
- 2026-04-19 前后端联调测试确认：有效学生可通过发布页调用 `POST /api/user/note` 创建笔记，成功后跳转到详情页，并可通过 `GET /api/note/{id}` 读取 Markdown 正文。

当前进行中 Story：

- 暂无。

当前待验收 Story：

- 暂无；Story 8.1 与 Story 8.2 已完成独立 review 收口。

当前 ready-for-dev Story：

- Story 9.3-A：工具协议与 Python 白名单执行。

当前下一动作：

- Epic 8 已完成；Story 9.1 与 9.2 已完成，后续推进 Story 9.3-A 工具协议与 Python 白名单执行。

原因：

- Story 2.3 已完成“课程 -> 笔记列表 -> 笔记详情”的公共浏览闭环，Sprint 1 目标已经具备可演示路径。
- 本地注册补充已经对齐到当前代码和文档，身份基础不再阻塞学生发布笔记。
- Story 3.1 后端发布能力已实现并通过前后端联调验收，系统已从只读浏览推进到学生可发布内容。
- 当前发布入口、发布路由、发布页面和后端发布接口都已实现并通过联调；Story 3.4 的编辑模式边界已明确拆分到 Story 3.2。
- Story 3.5 合法导入并发布主路径已通过联调，非法扩展名、空文件、读取失败提示验收已补齐；随后已进入并完成 Story 3.2。
- Story 3.2 编辑回显、编辑保存和笔记编辑归属校验已落地；Story 3.3 删除自己的笔记也已在当前代码中完成。
- Story 1.4 已按当前已落地接口范围对齐为完成：笔记编辑 / 删除已做作者归属校验，评论发布不信任前端作者 ID；若未来新增学生侧评论删除能力，需继续复用同一 Service 约束。
- 当前评论域已形成最小闭环：`CommentController`、`CommentServiceImpl`、`CommentMapper` 与 `CommentMapper.xml` 已落地评论列表读取和评论发布后端接口，前端 `NoteDetailView.vue` 通过 `NoteCommentsSection` 已接入评论列表、加载态、空态、失败态和登录后评论提交。
- `Story 4.1` 与 `Story 4.2` 已按当前代码事实关闭；随后 `Story 5.1` 后台路由与布局、`Story 5.2` 后台统计、`Story 5.3` 管理员删除笔记和 `Story 5.4` 管理员删除评论均已完成，主线切换到 AI 学习助手。
- 2026-05-15：重新核对 `backend/pom.xml`、`backend/src/main/java/org/backend/controller`、`backend/src/main/java/org/backend/service/impl` 与 `frontend/src/views/notes/NoteDetailView.vue`，确认当前代码仍未引入 Spring AI、未实现 `POST /api/user/note/{id}/ai/chat`，也没有详情页 AI 入口；因此 Sprint 状态已回收到 `epic-6 = backlog`、`6-1-note-ai-chat = ready-for-dev`，表示 Epic 6 尚未开工而不是 `in-progress`。
- 2026-05-17：重新核对 GitHub OAuth 代码与文档，确认第三方登录已从“只有绑定表迁移”推进到 JustAuth 授权、回调、ticket 交换、本地用户映射和前端回调页；该认证增强不改变 Sprint 4 AI 主线。
- 2026-05-21：重新核对 `NoteServiceImpl`、`NoteCacheService`、`CommentServiceImpl`、`UserServiceImpl`、`AdminStatsServiceImpl`、`CourseServiceImpl` 与 `RedisCacheConfig`，确认后端已补齐课程列表、笔记列表、顶部搜索、评论列表、后台统计、个人中心统计/笔记列表/课程归档、后台评论列表与标题筛选的 Spring Cache 接入，并在笔记/评论/用户删除等写路径上补齐缓存失效；`backend/.\\mvnw.cmd -q test` 已通过。该项属于非 Story 型性能增强，不改变 Sprint 4 当前主线，下一条具体功能 Story 继续保持为 `Story 6.1`。
- 2026-05-26：重新核对 `AdminCourseController`、`AdminCourseServiceImpl`、`AdminCourseMapper.xml`、`frontend/src/api/admin.ts`、`frontend/src/views/admin/AdminCoursesView.vue` 与 `frontend/src/views/notes/NotePublishView.vue`，确认 `Story 7.1` 后台课程 CRUD 和 `Story 7.4` 拖拽式 Markdown 导入均已在当前代码中落地；这说明 Epic 7 并非纯 backlog，而是已部分完成并进入 `in-progress`。当时 AI 主线仍停留在 `Story 6.1`，该判断已在 2026-05-27 随 AI 对话落地后更新为 `Story 6.2`。
- 2026-04-20：`_bmad-output/implementation-artifacts/sprint-status.yaml` 已更新 `last_updated`，并与文档状态重新对齐；Story 3.3 `story-3.3-note-delete-own.md` 已补齐。
- 2026-04-24：重新核对 `frontend/src/views/user/PersonalCenter.vue`、`frontend/src/api/note.ts`、`backend/src/main/java/org/backend/controller/NoteController.java` 与 `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`，确认 Story 3.3 删除链路已完整落地；Sprint 状态同步更新为 `3-3-note-delete-own = done`，下一条具体功能 Story 改为 Story 4.1。
- 2026-04-30：重新核对 `backend/src/main/java/org/backend/controller/VerificationController.java`、`backend/src/main/resources/application.yml`、`backend/src/main/resources/application-dev.yml.example`、`backend/README.md` 与 `frontend/src/api/user.ts`，确认邮箱验证码链路和本地配置说明已在当前 `main` 工作区代码中完成；Sprint 文档已补齐到当前事实。
- 2026-04-30：`Story 4.1` 已补成独立 `story-4.1-comment-list.md` 并转为 `ready-for-dev`；当时下一条具体功能 Story 仍为 Story 4.1，下一步动作从“补文档”前移到“直接实现评论列表”。
- 2026-05-01：重新核对 `frontend/src/router/index.ts` 与当前源码目录，确认前端页面已从 `views/users` 收敛为 `views/auth`、`views/courses`、`views/notes` 和 `views/user` 四组；本轮同步修正文档引用路径，避免后续 story 文档继续指向旧目录。
- 2026-05-01：重新核对 `backend/src/main/resources/db/migration/V3__add_user_oauth_account_table.sql`，确认 `user_oauth_account` 已进入 Flyway 迁移层；基于 JustAuth 的正式登录接口、实体、Mapper 和前端回调页仍未实现，因此该项不改变当前下一条具体功能 Story。
- 2026-05-04：重新核对 `backend/src/main/java/org/backend/controller/CommentController.java`、`backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java`、`frontend/src/api/comment.ts`、`frontend/src/components/notes/NoteCommentsSection.vue` 与 `frontend/src/views/notes/NoteDetailView.vue`，确认评论列表与评论发布前后端主链路均已落地；本轮 `pnpm type-check` 通过，因此 Sprint 状态同步更新为 `1-4-note-comment-ownership = done`、`4-1-comment-list = done`、`4-2-comment-create = done`，下一条具体功能 Story 切换为 `Story 5.1`。
- 2026-05-08：重新核对 `frontend/src/router/index.ts`、`frontend/src/App.vue`、`frontend/src/utils/auth.ts` 和 `frontend/src/views/admin/*`，确认 `Story 5.1` 的后台路由空间、布局骨架、后台登录页、占位子页和前端管理员守卫已落地；本轮 `pnpm type-check` 通过，因此 Sprint 状态同步更新为 `epic-5 = in-progress`、`5-1-admin-routes-layout = in-progress`。
- 2026-05-09：根据集中验收结论，`Story 5.1` 已完成；管理员不需要普通前台可见后台入口，该项不再作为剩余缺口。Sprint 状态同步更新为 `5-1-admin-routes-layout = done`、`5-2-admin-stats-cards = ready-for-dev`，下一条具体功能 Story 切换为 `Story 5.2`。
- 2026-05-12：重新核对 `AdminStatsController`、`AdminStatsServiceImpl`、`AdminMapper.xml`、`DashboardView.vue`、`AdminNoteController`、`NoteServiceImpl.adminDelete()` 与 `AdminNotesView.vue`，确认 `Story 5.2` 后台统计接口与仪表盘、`Story 5.3` 管理员删除笔记均已按当前代码事实落地；`frontend` 目录下 `pnpm type-check` 通过，后端 `.\mvnw.cmd -q test` 仍因 wrapper 启动失败未通过。Sprint 状态同步更新为 `5-2-admin-stats-cards = done`、`5-3-admin-note-delete = done`、`5-4-admin-comment-delete = ready-for-dev`，下一条具体功能 Story 切换为 `Story 5.4`。
- 2026-05-13：重新核对 `backend/src/main/java/org/backend/controller/admin/AdminCommentController.java`、`backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java`、`backend/src/main/resources/org/backend/mapper/CommentMapper.xml`、`frontend/src/api/admin.ts` 与 `frontend/src/views/admin/AdminCommentsView.vue`，确认 `Story 5.4` 后台评论治理与管理员删除评论已按当前代码事实落地；当时 Sprint 状态同步更新为 `epic-5 = done`、`5-4-admin-comment-delete = done`、`epic-6 = in-progress`、`6-1-note-ai-chat = ready-for-dev`，下一条具体功能 Story 切换为 `Story 6.1`；该 Epic 6 状态已在 2026-05-15 基于“代码未开工”事实回收到 `epic-6 = backlog`。
- 2026-05-15：重新核对 `story-6.1-note-ai-chat.md`、`campus-notes-mvp-story-order.md`、`campus-notes-mvp-epics-overview.md` 和 `_bmad-output/implementation-artifacts/sprint-status.yaml`，确认 Epic 6 继续按 `6.1 AI 对话 -> 6.2 学习总结 -> 6.3 思维导图` 推进；`grounding / guardrails` 作为 `Story 6.1` 的验收边界保留，不再单列为重复 backlog Story。
- 2026-05-17：重新核对 `backend/pom.xml`、后端 controller / service 目录与 `frontend/src/views/notes/NoteDetailView.vue`，确认当前仍未引入 Spring AI、未实现 `POST /api/user/note/{id}/ai/*`，也没有详情页 AI 面板；`_bmad-output/implementation-artifacts/sprint-status.yaml` 已更新 `last_updated`，状态继续保持 `epic-6 = backlog`、`6-1-note-ai-chat = ready-for-dev`。
- 2026-05-27：重新复核当前代码与 Sprint 状态，确认 `Story 6.1` 已实现 Spring AI 依赖、AI 会话表、会话历史、最近消息记忆、SSE 流式问答和详情页 AI 入口；当时剩余未完成的高优先级主线切换为 `Story 6.2` 学习总结生成，`Story 6.3` Markmap 思维导图排在总结之后。
- 2026-05-27：用户确认当前已可通过 AI 会话直接要求模型总结当前笔记，且前后端联调测试已通过；因此 `Story 6.2` 按当前实现口径关闭为 `done`，下一条具体功能 Story 切换为 `Story 6.3` Markmap 思维导图渲染。
- 2026-05-28：重新复核 `UserNoteAiController`、`AiNoteServiceImpl`、`frontend/src/api/ai.ts`、`frontend/src/components/notes/NoteMindmapPanel.vue` 与 `frontend/src/composables/useNoteMindmap.ts`，确认 `Story 6.3` 已按当前代码事实落地；Sprint 状态应视为 `epic-6 = done`、`6-3-mindmap-rendering = done`。
- 2026-05-31：重新复核 `AdminStatsController`、`AdminStatsServiceImpl`、`AdminMapper.xml`、`DashboardView.vue`、`AdminStatsControllerTest` 与 `frontend/src/utils/__tests__/admin-stats.spec.ts`，确认 `Story 7.2` 已实现并进入 `review`；同日复核 `GlobalExceptionHandler`、`frontend/src/utils/request.ts`、`GlobalExceptionHandlerTest` 与 `request.spec.ts`，确认 `Story 7.3` 已实现并进入 `review`。当时无新的 `ready-for-dev` Story，下一步优先处理 `Story 7.2` 验收。
- 2026-06-14：项目收口复核确认 `Story 7.2` 与 `Story 7.3` 均已关闭为 `done`；`Epic 7 = done`，课程项目 MVP 开发主线已完成，当前没有新的 `ready-for-dev` Story。
- 2026-06-17：再次复核当前工作区代码与 active 计划，确认 Epic 6 / Epic 7 完成状态、测试基建和“当前无新的 ready-for-dev Story”的结论保持不变；本轮未发现需要重新打开的 deferred work 或新的主线 Story。
- Story 2.4 浏览量递增已随当前详情接口落地，不再阻塞后台统计。

新增后续状态：

- Epic 8：`done`
- Story 8.1：`done`
- Story 8.2：`done`
- Epic 9：`in-progress`
- Story 9.1：`done`
- Story 9.2：`done`
- Story 9.3-A：`ready-for-dev`
- Story 9.3-B：`backlog`
- Story 9.3-C：`backlog`
- Story 9.3-D：`backlog`

2026-09-30 状态复核（沿用 2026-09-28 验收记录，本轮未重跑功能回归）：Story 9.2 的 Python 测试 12 项、Ruff、Java 定向回归 21 项和后端全量回归 83 项均通过；浏览器与 Python 服务运行联调观察到 SSE `chunk` / `done` 事件，assistant 消息状态为 success。回顾中的 P0/P1 已关闭；P2 跟进项不阻塞下一条主线。原 Story 9.3 拆分为 9.3-A 至 9.3-D，下一条实现型 Story 为 9.3-A；跨请求熔断和健康检查路由归 9.3-D。

## 13. 交付节奏建议

如果按课程项目节奏推进，建议：

- 每个 Sprint 聚焦 1 个主目标
- 每个 Sprint 完成后保留可演示页面或接口
- 每个 Sprint 完成后同步更新 API 合同、权限矩阵和执行计划

## 14. 计划维护建议

执行过程中建议同步维护：

- `docs/exec-plans/active/campus-notes-mvp-epics-stories.md`
- `docs/exec-plans/active/campus-notes-mvp-sprint-plan.md`
- 相关 API / 权限 / 数据结构文档

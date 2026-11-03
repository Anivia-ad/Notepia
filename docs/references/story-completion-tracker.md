# Story 完成跟踪表

> 最后更新：2026-09-30；Epic 1-8 与 Story 9.1、9.2 已完成，原 Story 9.3 已拆分为 9.3-A 至 9.3-D，下一条为 9.3-A（ready-for-dev）。

## 目的
将当前仍需完成的 Story 统一整理为可追踪表格，便于按优先级推进实施。

## 何时阅读
在安排下一步开发任务、检查整体交付进度或准备阶段性汇报时阅读。

## 事实来源
- [../exec-plans/active/campus-notes-mvp-epics-stories.md](../exec-plans/active/campus-notes-mvp-epics-stories.md)
- 当前对话中已确认：`Story 1.1` 已完成
- 当前对话中已确认：`Story 1.2` 已通过 `POST /api/comment/test` 验收写操作登录校验链路
- 当前对话中已确认：`Story 1.3` 已完成，`/api/admin/test` 已通过未登录 `401`、学生 `403`、管理员 `200` 三类验收
- 当前对话中已确认：`Story 2.1` 已完成前端课程列表页面、路由与 `GET /api/course` 接入，且前端构建通过；`查看笔记` 入口已在 Story 2.2 中接到 `/notes?courseId=`
- 2026-04-14 当前代码核对确认：`Story 2.2` 已完成 `GET /api/note`、后端分页查询、前端 `/notes` 页面、课程页跳转和 API 契约同步；顶部 `/about` 死链 deferred work 已在 2026-04-13 收尾
- 2026-04-15 当前代码核对确认：`Story 2.3` 已完成 `GET /api/note/{id}`、后端详情联表查询、前端 `/notes/:id` 页面、列表详情入口、Markdown 渲染依赖和 API / 权限文档同步；当时尚未合并浏览量递增
- 2026-04-15 当前代码核对确认：本地注册补充已落地，包含 `POST /api/user/register`、`RegisterRequest`、`User.email`、默认学生角色、默认头像、注册页和前端注册 API；该补充归入认证基础状态，不改变下一推荐 Story
- 2026-04-16 文档漂移核对确认：`Story 1.4` 归属校验已补回 Epic / Story 文档和 Sprint 2 安全边界说明；它不改变下一推荐 Story，仍随编辑、删除和评论写接口分阶段验收
- 2026-04-17 当前代码核对确认：`App.vue` 已显示“发布笔记”入口并指向 `/note/publish`；2026-04-18 重新核对确认正式路由和发布页面已落地，原 Story 3.4 deferred work 已关闭
- 2026-04-17 当前代码核对确认：`GET /api/note/{id}` 已在 `NoteServiceImpl.detail()` 中调用 `incrementViewCount(id)`，`Story 2.4` 浏览量支持已随详情接口落地
- 2026-04-20 当前代码核对确认：顶部搜索已从 `GET /api/note/search-index` + Fuse.js 本地索引调整为 `GET /api/note/search` 后端分页搜索；前端通过 `useNoteSearch()` 调用后端并在下拉面板分页展示，搜索不调用详情接口、不递增浏览量
- 2026-04-19 当前代码核对确认：`NoteDetailView.vue` 已改用 `md-editor-v3` `MdPreview` 渲染 Markdown 正文，并移除项目显式维护的 `markdown-it`、`markdown-it-texmath`、`katex` 直接依赖；Story 2.3 保持已完成，属于实现收敛和样式优化
- 2026-04-18 当前代码核对确认：`POST /api/user/note` 后端发布链路已落地，包含 `NoteCreateRequest`、`NoteCreateResponse`、`NoteServiceImpl.create()`、课程存在性校验和 `NoteMapper.insert()`；2026-04-19 前后端联调已确认发布成功并可读取详情
- 2026-04-18 当前代码核对确认：`/note/publish` 前端发布页已落地，包含登录守卫、课程选择、Markdown 编辑器、草稿暂存、发布提交和成功后跳转详情页；2026-04-19 前后端联调已确认发布主路径成功，编辑模式拆分到 Story 3.2
- 2026-04-18 当前代码核对确认：Markdown 文件导入已在发布页落地，采用 `FileReader` 回填编辑器，支持 `.md` / `.markdown`、2MB 大小限制、空文件和读取失败提示；合法导入并发布主路径已通过联调
- 2026-04-19 手工验收确认：非法扩展名、空文件和读取失败提示均正常；Story 3.5 关闭为已完成
- 2026-04-19 当前代码核对确认：发布页取消操作已清理本机草稿并重置表单、导入文件名和拖拽态；`pnpm type-check` 通过，`pnpm build` 在当前沙箱环境仍因 `spawn EPERM` 失败
- 2026-04-19 当前代码核对确认：Story 3.2 已实现 `GET /api/user/note/{id}/edit`、`PUT /api/user/note/{id}`、`NoteUpdateRequest`、Service 层作者归属校验、前端 `/notes/:id/edit` 编辑页、编辑回显与保存 API 封装；前后端联调确认笔记回显和编辑更新均正常
- 2026-04-19 Sprint 状态重新对齐确认：`3-3-note-delete-own` 已标记为 `ready-for-dev`，当前没有 in-progress 或 review Story；下一条实现型 Story 为 `Story 3.3` 删除自己的笔记
- 2026-04-20 当前文档漂移核对确认：仓库内存在 `_bmad-output/implementation-artifacts/sprint-status.yaml`，当前 Sprint 状态已与 active 执行计划、Sprint Plan、Story Order 和本跟踪表对齐；`story-3.3-note-delete-own.md` 已补齐为下一条可执行 Story
- 2026-04-22 当前代码核对确认：当时个人中心“我的笔记”列表虽已出现删除按钮，但删除流程仍未落地，因此 Story 3.3 在该时点继续保持 `ready-for-dev`；该缺口已于 2026-04-24 关闭
- 2026-04-24 当前代码核对确认：后端已实现 `DELETE /api/user/note/{id}`、`NoteService.delete()`、`NoteMapper.deleteById()` 与作者归属校验；前端个人中心已接入删除确认、真实删除请求、成功提示和列表刷新，`frontend/src/api/note.ts` 已提供 `deleteNote()`，因此 Story 3.3 更新为已完成
- 2026-04-24 当前验证核对确认：`pnpm type-check` 在 `frontend/` 目录通过；`backend/.\\mvnw.cmd -q test` 仍因 Maven wrapper 启动失败而未通过，本轮未额外复跑删除接口联调
- 2026-04-24 Sprint 对齐结论：`Story 1.4` 曾作为跨写接口安全 Story 单独跟踪；当时下一条具体功能 Story 调整为 `Story 4.1` 评论列表查询
- 2026-04-30 文档重新对齐确认：`main` 分支当前代码已包含邮箱验证码环境配置和后端文档补充；`story-4.1-comment-list.md` 已创建，`Story 4.1` 当前状态提升为 `可开发`
- 2026-05-01 文档漂移修正确认：前端源码目录已从 `frontend/src/views/users/*` 拆分到 `frontend/src/views/auth/*`、`frontend/src/views/courses/*`、`frontend/src/views/notes/*` 和 `frontend/src/views/user/*`；当前仅修正文档路径，不改变 Sprint 优先级
- 2026-05-01 当前代码核对确认：`backend/src/main/resources/db/migration/V3__add_user_oauth_account_table.sql` 已新增 `user_oauth_account` Flyway 迁移脚本；基于 JustAuth 的正式第三方登录链路、实体和 Mapper 仍未落地，因此下一条具体功能 Story 继续保持 `Story 4.1`
- 2026-05-04 当前代码核对确认：`backend/src/main/java/org/backend/controller/CommentController.java`、`backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java`、`frontend/src/api/comment.ts`、`frontend/src/components/notes/NoteCommentsSection.vue` 与 `frontend/src/views/notes/NoteDetailView.vue` 已共同形成评论列表与评论发布前后端闭环；`frontend` 目录下 `pnpm type-check` 通过，因此 `Story 4.1`、`Story 4.2` 均调整为 `已完成`
- 2026-05-04 Sprint 对齐结论：`Story 1.4` 按当前已落地接口范围同步调整为 `已完成`，并清理 `_bmad-output/implementation-artifacts/sprint-status.yaml` 中重复的 `4-3-admin-comment-delete` 漂移项；当前下一条具体功能 Story 切换为 `Story 5.1`
- 2026-05-08 当前代码核对确认：`frontend/src/router/index.ts`、`frontend/src/App.vue`、`frontend/src/utils/auth.ts` 和 `frontend/src/views/admin/*` 已共同形成后台路由空间、后台登录页、后台布局骨架、占位子页和前端管理员守卫；`frontend` 目录下 `pnpm type-check` 通过，因此 `Story 5.1` 调整为 `进行中`
- 2026-05-09 文档与 Sprint 重新对齐确认：`Story 5.1` 已完成集中验收，管理员不需要普通前台可见后台入口；`_bmad-output/implementation-artifacts/sprint-status.yaml`、active 计划与下一条 Story 已统一切换为 `Story 5.2`
- 2026-05-12 当前代码核对确认：`AdminStatsController`、`AdminStatsServiceImpl`、`AdminMapper.xml`、`DashboardView.vue`、`AdminNoteController`、`NoteServiceImpl.adminDelete()` 与 `AdminNotesView.vue` 已共同形成后台统计与管理员删除笔记闭环；`frontend` 目录下 `pnpm type-check` 通过，因此 `Story 5.2`、`Story 5.3` 均调整为 `已完成`，下一条具体功能 Story 切换为 `Story 5.4`
- 2026-05-13 当前代码核对确认：`AdminCommentController`、`CommentServiceImpl.adminCommentList()`、`CommentMapper.xml`、`frontend/src/api/admin.ts` 与 `frontend/src/views/admin/AdminCommentsView.vue` 已共同形成后台评论治理与管理员删除评论闭环；Sprint 状态同步更新为 `5.4 = 已完成`，下一条具体功能 Story 切换为 `Story 6.1`
- 2026-05-15 当前代码核对确认：`backend/pom.xml` 仍未引入 Spring AI 依赖，`backend/src/main/java/org/backend/controller` / `service/impl` 目录下也尚未出现 `ai/chat`、`ai/summary` 或 `ai/mindmap` 相关实现；因此 `Story 6.1` 继续保持 `可开发`，Epic 6 的后续顺序维持为 `6.2 学习总结`、`6.3 思维导图渲染`
- 2026-05-17 当前代码核对确认：GitHub 第三方登录已通过 JustAuth、OAuth 账号绑定表、后端回调 / ticket 交换和前端 `/oauth/callback` 页面落地；该认证增强不改变当前 Sprint 主线。`backend/pom.xml` 仍未引入 Spring AI，`Story 6.1` 继续保持 `可开发`。
- 2026-05-21 当前代码核对确认：后端缓存优化已落地到课程列表、笔记列表、顶部搜索、评论列表、后台统计、个人中心统计/笔记列表/课程归档、后台评论列表与标题筛选，并在笔记/评论/用户删除等写路径补齐缓存失效；`backend/.\\mvnw.cmd -q test` 已通过。该项属于非 Story 型性能增强，不改变当前下一条具体功能 Story，继续保持为 `Story 6.1`。
- 2026-05-26 当前代码复核确认：`backend/src/main/java/org/backend/controller/admin/AdminCourseController.java`、`backend/src/main/java/org/backend/service/impl/AdminCourseServiceImpl.java`、`frontend/src/views/admin/AdminCoursesView.vue`、`frontend/src/api/admin.ts` 与 `frontend/src/views/notes/NotePublishView.vue` 已共同确认 `Story 7.1` 后台课程 CRUD 与 `Story 7.4` 拖拽式 Markdown 导入均已落地。
- 2026-05-26 当前代码复核确认：Spring AI OpenAI 兼容模型依赖、AI 会话表、`/api/user/note/{id}/ai/sessions/**`、`AiNoteService` 和详情页 AI 会话侧栏已落地；`Story 6.1` 更新为已完成，下一条 AI 主线转为 `Story 6.2` 学习总结生成。
- 2026-05-27 当前验收确认：用户可在已落地的 AI 会话中直接要求模型总结当前笔记，前后端联调测试已通过；`Story 6.2` 按当前实现口径更新为已完成，下一条 AI 主线转为 `Story 6.3` 思维导图渲染。
- 2026-06-14 当前收口确认：`Story 7.2` 后台更丰富图表与 `Story 7.3` 全局异常处理优化均已完成；`Epic 7` 更新为已完成，课程项目 MVP 开发主线已完成，当前没有新的 `ready-for-dev` Story。
- 2026-06-17 当前复核确认：`UserNoteAiController`、`AiNoteServiceImpl`、`GlobalExceptionHandler`、`AdminStatsController`、`AdminCourseController`、`NoteAiPanel.vue`、`NoteMindmapPanel.vue` 与测试基建相关文件的完成状态未变化；当前仍无新的实现型 `ready-for-dev` Story。
- 2026-08-11 当前代码复核确认：Story 8.1 的手写 AC 自动机、严格 UTF-8 配置加载、Unicode/繁简/拆字归一化、拼音候选通道和笔记标题 / 正文、评论正文写入闸门已落地；多轮修复已关闭除专项自动化测试外的 review finding，因此状态调整为 `待评审`。
- 2026-08-11 当前代码复核确认：Story 8.2 的运行期管理端重载接口尚未实现；Epic 9 的 `agent-service` 只有空目录，Story 9.1-9.3 均未进入开发。
- 2026-08-12 Story 8.2 已补齐管理员重载与状态接口、原子切换、观测字段、安全日志、确定性并发测试和运维说明，状态进入待评审；Epic 9 状态不变。
- 2026-08-25 当前代码复核确认：Story 9.1 已完成可运行的 `agent-service` FastAPI 骨架，包含 `/internal/health`、Bearer Token 服务认证、Pydantic 请求模型、UUID 校验、模拟 SSE 流式接口、`agent-service.http`、pytest 自动化测试和 Ruff 检查；Story 9.2、9.3 继续保持 `待开始`。

- 2026-09-30 状态复核确认：Story 9.2 已于 2026-09-28 完成验收和 P0/P1 回顾收口，Python pytest 12 项、Ruff、Java 定向 21 项和后端全量 83 项通过；浏览器收到 `chunk` / `done`，assistant 消息成功落库。原 Story 9.3 已拆分为 9.3-A 至 9.3-D，正式工具名冻结为 `summarize`、`quiz`、`mindmap`；9.3-A 进入 `ready-for-dev`，其余切片保持 `backlog`，本轮未重跑功能回归。

## 状态说明
- `已完成`：当前已完成主要验收目标
- `进行中`：已落基础设施或部分实现，但未完全满足验收标准
- `待评审`：核心实现已完成，仍需补测试、审查或验收才能关闭
- `可开发`：Story 范围和前置依赖已明确，可直接进入实现
- `待开始`：尚未开始或未形成可验收闭环

## Story 表格
| Epic | Story | 名称 | 当前状态 | 说明 |
| --- | --- | --- | --- | --- |
| Epic 1 | 1.4 | 笔记与评论归属校验 | 已完成 | 按当前已落地接口范围完成：笔记编辑 / 删除已做作者归属校验，评论发布不信任前端作者 ID；若未来新增学生侧评论删除能力，需复用同一 Service 约束 |
| Epic 3 | 3.1 | 发布笔记接口 | 已完成 | 后端实现已落地；前后端联调已确认学生发布成功和详情可读 |
| Epic 3 | 3.2 | 编辑自己的笔记 | 已完成 | 已实现编辑回显、编辑保存、前端编辑页和 Service 层作者归属校验；前后端联调确认笔记回显和编辑更新均正常 |
| Epic 3 | 3.3 | 删除自己的笔记 | 已完成 | 已实现 `DELETE /api/user/note/{id}`、Service 层作者归属校验、前端删除确认、真实删除请求、成功提示和个人中心列表刷新；本轮 `pnpm type-check` 通过 |
| Epic 3 | 3.4 | 前端笔记发布页面 | 已完成 | `/note/publish` 路由、登录守卫、发布页、课程选择、Markdown 编辑器、草稿暂存、取消清草稿 / 重置状态和发布提交已落地；2026-04-19 前后端联调已确认发布主路径成功；编辑模式拆分到 Story 3.2 |
| Epic 3 | 3.5 | Markdown 文件导入 | 已完成 | `FileReader` 导入代码已落地，合法导入并发布主路径已通过联调；非法扩展名、空文件和读取失败提示手工验收均正常 |
| Epic 4 | 4.1 | 评论列表查询 | 已完成 | 后端 `GET /api/note/{noteId}/comments`、前端评论区、加载态、空态和失败态均已落地；本轮 `pnpm type-check` 通过 |
| Epic 4 | 4.2 | 发表评论 | 已完成 | 后端 `POST /api/user/comments`、前端评论输入、提交交互和成功后刷新均已落地；本轮 `pnpm type-check` 通过 |
| Epic 5 | 5.1 | 后台路由与布局 | 已完成 | `/admin` 路由空间、后台登录页、后台布局、占位子页和前端管理员守卫已落地；2026-05-09 已完成集中验收，管理员不需要普通前台可见后台入口 |
| Epic 5 | 5.2 | 后台统计接口与仪表盘 | 已完成 | `GET /api/admin/stats`、统计 VO、`AdminMapper.xml` 聚合 SQL、后台统计卡片和课程分布图已落地；本轮 `pnpm type-check` 通过 |
| Epic 5 | 5.3 | 管理员删除笔记 | 已完成 | `DELETE /api/admin/note/{id}`、`NoteService.adminDelete()`、后台笔记管理列表与删除交互已落地 |
| Epic 5 | 5.4 | 管理员删除评论 | 已完成 | `GET /api/admin/comment`、`GET /api/admin/comment/note-titles`、`DELETE /api/admin/comment/{id}` 与后台评论管理页删除交互均已落地 |
| Epic 6 | 6.1 | 基于笔记内容的 AI 对话 | 已完成 | 已实现 Spring AI 依赖、单篇笔记内会话历史、最近消息记忆、SSE 流式问答和详情页 AI 侧栏 |
| Epic 6 | 6.2 | 学习总结生成 | 已完成 | 用户可在当前笔记的 AI 会话中直接要求总结笔记，前后端联调测试已通过；当前不强制新增独立总结接口 |
| Epic 7 | 7.2 | 更丰富的后台图表 | 已完成 | 已扩展 `overview / timeline / top-users / content-health` 四段式工作区，补齐 `AdminStatsControllerTest` 与 `admin-stats.spec.ts`，review follow-up 已关闭 |
| Epic 7 | 7.3 | 全局异常处理优化 | 已完成 | `GlobalExceptionHandler`、`extractErrorMessage`、`GlobalExceptionHandlerTest` 与 `request.spec.ts` 均已落地，扫尾 follow-up 已关闭 |
| Epic 8 | 8.1 | AC 自动机敏感词检测与写入闸门 | 已完成 | 手写 AC、严格 UTF-8、Markdown 可见文本、统一映射归一化、标题 / 正文 / 评论闸门及专项测试已完成，独立 review follow-up 已关闭 |
| Epic 8 | 8.2 | 内容合规配置重载与运行保障 | 已完成 | 管理员重载与状态接口、原子替换、失败保留旧实例、非阻塞状态、安全日志、鉴权/并发/非法 UTF-8 测试和运维说明已完成 |
| Epic 9 | 9.1 | Python Agent 服务基础与内部协议 | 已完成 | 已实现 FastAPI/Pydantic 服务、健康检查、AGENT_SERVICE_TOKEN 认证、UUID/请求字段校验、模拟 SSE、REST Client 示例、pytest 自动化测试和 Ruff 检查 |
| Epic 9 | 9.2 | Java-Python AI 对话迁移与 SSE 兼容 | 已完成 | Java Agent Client、UTF-8 SSE 映射、首 token 前安全降级、取消、事务化消息落库与 DeepSeek 配置已落地；Python / Java 定向及全量回归、真实 SSE 联调通过，P0/P1 回顾事项已关闭 |
| Epic 9 | 9.3-A | 工具协议与 Python 白名单执行 | 可开发 | 正式工具名为 `summarize`、`quiz`、`mindmap`；实现请求与模型调用双重白名单、参数校验、轮次和超时限制 |
| Epic 9 | 9.3-B | Java 工具执行边界与权限校验 | 待开始 | 依赖 9.3-A；由 Java 负责认证、用户 / 笔记 / 会话归属和业务工具执行 |
| Epic 9 | 9.3-C | 工具审计、幂等、Prompt 版本与合规闸门 | 待开始 | 依赖 9.3-A、9.3-B；补齐审计追踪、幂等、Prompt 版本和内容合规闸门 |
| Epic 9 | 9.3-D | Agent 跨请求熔断与健康检查路由 | 待开始 | 依赖 9.2、9.3-B；实现跨请求熔断状态机、健康检查和首 token 前安全降级 |

## 已完成 Story
| Epic | Story | 名称 | 当前状态 | 说明 |
| --- | --- | --- | --- | --- |
| Epic 1 | 1.1 | 登录接口与 JWT 签发 | 已完成 | 已在当前对话中确认完成 |
| Epic 1 | 1.2 | 写操作的后端登录校验 | 已完成 | 已通过 `POST /api/comment/test` 验收写操作登录校验链路；匿名请求返回 `401`，有效 Token 请求可通过并返回当前用户 ID |
| Epic 1 | 1.3 | `/api/admin/**` 的管理员保护 | 已完成 | 已实现 `JwtTokenAdminInterceptor`、`WebConfig` 注册和 `/api/admin/test` 验收接口；三类验收结果为未登录 `401`、学生 `403`、管理员 `200` |
| Epic 2 | 2.1 | 课程列表页面与接口接入 | 已完成 | `/courses` 页面调用 `GET /api/course`，展示 loading、空状态、错误状态和课程卡片；`查看笔记` 已接入 `/notes?courseId=` |
| Epic 2 | 2.2 | 带分页的笔记列表接口 | 已完成 | 已实现 `GET /api/note`、`PageResult`、`NoteListItemVO`、MyBatis XML 联表分页查询、前端 `/notes` 页面和 API 契约同步；列表项不返回 `content` |
| Epic 2 | 2.3 | 笔记详情页 | 已完成 | 已实现 `GET /api/note/{id}`、`NoteDetailVO`、MyBatis XML 详情联表查询、前端 `/notes/:id` 页面和列表详情入口；详情页使用 `md-editor-v3` `MdPreview` 展示 Markdown 正文、课程、作者、发布时间和浏览量 |
| Epic 2 | 2.4 | 笔记浏览量支持 | 已完成 | 详情接口访问时先递增 `note.view_count`，再返回包含最新 `viewCount` 的笔记详情；后续后台统计复用该字段 |
| Epic 7 | 7.1 | 后台课程 CRUD | 已完成 | 后端已实现课程列表、院系列表、新增、编辑、删除接口；前端 `/admin/courses` 已接入真实课程管理与批量删除交互 |
| Epic 6 | 6.3 | 思维导图渲染 | 已完成 | 后端已实现 `POST /api/user/note/{id}/ai/mindmap`，前端已通过 `NoteMindmapPanel.vue` + Markmap 渲染思维导图 |
| Epic 7 | 7.4 | 拖拽式 Markdown 导入 | 已完成 | 发布页导入区域已接入拖拽事件，支持拖入 `.md` / `.markdown` 文件并用 `FileReader` 按 UTF-8 读取后回填编辑器 |

## 建议下一步
1. Story 9.1、9.2 已完成；进入 9.3-A，实现 `summarize` / `quiz` / `mindmap` 工具协议与 Python 双重白名单。
2. 按 9.3-A → 9.3-B → 9.3-C / 9.3-D 的依赖顺序推进，保留 Story 9.2 的 P2 跟进项但不阻塞 9.3-A。
3. 每个切片完成后执行对应 Python / Java 回归；Epic 9 收口时重新进行真实登录态联调。

## Story 2.1 Review Follow-ups

| 优先级 | 文件 | 问题 | 后续处理建议 | 状态 |
| --- | --- | --- | --- | --- |
| P2 | `frontend/src/App.vue` | 顶部导航保留 `/about` 链接，但当前 `frontend/src/router/index.ts` 未注册 `/about`。 | 2026-04-13 已改为指向已注册的 `/notes`。 | 已处理 |
| P2 | `frontend/src/views/courses/CourseListView.vue` | `查看笔记` 是课程卡片主要动作，但原先没有 click handler、`RouterLink` 或禁用状态。 | 已在 Story 2.2 中改为跳转到 `/notes?courseId={course.id}`。 | 已处理 |

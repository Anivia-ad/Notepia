# 项目 Epic / Story 总表

## 说明

- 项目：校园 Markdown 笔记社区与 AI 学习助手
- 数据来源：`docs/exec-plans/active/campus-notes-mvp-epics-stories.md`、`docs/exec-plans/active/campus-notes-mvp-epics-overview.md`、`docs/references/story-completion-tracker.md`
- 状态口径：截至 2026-08-25 的 active 计划与代码复核结果。Epic 1-8 已完成；Story 9.1 已完成，Story 9.2-9.3 仍为 `待开始`。

| Epic | Epic 目标 | Story | Story 名称 | Story 目标 / 范围 | 关键验收 / 产出 | 当前状态 |
| --- | --- | --- | --- | --- | --- | --- |
| Epic 1：认证与授权基础 | 建立登录、JWT、管理员保护和资源归属校验能力，为写操作与后台接口提供安全边界。 | 1.1 | 登录接口与 JWT 签发 | 实现用户名密码登录、BCrypt 校验与 JWT 签发。 | `POST /api/user/login` 可用；JWT 携带 `userId`、`role`；响应不返回密码字段。 | 已完成 |
| Epic 1：认证与授权基础 | 建立登录、JWT、管理员保护和资源归属校验能力，为写操作与后台接口提供安全边界。 | 1.2 | 后端登录态解析与权限基础设施 | 建立 JWT 解析、请求上下文和基础鉴权设施。 | 可从请求头解析 JWT；提取 `userId`、`role`；区分未登录、普通用户和管理员。 | 已完成 |
| Epic 1：认证与授权基础 | 建立登录、JWT、管理员保护和资源归属校验能力，为写操作与后台接口提供安全边界。 | 1.3 | `/api/admin/**` 管理员保护基础链路 | 统一保护管理员接口。 | 未登录返回 `401`；非管理员返回 `403`；管理员可访问 `/api/admin/**`。 | 已完成 |
| Epic 1：认证与授权基础 | 建立登录、JWT、管理员保护和资源归属校验能力，为写操作与后台接口提供安全边界。 | 1.4 | 笔记与评论归属校验 | 将资源所有者校验收敛到后端 Service 层。 | 笔记编辑 / 删除校验作者归属；评论发布不信任前端作者 ID；管理员治理接口单独授权。 | 已完成 |
| Epic 2：课程与笔记公开浏览闭环 | 让匿名访客完成课程发现、笔记列表和 Markdown 详情阅读主流程。 | 2.1 | 课程列表前后端联通 | 打通课程列表展示能力。 | 前端调用 `GET /api/course`；页面展示课程列表；课程可作为笔记筛选维度。 | 已完成 |
| Epic 2：课程与笔记公开浏览闭环 | 让匿名访客完成课程发现、笔记列表和 Markdown 详情阅读主流程。 | 2.2 | 笔记列表接口与分页 | 实现笔记分页列表能力。 | `GET /api/note` 支持分页和课程筛选；返回笔记基础信息、课程和作者信息。 | 已完成 |
| Epic 2：课程与笔记公开浏览闭环 | 让匿名访客完成课程发现、笔记列表和 Markdown 详情阅读主流程。 | 2.3 | 笔记详情页与详情接口 | 实现单篇笔记详情查看能力。 | `GET /api/note/{id}` 可用；详情页渲染 Markdown；展示课程、作者和时间信息。 | 已完成 |
| Epic 2：课程与笔记公开浏览闭环 | 让匿名访客完成课程发现、笔记列表和 Markdown 详情阅读主流程。 | 2.4 | 笔记浏览量支持 | 访问笔记详情时记录浏览量。 | 有效详情访问递增 `note.view_count`；详情响应返回最新 `viewCount`；无效 ID 不更新浏览量。 | 已完成 |
| Epic 3：笔记创作与 Markdown 导入 | 让学生发布、编辑、删除自己的 Markdown 笔记，并支持本地 Markdown 文件导入。 | 3.1 | 笔记发布接口 | 实现登录学生发布笔记。 | `POST /api/user/note` 可用；仅登录用户可发布；标题、正文、课程必填。 | 已完成 |
| Epic 3：笔记创作与 Markdown 导入 | 让学生发布、编辑、删除自己的 Markdown 笔记，并支持本地 Markdown 文件导入。 | 3.2 | 笔记编辑与归属校验 | 实现学生编辑自己的笔记。 | `GET /api/user/note/{id}/edit` 回显；`PUT /api/user/note/{id}` 保存；非作者无权编辑。 | 已完成 |
| Epic 3：笔记创作与 Markdown 导入 | 让学生发布、编辑、删除自己的 Markdown 笔记，并支持本地 Markdown 文件导入。 | 3.3 | 笔记删除与归属校验 | 实现学生删除自己的笔记。 | `DELETE /api/user/note/{id}` 可用；仅作者可删除；前端有删除确认和列表刷新。 | 已完成 |
| Epic 3：笔记创作与 Markdown 导入 | 让学生发布、编辑、删除自己的 Markdown 笔记，并支持本地 Markdown 文件导入。 | 3.4 | 前端笔记发布页面 | 实现前端发布页面。 | `/note/publish` 可用；支持课程选择、标题、Markdown 编辑、校验和发布后跳转详情。 | 已完成 |
| Epic 3：笔记创作与 Markdown 导入 | 让学生发布、编辑、删除自己的 Markdown 笔记，并支持本地 Markdown 文件导入。 | 3.5 | Markdown 文件导入 | 实现前端 Markdown 文件导入并回填编辑器。 | 支持 `.md`、`.markdown`；使用 `FileReader`；非法扩展名、空文件和读取失败有提示。 | 已完成 |
| Epic 4：评论互动 | 在笔记详情页提供轻量讨论能力。 | 4.1 | 评论列表查询 | 查询某篇笔记的评论列表。 | `GET /api/note/{noteId}/comments` 可用；返回评论内容、作者和时间。 | 已完成 |
| Epic 4：评论互动 | 在笔记详情页提供轻量讨论能力。 | 4.2 | 评论发布能力 | 登录用户在笔记详情页发表评论。 | `POST /api/user/comments` 可用；仅登录用户可发；提交后评论区刷新。 | 已完成 |
| Epic 5：管理后台 MVP | 在同一 Vue 项目中实现最小真实后台，满足演示和基础治理需求。 | 5.1 | 后台路由与布局 | 建立管理员后台路由空间与布局。 | `/admin` 及子路由可用；后台与公共前台布局分离；管理员通过 `/admin/login` 进入。 | 已完成 |
| Epic 5：管理后台 MVP | 在同一 Vue 项目中实现最小真实后台，满足演示和基础治理需求。 | 5.2 | 后台统计接口与仪表盘 | 实现基础统计卡片和图表。 | `GET /api/admin/stats` 可用；仪表盘展示统计卡片和至少 1 个图表。 | 已完成 |
| Epic 5：管理后台 MVP | 在同一 Vue 项目中实现最小真实后台，满足演示和基础治理需求。 | 5.3 | 管理员删除笔记 | 管理员删除任意笔记。 | `DELETE /api/admin/note/{id}` 可用；普通用户无法访问；删除后列表可刷新。 | 已完成 |
| Epic 5：管理后台 MVP | 在同一 Vue 项目中实现最小真实后台，满足演示和基础治理需求。 | 5.4 | 管理员删除评论 | 管理员删除任意评论。 | `GET /api/admin/comment`、`GET /api/admin/comment/note-titles`、`DELETE /api/admin/comment/{id}` 可用。 | 已完成 |
| Epic 6：AI 学习助手 | 基于当前笔记内容提供 AI 问答、学习总结和 Markmap 思维导图。 | 6.1 | 笔记 AI 问答接口 | 围绕当前笔记实现 AI 会话与提问。 | `/api/user/note/{id}/ai/sessions/**` 会话接口和 SSE 问答接口可用；回答基于当前笔记内容。 | 已完成 |
| Epic 6：AI 学习助手 | 基于当前笔记内容提供 AI 问答、学习总结和 Markmap 思维导图。 | 6.2 | 笔记总结接口 | 根据当前笔记生成结构化总结。 | 当前复用 AI 会话完成总结；总结围绕当前笔记内容；暂不强制独立 `/summary` 接口。 | 已完成 |
| Epic 6：AI 学习助手 | 基于当前笔记内容提供 AI 问答、学习总结和 Markmap 思维导图。 | 6.3 | 笔记思维导图接口与前端渲染 | 生成并展示 Markmap 思维导图。 | `POST /api/user/note/{id}/ai/mindmap` 可用；返回可渲染 Markdown；前端详情页可查看思维导图。 | 已完成 |
| Epic 7：P1 增强能力 | 在主业务闭环稳定后补齐后台课程维护、图表增强、错误处理和导入体验。 | 7.1 | 后台课程 CRUD | 管理员维护课程数据。 | 课程列表、院系列表、新增、编辑、删除接口可用；前端 `/admin/courses` 接入真实管理流程。 | 已完成 |
| Epic 7：P1 增强能力 | 在主业务闭环稳定后补齐后台课程维护、图表增强、错误处理和导入体验。 | 7.2 | 更丰富的后台图表 | 扩展后台趋势、活跃用户和内容健康度图表。 | `timeline`、`top-users`、`content-health` 统计接口可用；后台仪表盘形成四段式工作区。 | 已完成 |
| Epic 7：P1 增强能力 | 在主业务闭环稳定后补齐后台课程维护、图表增强、错误处理和导入体验。 | 7.3 | 全局异常处理优化 | 统一后端异常映射和前端错误反馈。 | `GlobalExceptionHandler` 统一常见异常；前端复用 `extractErrorMessage(error)`；兜底异常带短 traceId。 | 已完成 |
| Epic 7：P1 增强能力 | 在主业务闭环稳定后补齐后台课程维护、图表增强、错误处理和导入体验。 | 7.4 | 拖拽式 Markdown 导入 | 优化发布页 Markdown 导入交互。 | 发布页支持拖入 `.md` / `.markdown` 文件；仍复用前端 `FileReader -> 编辑器回填 -> 发布` 流程。 | 已完成 |
| Epic 8：内容合规基础能力 | 在笔记和评论写入数据库前建立后端内容合规闸门。 | 8.1 | AC 自动机敏感词检测与写入闸门 | 使用手写 AC 自动机检测配置型敏感词，并在 Service 写入前拒绝高风险内容。 | 手写 matcher、严格 UTF-8、Markdown 可见文本、统一映射归一化、标题 / 正文 / 评论闸门和专项测试已完成。 | 已完成 |
| Epic 8：内容合规基础能力 | 在笔记和评论写入数据库前建立后端内容合规闸门。 | 8.2 | 内容合规配置重载与运行保障 | 提供安全的运行期重载、配置校验与可观测性。 | 管理员重载与状态接口、原子替换、失败保留旧实例、非阻塞状态、安全日志、鉴权/并发/非法 UTF-8 测试和运维说明已完成。 | 已完成 |
| Epic 9：Python Agent 升级能力 | 在保留 Java 鉴权、业务数据和前端协议边界的前提下引入 Python Agent 服务。 | 9.1 | Python Agent 服务基础与内部协议 | 初始化 FastAPI/Pydantic 服务、服务认证、健康检查和模拟 SSE 协议。 | 已实现 `GET /internal/health`、带 `AGENT_SERVICE_TOKEN` 的 `POST /internal/v1/agent/runs/stream`、请求模型、UUID 校验、REST Client 示例、pytest 测试和 Ruff 检查。 | 已完成 |
| Epic 9：Python Agent 升级能力 | 在保留 Java 鉴权、业务数据和前端协议边界的前提下引入 Python Agent 服务。 | 9.2 | Java-Python AI 对话迁移与 SSE 兼容 | 由 Java 调用 Python Agent，同时保持现有鉴权、会话持久化和 SSE 契约。 | 依赖 Story 9.1；当前 AI 对话仍由 Spring AI 在 Java 后端中编排。 | 待开始 |
| Epic 9：Python Agent 升级能力 | 在保留 Java 鉴权、业务数据和前端协议边界的前提下引入 Python Agent 服务。 | 9.3 | Agent 工具编排与学习能力扩展 | 增加总结、测验和思维导图白名单工具，业务数据工具继续由 Java 校验和执行。 | 依赖 Story 9.2；尚未实现 Python Agent 工具编排。 | 待开始 |


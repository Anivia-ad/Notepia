# 校园 Markdown 笔记社区 MVP Epics / Stories

## 1. 文档目标

本文档将项目 PRD 拆解为可执行的 Epic 与 Story，为后续 Sprint Planning 和开发实施提供统一顺序。

## 2. 拆解原则

- 优先交付最小可运行、可演示闭环
- 先完成基础能力，再叠加后台和 AI 能力
- 每个 Story 尽量具备明确输入、输出和验收标准
- 保持与现有架构约束一致

## 3. Epic 总览

- Epic 1：项目基础与认证能力
- Epic 2：课程与笔记公共浏览能力
- Epic 3：笔记创作与 Markdown 导入能力
- Epic 4：评论与内容互动能力
- Epic 5：管理后台与治理能力
- Epic 6：AI 学习助手能力
- Epic 7：P1 增强能力
- Epic 8：内容合规基础能力
- Epic 9：Python Agent 升级能力

## 4. Epic 1：项目基础与认证能力

### Story 1.1 登录接口与 JWT 签发

目标：实现用户名密码登录、BCrypt 校验与 JWT 签发。

验收标准：

- 提供 `POST /api/user/login`
- 校验数据库中 BCrypt 密码
- 返回包含 `userId` 和 `role` 的 JWT
- 响应不返回密码相关字段

### Story 1.2 后端登录态解析与权限基础设施

目标：建立 JWT 解析、请求上下文和管理员鉴权基础设施。

验收标准：

- 能从请求头解析 JWT
- 能提取 `userId` 与 `role`
- 能区分未登录、普通用户、管理员
- `/api/admin/**` 具备统一保护能力

### Story 1.3 `/api/admin/**` 管理员保护基础链路

目标：在已具备 JWT 解析和请求上下文的基础上，实现管理员接口统一保护能力。

验收标准：

- `/api/admin/**` 请求必须先经过登录态解析
- 未登录或 Token 无效时返回 `401`
- 已登录但非管理员访问时返回 `403`
- 管理员访问时允许进入目标接口，并能读取当前用户信息

### Story 1.4 笔记与评论归属校验

目标：在笔记、评论写接口陆续落地时，把资源所有者校验收敛到后端 Service 层。

验收标准：

- 笔记编辑、删除必须校验当前用户是否为笔记作者
- 评论删除必须校验当前用户是否为评论作者，管理员治理接口除外
- 非资源所有者访问时返回清晰无权限响应
- 前端隐藏按钮只能改善体验，不能替代后端校验

## 5. Epic 2：课程与笔记公共浏览能力

### Story 2.1 课程列表前后端联通

目标：打通课程列表展示能力。

验收标准：

- 前端可调用 `GET /api/course`
- 页面可展示课程列表
- 课程可作为后续笔记筛选或归属维度

### Story 2.2 笔记列表接口与分页

目标：实现笔记分页列表能力。

验收标准：

- 提供 `GET /api/note`
- 支持分页参数
- 返回笔记基础信息及必要的课程/作者展示信息

### Story 2.3 笔记详情页与详情接口

目标：实现笔记详情查看能力。

验收标准：

- 提供 `GET /api/note/{id}`
- 详情页正确渲染 Markdown
- 详情页展示课程、作者、发布时间等基础信息

### Story 2.4 笔记浏览量支持

目标：在用户访问笔记详情时记录浏览量，为后续后台统计和热门内容排序提供基础数据。

验收标准：

- `GET /api/note/{id}` 成功读取有效笔记时递增 `note.view_count`
- 不存在或非法的笔记 id 不应产生浏览量更新
- 详情响应返回最新 `viewCount`
- 后续统计能力复用 `note.view_count` 作为浏览量口径

## 6. Epic 3：笔记创作与 Markdown 导入能力

### Story 3.1 笔记发布接口

目标：实现学生发布笔记。

验收标准：

- 提供 `POST /api/user/note`
- 仅登录用户可发布
- 必填字段至少包括标题、正文、课程归属

### Story 3.2 笔记编辑与归属校验

目标：实现学生编辑自己的笔记。

验收标准：

- 提供 `PUT /api/user/note/{id}`
- 仅资源所有者可编辑
- 非所有者返回无权限错误

### Story 3.3 笔记删除与归属校验

目标：实现学生删除自己的笔记。

验收标准：

- 提供 `DELETE /api/user/note/{id}`
- 仅资源所有者可删除
- 非所有者返回无权限错误

### Story 3.4 前端笔记发布页面

目标：实现前端发布页面；编辑模式拆分到 Story 3.2。

验收标准：

- 提供创建页面
- 支持标题、课程、Markdown 正文编辑
- 表单校验清晰可见
- 发布成功后跳转笔记详情页
- 编辑模式随 Story 3.2 的 `PUT /api/user/note/{id}` 与归属校验接入

### Story 3.5 Markdown 文件导入

目标：实现前端 Markdown 导入并回填编辑器。

验收标准：

- 支持 `.md` 和 `.markdown`
- 使用 `FileReader`
- 导入后填充编辑器
- 对非法扩展名、空文件、读取失败有提示

## 7. Epic 4：评论与内容互动能力

### Story 4.1 评论列表查询

目标：实现某篇笔记评论列表查询。

验收标准：

- 提供 `GET /api/note/{noteId}/comments`
- 返回评论内容、作者和时间等必要信息

### Story 4.2 评论发布能力

目标：实现登录学生发表评论。

验收标准：

- 提供 `POST /api/user/comments`
- 仅登录用户可发表评论
- 笔记详情页可直接提交评论

## 8. Epic 5：管理后台与治理能力

### Story 5.1 后台路由与布局

目标：在同一 Vue 项目中建立管理员后台布局与入口。

验收标准：

- 提供 `/admin` 及子路由
- 管理后台与公共前台布局分离
- 管理员用户可通过 `/admin/login` 与 `/admin` 受保护路由进入后台
- 普通前台不要求提供可见后台入口

### Story 5.2 后台统计接口与仪表盘

目标：实现基础统计卡片和图表。

验收标准：

- 提供 `GET /api/admin/stats`
- 仪表盘至少展示 4 个统计卡片
- 至少展示 1 个图表

### Story 5.3 管理员删除笔记

目标：管理员删除任意笔记。

验收标准：

- 提供 `DELETE /api/admin/note/{id}`
- 普通用户无法访问
- 删除后列表可刷新

### Story 5.4 管理员删除评论

目标：管理员删除任意评论。

验收标准：

- 提供 `DELETE /api/admin/comment/{id}`
- 普通用户无法访问
- 删除后列表可刷新

## 9. Epic 6：AI 学习助手能力

### Story 6.1 笔记 AI 问答接口

目标：围绕当前笔记实现 AI 提问。

验收标准：

- 提供 `/api/user/note/{id}/ai/sessions/**` 会话接口与 `POST /api/user/note/{id}/ai/sessions/{sessionId}/chat` 流式问答接口
- AI 输入上下文来自当前笔记内容
- 上下文不足时明确提示而非编造答案

### Story 6.2 笔记总结接口

目标：根据当前笔记生成结构化总结。

验收标准：

- 当前可通过同一 AI 会话直接要求总结当前笔记
- 总结结果应围绕当前笔记内容返回结构清晰的中文输出
- 如后续需要一键总结按钮或固定返回结构，可再补独立 `/summary` 接口

### Story 6.3 笔记思维导图接口与前端渲染

目标：生成并展示 Markmap 思维导图。

验收标准：

- 提供 `POST /api/user/note/{id}/ai/mindmap`
- 返回可供 Markmap.js 渲染的结构化结果
- 前端可在详情页查看思维导图

## 10. Epic 7：P1 增强能力

### Story 7.1 后台课程 CRUD

目标：管理员管理课程数据。

### Story 7.2 更丰富的后台图表

目标：补充更多趋势图和分布图。

### Story 7.3 全局异常处理优化

目标：统一后端异常映射和前端错误反馈。

### Story 7.4 拖拽式 Markdown 导入

目标：优化导入交互体验。

## 11. Epic 8：内容合规基础能力

### Story 8.1 AC 自动机敏感词检测与写入闸门

目标：在笔记正文和评论写入数据库前，通过自行实现的 AC 自动机完成配置型敏感词检测。

验收标准：

- 敏感词词表以 UTF-8 资源读取，构建 Trie、fail 指针和输出状态
- matcher 在启动时构建并由请求复用，不得每次检查重新建树
- 笔记发布、笔记编辑和评论发布命中时，在 Mapper 写入前抛出统一业务异常
- 响应不暴露具体命中词
- 覆盖普通命中、重叠词、fail 跳转、安全文本、空文本和空词表测试

### Story 8.2 内容合规配置重载与运行保障

目标：在 8.1 稳定后补齐 matcher 原子重载、配置校验、日志和可观测性。

验收标准：

- 新 matcher 完整构建后一次性替换旧引用，请求线程不能读取半初始化状态
- 非法词表和重载失败不得破坏当前可用 matcher
- 日志不得记录用户完整正文或具体敏感词
- 明确启动失败、空词表和重载失败策略

## 12. Epic 9：Python Agent 升级能力

### Story 9.1 Python Agent 服务基础与内部协议

目标：新增内部 Python Agent 服务和版本化调用协议，为多步骤 AI 能力提供独立运行边界。

验收标准：

- 新增独立 `agent-service`，使用 FastAPI + Pydantic 提供健康检查和流式运行接口
- 前端不得直接访问 Python 服务
- Python 不直接访问 MySQL 业务表，不复制 JWT 和角色权限逻辑
- 内部请求包含 requestId、可信用户上下文、笔记 Markdown、最近消息窗口和允许工具列表
- 内部接口具备服务认证、超时和 UTF-8 流式事件约定；服务间认证使用独立的 `AGENT_SERVICE_TOKEN`，不转发或复用前端用户 JWT
- 骨架初始化：`uv python install 3.12` → `uv init --bare --python 3.12` → `uv add fastapi "uvicorn[standard]" pydantic-settings httpx openai` → `uv add --dev pytest pytest-asyncio ruff`
- 第一版范围仅为 `GET /internal/health` 与 `POST /internal/v1/agent/runs/stream`（返回模拟 SSE 事件，不接真实模型）
- 推进顺序：健康检查 → 带 `AGENT_SERVICE_TOKEN` 的模拟流式接口 → Pydantic 模型 → 接入真实模型 → Java 侧 Agent Client → 评估引入 LangGraph/工具编排

Harness Engineering 约束（结构维持秩序）：

- **强类型校验**：所有请求/响应模型必须用 Pydantic v2 定义，设置 `Field(..., min_length=1)` / `conlist(min_length=1)` 等约束；模型输出格式错误时在 Python 边界就拦截（HTTP 422），不让错误传播到 Java
- **健康检查**：Java 侧定期调用 `/internal/health`，连续失败时标记服务不可用并快速降级到 Spring AI，避免用户等到超时才发现 Python 挂了
- **超时兜底**：Python 调模型时设置 `timeout=30s`（或配置项），Java 调 Python 时用 `WebClient.timeout(60s)` 二次兜底；超时直接返回 `event: error`，不阻塞线程
- **请求级 traceId**：每个请求带独立 `requestId`（UUID），Python 日志、Java 日志、审计表都记录此 ID，方便跨服务排查问题
- **无状态设计**：Python 进程不维护任何跨请求状态；会话历史、用户上下文全由 Java 传入，Python 用完即弃

### Story 9.2 Java-Python AI 对话迁移与 SSE 兼容

目标：由 Spring Boot 调用 Python Agent 完成笔记问答，同时保持现有前端和数据持久化行为兼容。

验收标准：

- Java 继续负责 JWT、笔记读取、会话归属和消息落库
- Java 把 Python 内部事件映射为现有 `chunk`、`done`、`error`
- 前端现有 AI API 和会话 UI 第一阶段无需改造
- 使用配置开关选择 Spring AI 或 Python Agent 实现
- 已开始输出 token 后不得自动切换实现，避免重复回答和重复落库

Harness Engineering 约束：

- **笔记内容截断在 Java 侧完成**：复用 `AiNoteServiceImpl.truncateMarkdownForPrompt()` 的结构感知截断逻辑（段落边界 + 代码块闭合），在组装内部协议请求体前统一截断 `note.content`，Python 只接收已截断的内容；截断后在末尾补 `AI_NOTE_TRUNCATED_SUFFIX` 显式标记
- **会话记忆窗口配置化**：当前 `MEMORY_MESSAGE_LIMIT=12` 改为配置项（`application.yml` 或环境变量），Java 传给 Python 时只带最近 N 条消息，避免上下文膨胀
- **熔断与降级**：引入 Resilience4j CircuitBreaker，连续 N 次调 Python 失败后自动熔断并切回 Spring AI，快速返回"AI 服务暂时不可用"，避免雪崩
- **取消信号传播**：当 SSE Flux 被 cancel（前端断开）时，Java 主动关闭 Python HTTP 连接或发取消信号，避免 Python 继续消耗 token
- **Java 管状态，Python 无状态**：`ai_chat_session` / `ai_chat_message` 表持久化继续留在 Java 侧，Python 只负责"接收上下文 + 当前问题 → 返回推理结果"

### Story 9.3 Agent 工具编排与学习能力扩展

目标：在 Python Agent 中加入受控学习工具，并复用 Java 的业务权限和内容合规能力。

验收标准：

- 支持总结、测验、思维导图等白名单工具
- 涉及业务数据的工具由 Java 校验权限并执行，Python 不直接查业务库
- 用户问题在转发 Agent 前可复用 Epic 8 的合规服务
- 非流式最终结果可执行合规检查；流式输出治理作为独立后续设计，不在本 Story 中伪装为已解决
- 工具调用具备超时、最大轮次和审计字段

Harness Engineering 约束：

- **白名单强制约束**：Python Agent 只接受请求体 `allowedTools` 列表内的工具名，模型调用白名单外的工具直接拒绝并返回 `event: error`，不给模型"试探"权限边界的机会
- **幂等 + 审计**：涉及写操作的工具（如"保存学习笔记"）必须带 `requestId` 去重，Java 侧落库前检查是否重复调用；所有工具调用记录 `userId`、`toolName`、`args`、`timestamp`、`status` 到审计表
- **超时 + 最大轮次硬限**：配置 `MAX_TOOL_ROUNDS=5`（环境变量或 `application.yml`）和单次工具 `timeout=10s`，Python 侧用 asyncio timeout 兜底，避免模型陷入工具调用死循环
- **Prompt 配置外置 + 版本化**：把 system prompt 从代码提取到 `application.yml` 或独立的 `prompts.yml`，Java 和 Python 共享同一份；Prompt 改动纳入 Git 并打 tag（如 `prompt-v2-tool-grounding`），内部协议请求体带 `promptVersion` 字段，审计表记录使用的 prompt 版本

## 13. 推荐实施顺序

建议先做：

1. 1.1 登录接口与 JWT
2. 1.2 后端鉴权基础设施
3. 1.3 `/api/admin/**` 管理员保护
4. 2.1 课程列表联通
5. 2.2 笔记列表分页
6. 2.3 笔记详情
7. 3.1 笔记发布
8. 3.4 前端发布编辑页
9. 3.2 笔记编辑
10. 3.3 笔记删除
11. 3.5 Markdown 导入
12. 4.1 评论列表
13. 4.2 评论发布
14. 5.1 后台路由布局
15. 5.2 后台统计
16. 5.3 管理员删笔记
17. 5.4 管理员删评论
18. 6.1 AI 问答
19. 6.2 AI 总结
20. 6.3 思维导图
21. 8.1 AC 自动机敏感词检测与写入闸门
22. 8.2 内容合规配置重载与运行保障
23. 9.1 Python Agent 服务基础与内部协议
24. 9.2 Java-Python AI 对话迁移与 SSE 兼容
25. 9.3 Agent 工具编排与学习能力扩展

当前下一条 Story：`Story 8.1`。

## 14. Definition of Done

一个 Story 完成时至少应满足：

- 功能代码已落地
- 必要接口已联通
- 权限逻辑正确
- 文档同步完成（如涉及 API / 权限 / 数据结构）
- 可通过页面或接口完成演示

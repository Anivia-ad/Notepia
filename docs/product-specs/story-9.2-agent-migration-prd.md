---
title: Story 9.2 Java-Python AI 对话迁移与 SSE 兼容
status: final
created: 2026-09-07
updated: 2026-09-28
---

# Story 9.2 Java-Python AI 对话迁移与 SSE 兼容

## 0. 文档目的

本文档面向课程项目内部开发、测试和验收，定义 Notepia Story 9.2 的产品范围、用户可见行为、内部边界和可验证验收条件。本文档建立在 Story 9.1 的 Python Agent 服务骨架、当前 Java AI 会话实现、现有前端 SSE 契约和 Story 9.2 执行计划之上。

本 Story 的核心目标是完成 Java 到 Python Agent 的正式问答接线，同时保持现有用户体验和业务安全边界不变。本文档不替代 `docs/architecture/agent-service.md`、`docs/references/api-contracts.md` 或具体实施计划；技术实现细节以这些文档和代码事实为准。

范围确认（2026-09-28）：Story 9.2 只处理单次请求的连接/响应超时、错误分类及首 token 前降级；跨请求熔断状态、健康探测路由和熔断配置归 Story 9.3，不作为 Story 9.2 的实现或验收条件。

## 1. 愿景与问题

Notepia 已经支持用户在单篇 Markdown 笔记下创建 AI 会话、连续提问并接收流式回答。当前问答仍由 Spring Boot 内的 Spring AI 直接编排。随着后续需要引入复杂推理和受控工具，AI 推理能力需要具备独立演进和故障隔离能力。

Story 9.2 将 Python Agent 引入现有问答链路，但不改变用户使用方式。用户仍从笔记详情页打开 AI 面板、选择会话、提交问题并接收回答；Java 仍掌握用户身份、笔记内容、会话归属和消息持久化。Python Agent 只接收 Java 已授权、已截断的上下文，执行请求级推理并返回流式事件。

本 Story 的产品判断是：Agent 迁移的价值不在于新增一个用户入口，而在于为后续复杂 AI 能力提供独立、可控且可回退的内部执行能力。迁移不能以破坏既有 AI 会话、重复回答、重复落库或绕过 Java 权限边界为代价。

## 2. 目标用户

### 2.1 主要用户

学生用户在某篇课程笔记详情页中使用 AI 学习助手，围绕当前笔记提问、选中文本、追问或要求总结；若笔记证据不足，系统可以通过受控外部资料补充并标注来源。用户不需要知道当前回答由 Spring AI 还是 Python Agent 生成。

### 2.2 内部使用者

课程项目开发者和评审人员需要能够通过配置启用或关闭 Python Agent，观察服务不可用、超时、断连和降级行为，并确认核心笔记社区不因 Agent 服务故障而失效。

### 2.3 非目标用户

本 Story 不面向需要通用开放域聊天、跨笔记长期画像、直接调用 Python 服务或自行配置 Agent 工具的用户。

## 3. 用户旅程

### UJ-1. 学生通过迁移后的 Agent 完成笔记问答

人物：小林，已登录的学生用户，正在复习一篇课程 Markdown 笔记。

入口状态：小林打开笔记详情页，已经创建或选择了该笔记下的 AI 会话。

路径：

1. 小林在 AI 面板中输入问题并提交。
2. Java 校验登录状态、笔记存在性、会话归属和问题格式。
3. 系统保存用户问题，并将当前笔记、选中文本、最近成功会话消息和用户问题发送给配置启用的 Python Agent；如果外部资料兜底已授权，则同时传递受控的检索策略或外部证据。
4. Java 将 Python Agent 返回的流式片段转换为现有 `chunk` 事件并继续推送给前端。
5. Python 正常结束后，Java 保存完整助手回答，再发送现有 `done` 事件。

高潮：小林在不更换页面、不重新登录、不改变操作方式的情况下看到完整流式回答，并能在会话历史中再次查看该回答。

结束状态：会话历史包含一条成功用户消息和一条成功助手消息；下一轮追问只能使用受控的最近成功消息窗口。

异常路径：如果 Python 在首个回答片段产生前不可用，系统按配置回退到 Spring AI 或返回明确错误；如果已经产生回答片段后断连，系统不得启动第二套实现生成重复回答。

### UJ-2. 学生在 Agent 故障时得到可理解的结果

人物：小林，正在等待 AI 回答。

入口状态：Python Agent 超时、连接失败或认证失败。跨请求熔断状态由 Story 9.3 处理。

路径：

1. Java 识别失败类型和当前是否已经向前端发送过 `chunk`。
2. 首个 `chunk` 前，系统根据配置选择 Spring AI 安全降级或快速返回错误。
3. 首个 `chunk` 后，系统停止当前流并返回一个 `error` 事件，不再切换实现。
4. 失败回答按照现有会话规则记录失败状态，失败内容不进入后续模型记忆。

结束状态：小林看到明确错误或完整的降级回答，不会看到两份回答，也不会因为 Python 服务不可用而影响课程、笔记、评论等普通功能。

## 4. 术语表

- Java：当前 Spring Boot 后端，负责用户认证、业务数据、会话持久化和对外 API。
- Python Agent：独立的 FastAPI 内部服务，负责请求级 AI 推理和流式事件输出。
- Agent 请求：Java 发送给 Python Agent 的内部请求，包含 requestId、用户上下文、当前笔记、受控历史、问题、允许工具列表和提示词版本。
- Agent 事件：Python Agent 返回的内部 SSE 事件，当前允许 `chunk`、`done`、`error`。
- 对外 SSE 契约：Java 面向前端输出的 `chunk`、`done`、`error` 事件及其现有 data 格式。
- 首个 token：当前请求中第一个 `chunk.data` 经 `trim()` 后长度大于 0 的回答片段。HTTP 200、空 chunk、只含空白的 chunk 和 Python `done` 都不算首个 token；连续空 chunk 不改变状态。首个 token 输出后，当前请求不得自动切换实现。
- 安全降级：在首个 token 输出前，由 Python Agent 切换到 Spring AI；同一请求最多降级一次。降级后的 Spring AI 失败按正常失败处理，不再二次降级。
- Agent 流完成：Python 返回合法 `done` 事件，表示回答内容完整信号；Java 仍须完成助手消息落库后才能发送对外 `done`。
- 成功消息：`ai_chat_message.status = success` 的用户或助手消息。
- 失败助手消息：`ai_chat_message.status = failed` 的助手消息，不得进入后续模型记忆。
- 记忆窗口：Java 传给模型或 Agent 的当前会话最近成功消息集合，默认最多 12 条。

## 5. 功能需求

### 5.1 Java-Python Agent 请求边界

**描述：** Java 为每次问答创建独立 Agent 请求，并只传递当前用户和当前笔记范围内、已经过 Java 校验的上下文，以及按策略允许的外部证据或外部检索权限。Python Agent 不接收前端 JWT，不访问业务数据库，不负责会话归属，也不保存跨请求状态。

#### FR-1：生成并传递唯一请求标识

Java 必须为每次 Agent 请求生成唯一的 UUID `requestId`，并将其贯穿 Java 日志、Python 请求和故障排查记录。

可验证结果：

- 每次问答请求的 `requestId` 非空且符合 UUID 格式。
- 重试、降级或新一轮提问不会复用上一轮请求的 `requestId`。
- 日志可以使用 `requestId` 关联 Java 与 Python 的同一次请求。

#### FR-2：保持内部请求字段兼容

Java 必须发送与 Story 9.1 Python Pydantic 模型兼容的请求字段：`requestId`、`user`、`note`、`conversationHistory`、`currentQuestion`、`allowedTools` 和 `promptVersion`。

可验证结果：

- `user.userId`、`user.role`、`note.noteId`、`note.title`、`note.courseName` 和 `note.content` 字段可以被 Python 正确解析。
- `conversationHistory` 中的角色只能是 `user` 或 `assistant`，且消息内容非空。
- `currentQuestion` 遵守现有非空和最长 1000 字符约束。
- 请求使用独立 `AGENT_SERVICE_TOKEN` 认证，不转发前端 JWT。

RAG 扩展说明：选中文本、外部检索策略和外部来源证据属于后续协议扩展，必须先更新 API 合同与 Python Pydantic 模型，不能假定 Story 9.1 的现有字段已经支持这些内容。

#### FR-3：由 Java 控制笔记内容和会话记忆

Java 必须在发送 Agent 请求前完成当前笔记读取、Markdown 结构感知截断、知识范围过滤和记忆窗口限制。Python Agent 不得自行访问业务数据或补充未经 Java 授权的项目内容；外部资料只能通过明确允许的工具和策略获取，并必须返回可审计来源。

- 超长 Markdown 在 Java 侧复用 `AiNoteServiceImpl.truncateMarkdownForPrompt()`，本 Story 不修改截断算法；截断结果必须按既有规则尽量保持段落边界、闭合代码块，并统一包含 `AI_NOTE_TRUNCATED_SUFFIX`。
- `conversationHistory` 只包含当前会话最近成功消息，默认最多 12 条。
- 失败助手消息不会进入下一次 Agent 请求的记忆窗口。
- AI 读取笔记不会触发普通笔记详情的浏览量递增。
- 验收应使用包含超长正文和未闭合代码块的反例确认 Java 传出的内容仍满足上述截断结果约束；笔记截断算法本身的优化不属于本 Story。

#### FR-4：保留 Java 业务边界

Java 必须继续负责登录校验、笔记存在性校验、会话归属校验、用户消息落库、助手消息落库和错误状态记录。Python Agent 不新增业务数据库驱动、业务数据库连接信息或到业务数据库的网络路由。

可验证结果：

- 未登录用户不能通过 AI 接口发起问答。
- 用户不能访问其他用户的 AI 会话。
- Python Agent 依赖列表不包含 `pymysql`、`mysql-connector-python` 等业务数据库驱动，部署配置不包含 MySQL 连接信息。
- Python Agent 无法绕过 Java 读取其他笔记或写入会话数据；Story 9.2 不新增 Python 到业务数据库的网络路由规则。
- 数据库中不新增 Python 侧会话状态或业务数据访问路径。

### 5.2 AI 实现选择与安全降级

**描述：** 系统通过配置选择 Python Agent 或现有 Spring AI。Python Agent 是可选的内部实现，不改变对外 API。降级必须以避免重复回答和重复落库为前提。

#### FR-5：支持实现选择开关

系统必须提供配置开关选择默认 AI 实现。关闭 Agent 时，现有 Spring AI 路径必须继续工作；启用 Agent 时，系统优先调用 Python Agent。

可验证结果：

- `agent.service.enabled = false` 时，问答不调用 Python Agent。
- `agent.service.enabled = true` 且 Agent 可用时，问答优先调用 Python Agent。
- 配置缺少 Python token 或 URL 时，不得导致 Agent 关闭模式下的 Spring AI 路径无法启动。
- 配置变更不修改前端请求格式。

当 Python Agent 在首个 token 输出前连接失败、超时或发生可降级错误时，系统可以按 `fallback-enabled` 配置切换到 Spring AI。用户消息必须在首次模型实现调用前保存一次；降级时复用这条用户消息，不得重复保存。降级后的 Spring AI 失败按正常失败处理，不再二次降级。当任何非空 `chunk.data` 经 `trim()` 后长度大于 0 并已发送给前端后，系统不得在同一请求中切换实现。

可验证结果：

- 首个 token 前的空 chunk、空白 chunk、HTTP 200 或 Python `done` 不会锁定实现；第一个 `trim()` 后长度大于 0 的 chunk 到达并发送后，状态不可逆地进入“已输出”。
- 用户消息在请求开始时只保存一次；首个 token 前降级复用该消息，降级最多发生一次。
- 降级后的回答只产生一份对外回答和一条成功助手消息；Spring AI 再失败时按普通失败路径结束，不再尝试其他实现。
- 首个 token 后 Python 断连只返回 `error`，不启动 Spring AI；失败助手消息的 content 为已累计的部分回答或项目统一错误内容，status 为 `failed`。
- 用户取消请求时不触发降级。

#### FR-7：支持单次请求超时与安全降级

Story 9.2 必须为每次 Python Agent 请求设置有限的连接和响应等待时间。首 token 前发生连接失败、服务端错误、模型 provider error 或超时，可按 `fallback-enabled` 切换到 Spring AI；认证错误、请求协议错误和畸形 SSE 快速失败。该 Story 不维护跨请求失败计数、open/half-open 状态或健康探测路由；这些能力归 Story 9.3。

可验证结果：

- 连接拒绝、服务端 5xx 和响应超时必须在有限时间内结束；首 token 前按配置降级或返回脱敏 error。
- Python provider 以合法 SSE `error` 事件报告的模型错误，首 token 前可按配置降级；畸形 SSE、401/403 和 422 快速失败。
- 首 token 后不得切换实现；取消不得触发降级；Spring AI 降级最多一次。
- 每次请求独立判定，不因之前请求失败而改变后续请求是否调用 Python。
### 5.3 SSE 事件兼容

**描述：** Python Agent 的内部事件由 Java 解析和映射，前端继续消费现有对外 SSE 契约。Python 的完成事件不能直接作为最终成功信号透传，因为最终助手消息必须由 Java 落库后生成。

#### FR-8：映射流式回答片段

Java 必须将 Python `chunk` 事件映射为对外 `chunk` 事件，保持回答文本顺序和内容，不重复编码或拼接额外提示。

可验证结果：

- 多个 Python `chunk` 按原顺序到达前端。
- 对外 `chunk.data` 仍为 JSON 字符串片段。
- 空 chunk 和只含空白的 chunk 不改变首个 token 状态；状态只在第一个 `trim()` 后长度大于 0 的 chunk 到达并发送时转换。

#### FR-9：在 Java 落库后发送 done

Python `done` 只表示 Python 流正常结束，是累计回答完整的信号。Java 必须在累计完整回答、成功保存助手消息和更新会话后，向前端发送现有格式的 `done` 事件。若助手落库或会话更新失败，则不发送 done，改为发送 error。前端在 Java 已落库后断开连接不触发补偿写入；客户端可通过消息历史查询确认已落库结果。

可验证结果：

- 对外 `done.data` 仍为 `{ "messageId": number }`。
- `messageId` 必须是 Java 实际保存的助手消息 ID。
- 正常成功请求只发送一次 done。
- Python 返回空答案时不得生成成功助手消息，应按 FR-10 错误路径处理。
- Python `done` 之后 Java 落库失败时只发送 error，不发送 done；Java 落库成功但前端连接已断开时不重复落库。

#### FR-10：映射错误事件


Python `error`、HTTP 401、HTTP 422、连接失败、响应超时、未知事件或非法 SSE 数据必须被 Java 转化为可理解的对外 `error` 事件。

可验证结果：

- 对外 `error.data` 仍为 JSON 字符串错误提示。
- 错误响应不暴露服务 token、前端 JWT、Python 堆栈或敏感内部配置。
- 失败请求最多发送一个最终 error 事件。
- 失败助手消息保存为 `status = failed`，且不进入后续记忆窗口。

#### FR-11：传播客户端取消

当前端断开 SSE 或取消请求时，Java 必须通过 WebClient 的响应式取消传播关闭底层 Python HTTP 流。Python 依赖 HTTP 连接关闭感知取消，不新增协议级 cancel 事件。Java 侧丢弃已累计但未完成的回答，不落库，不触发 fallback。

可验证结果：

- Java 取消响应式订阅时关闭或取消 Python 请求，目标是在 1 秒内生效。
- Python 依赖连接关闭作为取消信号，无需新增 cancel 协议。
- 取消不会触发 Spring AI fallback，不发送伪造的 done，也不产生重复助手消息。

### 5.4 配置与运行可控性

**描述：** Agent 运行参数必须通过配置管理，既支持课程项目本地演示，也能在 Python 服务不可用时快速切回现有实现。

#### FR-12：提供最小配置集合

系统必须提供以下 `agent.service` 配置项：`enabled`、`url`、`token`、`connect-timeout`、`response-timeout`、`fallback-enabled`、`memory-message-limit` 和 `prompt-version`。跨请求熔断阈值、恢复等待时间、半开探测和健康检查路由配置由 Story 9.3 定义。

可验证结果：

- token 支持通过 `AGENT_SERVICE_TOKEN` 环境变量注入。
- 配置文件不包含真实服务凭证。
- 配置说明明确 `response-timeout` 应大于 Python 内部模型超时并预留网络传输余量，建议至少增加 10 秒。
- `memory-message-limit` 不超过 Python 当前协议上限 12。
- prompt 版本被写入 Agent 请求，便于后续审计和兼容判断。

#### FR-13：保持对外接口不变

Story 9.2 不得修改前端现有 AI API、路由、请求体或 `chunk`、`done`、`error` 事件语义。

可验证结果：

- `POST /api/user/note/{id}/ai/sessions/{sessionId}/chat` 路径不变。
- 请求体仍使用 `AiChatRequest` 的 `question` 字段。
- 响应仍为 `text/event-stream`，不使用 `Result` 包装。
- 现有 AI 会话列表、消息历史、删除会话和思维导图接口不受影响。

## 6. 非功能需求与约束

### 6.1 安全

1. Python Agent 只接受 Java 的独立服务凭证，不接收前端 JWT。
2. Python 不直接访问 MySQL、Redis 或其他业务数据源。
3. Java 在转发前完成用户、笔记和会话权限校验。
4. 日志可以记录 requestId、noteId、sessionId、实现类型、结束原因和降级原因，但不得记录完整笔记正文、JWT 或服务 token。
5. 错误提示对用户可见但必须脱敏，不暴露 Python 堆栈和内部凭证。

### 6.2 可靠性

1. Python 不可用时，非 AI 的课程、笔记、评论、发布和后台能力必须继续可用。
2. Agent 流超时、连接失败和断连必须在有限时间内结束，不得无限等待。
3. 单次请求最多选择一个最终回答实现，禁止重复回答和重复助手消息落库。
4. Story 9.2 不维护跨请求熔断状态；Story 9.3 增加熔断后，须单独定义阈值、恢复等待和半开探测的观测要求。
5. Java 已完成助手消息落库但前端 SSE 连接断开时不执行补偿写入；前端可通过消息历史查询确认结果。

### 6.3 性能

1. Java 应使用支持流式响应和取消传播的 HTTP 客户端，不将完整 Agent 响应无界缓存后才发送给前端。
2. Java 必须在流式过程中逐片转发有效 chunk。
3. 笔记内容和会话历史必须在 Java 侧限制大小，避免上下文无界增长。
4. 客户端取消传播目标是在 1 秒内生效；该目标用于本地联调和测试，不要求增加新的协议级取消事件。

### 6.4 兼容性

1. 内部协议字段使用明确的 JSON 名称和协议版本。
2. 外部 AI API 保持向后兼容，不要求前端升级。
3. Spring AI 保留为可选或降级实现，直到 Python Agent 链路经过完整验收。

## 7. MVP 范围

### 7.1 包含范围

1. Java Agent 请求 DTO 与请求工厂的协议收紧。
2. Java 侧 Agent 服务 URL、token、开关、超时、记忆窗口和 prompt 版本配置。
3. Java 调用 Python Agent 的流式 HTTP Client。
4. Python `chunk`、`done`、`error` 到 Java 对外 SSE 的兼容映射。
5. Agent 成功、失败、超时、断连、取消、401 和 422 处理；不包含跨请求熔断。
6. 首个 token 前安全降级到 Spring AI。
7. 首个 token 后禁止切换实现。
8. Java 侧消息持久化和现有 AI 会话行为保持不变。
9. Java、Python 协议和端到端故障场景的自动化或联调验证。
10. Agent 架构、API 契约和测试事实文档更新。

### 7.2 不包含范围

1. Python 真实工具编排、LangGraph 或学习工具执行，延期至 Story 9.3。
2. Python 直接访问业务数据库或解析前端 JWT。
3. 前端直连 Python Agent。
4. 前端 AI 面板、路由和公开接口改版。
5. AI 会话表或消息表结构迁移。
6. 跨笔记长期记忆和用户画像。
7. 流式模型输出的完整实时敏感词审核；该能力需要单独的设计和 Story。
8. 新增独立总结接口；当前总结继续通过现有 AI 会话完成。
9. 将 Python Agent 故障无条件自动切换为 Spring AI；降级必须遵守首个 token 边界和配置策略。
10. 笔记截断算法优化；本 Story 只复用并验证既有 `AiNoteServiceImpl.truncateMarkdownForPrompt()` 行为。

## 8. 成功指标

### 主要指标

- SM-1：Agent 迁移兼容性。启用 Python Agent 后，前端现有 AI API、会话 UI、会话历史和 `chunk`、`done`、`error` 事件无需破坏性修改即可完成一次问答。验证 FR-5、FR-8、FR-9、FR-13。
- SM-2：数据持久化一致性。一次成功问答只产生一条用户消息和一条成功助手消息；一次失败问答最多产生一条失败助手消息，失败消息不进入下一轮记忆。验证 FR-4、FR-9、FR-10。
- SM-3：故障边界可控。Python 首个 token 前不可用时，系统能够按配置安全降级或快速失败；首个 token 后不可切换实现。验证 FR-6、FR-7、FR-10、FR-11。
- SM-4：服务边界可验证。Python 请求不包含前端 JWT，Python 不访问业务数据库，Java 仍执行用户和会话归属校验。验证 FR-2、FR-3、FR-4。

### 次要指标

- SM-5：上下文受控。Agent 请求中的笔记正文已由 Java 截断，历史消息不超过配置和协议上限。验证 FR-3、FR-12。
- SM-6：故障排查可追踪。一次请求可以通过 requestId 关联 Java 和 Python 日志。验证 FR-1、FR-12。

### 反向指标

- SM-C1：重复回答次数必须为 0。不得以提高降级成功率为代价，在首个 token 后启动第二个实现。
- SM-C2：Python 业务数据越权访问次数必须为 0。不得以减少 Java 接线工作为代价让 Python 直连业务库。
- SM-C3：前端 AI 契约破坏次数必须为 0。不得以重写前端为代价掩盖 Java SSE 映射不兼容。

## 9. 验收清单

本清单不验收熔断或健康探测路由；对应验收归 Story 9.3。

1. 关闭 Agent 配置后，现有 Spring AI 问答仍可运行。
2. 启用 Agent 配置后，Java 能携带正确服务凭证调用 Python。
3. Python 返回多个 chunk 和 done 时，前端仍收到兼容的 chunk 和 Java 落库后的 done。
4. Python 返回 401、422 或畸形 SSE 时，前端收到脱敏 error；5xx、连接失败、provider error 或超时在首 token 前按 fallback 配置降级或返回脱敏 error。
5. 连续空 chunk、空白 chunk、HTTP 200 和 Python done 均不算首个 token；首个非空 chunk 到达后，首个 token 状态不可逆。
6. 首个 token 前失败时，启用降级可以使用 Spring AI；用户消息只保存一次，降级最多一次，Spring AI 再失败不再二次降级。
7. 首个 token 后失败时，不启动 Spring AI，只返回 error，并保存一条 `status=failed` 的助手消息。
8. 客户端取消时，Java 在 1 秒内取消 Python 流，不触发降级或伪造 done；已累计但未完成的回答不落库。
9. Java 继续执行登录、笔记、会话归属和内容边界校验。
10. 超长笔记和历史消息受到 Java 侧限制，失败消息不进入下一轮记忆；超长和未闭合代码块反例满足既有截断规则。
11. Python 服务依赖和运行配置不包含业务数据库驱动、连接信息或新增数据库网络路由。
12. Java 和 Python 日志输出 requestId，课程项目本地可通过按 requestId 搜索两侧 stdout 关联一次请求。
13. 现有前端无需改动即可完成登录、打开笔记详情、使用 AI 面板和查看历史消息。
14. 自动化测试和一次真实浏览器或 ApiFox 联调均形成可复核证据。

## 10. 风险与缓解

- SSE 分片边界不稳定：使用协议级流解析和跨网络分片测试，不能假设一次网络读取对应一个完整事件。
- fallback 造成重复落库：由单一编排层负责助手落库，并使用不可逆的首 token 状态和终止状态。
- Python 已输出后仍发生切换：将首 token 状态作为硬边界，任何已输出后的失败只能结束为 error。
- Python 凭证或前端 JWT混用：使用独立 `AGENT_SERVICE_TOKEN`，并测试请求头内容。
- 上下文过大导致 Agent 超时或模型失败：Java 侧统一执行 Markdown 截断和消息窗口限制。
- 跨请求熔断的阈值与恢复策略由 Story 9.3 设计；Story 9.2 保留单次请求超时及首 token 前 fallback。
- 现有 MVC 项目引入流式 HTTP 依赖产生上下文问题：Agent Client 与业务 Controller 解耦，通过局部测试验证响应式流和取消行为。

## 11. 开放问题

1. Python Agent 的真实模型供应商和生产模型参数不在本 Story 冻结，继续由后续 Agent 能力 Story 决定。
2. 流式输出的实时内容合规策略未在本 Story 解决，应单独设计，不将当前输入合规误报为全量流式审核。
3. Story 9.3 需明确健康检查是仅用于观测还是参与熔断路由，并保持首 token 和单次回答约束。
4. `allowedTools` 在 Story 9.2 中只维持协议兼容，不代表本 Story 已向用户开放工具能力。

## 12. 假设索引

- `[ASSUMPTION: 课程项目内部开发与验收是本 PRD 的主要使用场景。]`：由用户选择的工作范围确定。
- `[ASSUMPTION: Story 9.1 的 Python SSE 事件名称和请求字段继续作为 Story 9.2 的内部协议基线。]`：依据当前代码和架构文档。
- `[ASSUMPTION: Spring AI 在 Story 9.2 期间继续保留，作为关闭 Agent 或首个 token 前降级路径。]`：依据现有实现和执行计划。
- `[ASSUMPTION: 当前前端 `chunk`、`done`、`error` 事件格式属于不可破坏的既有契约。]`：依据 API 契约和 Story 9.2 验收边界。

## 13. 关联文档

- `docs/architecture/agent-service.md`
- `docs/references/api-contracts.md`
- `docs/architecture/testing.md`
- `docs/exec-plans/active/campus-notes-mvp-epics-stories.md`
- `docs/exec-plans/active/README.md`
- `agent-service/app/model.py`
- `agent-service/app/routers/agent.py`
- `backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java`

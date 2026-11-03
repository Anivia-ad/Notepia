# Story 9.2 Java-Python AI 对话迁移技术设计

## 1. 文档信息

- 对应 PRD：`docs/product-specs/story-9.2-agent-migration-prd.md`
- 对应 Story：Story 9.2 Java-Python AI 对话迁移与 SSE 兼容
- 文档状态：执行基线
- 适用场景：课程项目内部开发、分阶段验收和后续 Story 9.3 的技术前置
- 主要原则：先冻结协议，再接通 Client，再接入业务状态机，最后完成故障和端到端验收

## 2. 目标与边界

### 2.1 目标

将当前由 Spring AI 直接完成的笔记问答，扩展为 Java 可选择调用 Python Agent 的双实现链路，同时保持以下行为不变：

1. 前端只访问 Spring Boot，不直接访问 Python。
2. Java 继续负责 JWT、用户和笔记归属、笔记读取、内容合规、会话历史和消息持久化。
3. Python Agent 只处理请求级上下文和流式推理，不访问业务数据库、不解析前端 JWT、不保存跨请求状态。
4. Java 对外继续输出 `chunk`、`done`、`error` 三类 SSE 事件。
5. Python 首个有效回答片段输出前可以按配置降级到 Spring AI；首个有效片段输出后禁止切换实现。
6. 一次请求只产生一份最终回答，避免重复回答和重复助手消息落库。

### 2.2 不在本 Story 内

1. Python 真实工具编排、LangGraph、总结工具、测验工具和思维导图工具执行。
2. Python 直连 MySQL、Redis 或其他业务数据源。
3. 前端 API、AI 面板和路由改造。
4. AI 会话表和消息表结构变更。
5. 流式模型输出的完整实时内容合规审核方案。
6. 笔记截断算法重写；本 Story 只复用和验证既有截断实现。
7. 跨请求熔断状态、半开探测和健康检查路由；熔断归 Story 9.3。

## 3. 当前基线

### 3.1 Java 当前实现

`backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java` 当前负责：

1. 校验当前用户、笔记和 AI 会话归属。
2. 查询最近成功会话消息，当前窗口硬编码为 12 条。
3. 保存用户消息并更新会话。
4. 通过 Spring AI `ChatClient` 流式生成回答。
5. 保存成功或失败的助手消息。
6. 向前端输出 `chunk`、`done`、`error`。

`UserNoteAiController` 的公开接口是：

```text
POST /api/user/note/{noteId}/ai/sessions/{sessionId}/chat
Content-Type: text/event-stream
```

### 3.2 Python 当前实现

`agent-service` 已提供：

1. `GET /internal/health`。
2. `POST /internal/v1/agent/runs/stream`。
3. `Authorization: Bearer AGENT_SERVICE_TOKEN` 服务认证。
4. Pydantic 请求字段校验和 UUID 校验。
5. `chunk`、`done` 模拟 SSE 事件。

当前缺口是 Java Agent Client、Java 内部事件模型、SSE 解析映射、配置开关、超时、取消和安全降级。跨请求熔断不属于 Story 9.2。

## 4. 总体架构

```text
浏览器 / Vue AI 面板
        │ 现有用户 JWT + AiChatRequest
        ▼
Spring Boot UserNoteAiController
        ▼
AiNoteServiceImpl
  ├─ 用户 / 笔记 / 会话校验
  ├─ Java 侧 Markdown 截断与记忆窗口
  ├─ 用户消息落库
  ├─ 实现选择与首 token 状态机
  └─ 助手消息落库与对外 SSE
       ├─ Spring AI ChatClient
       └─ AgentClient ── Bearer AGENT_SERVICE_TOKEN ──► FastAPI Agent
                                                           │
                                                           ├─ Pydantic 校验
                                                           ├─ 请求级推理
                                                           └─ 内部 SSE
```

### 4.1 职责分配

Java 必须负责：

1. 前端 JWT 验证和用户上下文。
2. 当前笔记读取、空内容校验和笔记归属边界。
3. 当前 AI 会话归属校验。
4. 用户问题校验和输入内容合规检查。
5. Markdown 结构感知截断。
6. 最近成功消息窗口控制。
7. `ai_chat_message` 和 `ai_chat_session` 持久化。
8. Python 内部事件解析、验证和对外事件映射。
9. 单次请求超时、取消和首 token 前降级。

Python Agent 必须负责：

1. 校验 Agent 请求结构。
2. 接收 Java 已准备的上下文。
3. 执行请求级推理并返回 SSE。
4. 输出协议允许的 `chunk`、`done`、`error`。
5. 使用 requestId 记录服务端日志。

Python Agent 不得负责：

1. 解析或验证前端 JWT。
2. 访问 MySQL、Redis 或业务 API。
3. 判断用户是否拥有笔记或会话。
4. 保存会话历史或回答结果。
5. 在本 Story 中执行工具调用。

## 5. 技术选型

### 5.1 Java HTTP Client：Spring WebFlux WebClient

选择项目已有的 `spring-boot-starter-webflux` 和 `WebClient`，原因如下：

1. 已在 `backend/pom.xml` 中存在，不需要引入第二套 HTTP 客户端。
2. 原生支持响应式流和 `text/event-stream`。
3. `Flux` 取消可以传播到底层 HTTP 订阅，满足浏览器断连后的取消要求。
4. 可配置连接超时、响应超时和请求头。
5. 能与 Controller 当前的 `Flux<ServerSentEvent<String>>` 对接。

不选择阻塞式 `RestClient` 或 `HttpURLConnection`，因为它们不能自然表达流式消费和取消传播。

### 5.2 Python 服务：FastAPI + Pydantic v2

沿用 Story 9.1 已落地技术栈：

1. FastAPI 提供内部 HTTP 接口和异步 StreamingResponse。
2. Pydantic v2 校验请求字段、别名、长度、UUID 和历史消息上限。
3. `uv` 管理依赖和运行环境。
4. pytest + pytest-asyncio 验证协议和 SSE 行为。
5. Ruff 负责 Python 静态检查。

本 Story 不引入 LangGraph 或新的 Agent 编排框架。

### 5.3 单次请求超时与错误分类

Story 9.2 对每次 Python Agent 请求设置连接和响应超时，不维护跨请求失败计数或熔断状态。首 token 前的连接失败、5xx、provider error 和超时按 `fallback-enabled` 降级或快速失败；401/403、422 和畸形 SSE 快速失败。首 token 后不切换实现，客户端取消不触发降级。跨请求熔断、half-open 和健康探测路由归 Story 9.3。

Story 9.2 仅保留以下配置：

```yaml
agent:
  service:
    enabled: false
    url: ${AGENT_SERVICE_URL:http://localhost:8001}
    token: ${AGENT_SERVICE_TOKEN:}
    connect-timeout: 3s
    response-timeout: 60s
    fallback-enabled: true
    memory-message-limit: 12
    prompt-version: v2-grounding
```

`enabled=false` 必须是安全默认值。Story 9.3 再定义熔断阈值、恢复等待时间、半开探测并发数和健康检查路由配置。

当前 Story 的失败分类：

1. 连接拒绝、连接重置、5xx 和超时：首 token 前可按配置降级。
2. 401/403、422、未知事件、非法 JSON 和畸形 SSE：作为认证/协议配置错误快速失败。
3. Python provider `error`：保留为 provider 错误类别；首 token 前可按配置降级，首 token 后不切换。
4. 客户端取消：取消 Python 流，不触发降级。

### 5.4 测试技术

Java：

1. JUnit 5。
2. Mockito。
3. `MockMvcBuilders.standaloneSetup(...)` 验证 Controller 行为。
4. Reactor `StepVerifier` 验证 Flux 事件和取消。
5. WebClient 使用本地 mock HTTP server 或可控 `ExchangeFunction`，避免依赖真实 Python、MySQL 和 Redis。

Python：

1. pytest。
2. pytest-asyncio。
3. FastAPI `TestClient` 或异步 HTTP 测试客户端。
4. SSE 文本断片和事件顺序测试。

端到端：

1. 本地启动 FastAPI Agent。
2. 启动 Spring Boot。
3. 使用浏览器 AI 面板或 ApiFox 调用现有 AI 接口。
4. 检查 SSE 事件、数据库消息和故障行为。

## 6. 协议设计

### 6.1 Agent 请求
Java 通过 `AgentRunRequest` 发送：

```json
{
  "requestId": "uuid-v4",
  "user": {"userId": 123, "role": 0},
  "note": {"noteId": 456, "title": "数据结构笔记", "courseName": "计算机科学基础", "content": "Java 侧已截断的 Markdown"},
  "conversationHistory": [{"role": "user", "content": "什么是栈？"}],
  "currentQuestion": "栈和队列的区别？",
  "allowedTools": [],
  "promptVersion": "v2-grounding"
}
```

约束：

1. 每次请求生成新的 UUID requestId。
2. `conversationHistory` 只传最近成功消息，Java 上限不得超过 12 条。
3. `note.content` 在 Java 侧截断并添加 `AI_NOTE_TRUNCATED_SUFFIX`。
4. Python 还会限制单条笔记、单条历史消息和组合提示的字符数，避免上下文无限增长。
5. `allowedTools` 在本 Story 只作为兼容字段传递，不开放工具执行。
6. 只发送 Java 生成的服务凭证，不发送前端 JWT。
7. 用户角色应从现有用户上下文取得，不得固定写死为学生角色。

### 6.2 Agent SSE

Python 输出：

```text
event: chunk
data: "回答片段"

event: done
data: {"requestId":"..."}
```

或：

```text
event: error
data: "AI 服务暂时不可用"
```

Java 处理规则：

1. 只接受 `chunk`、`done`、`error`。
2. 支持事件跨网络分片和多行 data 合并。
3. `chunk.data` 解析为文本后，按原顺序转成对外 `chunk`。
4. `done` 只代表 Python 流完整结束，不直接透传。
5. Java 保存成功助手消息后，再生成对外 `done` 和实际 `messageId`。
6. `error` 和传输异常统一转成脱敏的对外 `error`。
7. 未知事件、缺失 data、非法 JSON 或非法事件顺序均视为协议错误。

### 6.3 首 token 状态机

状态定义：

```text
NOT_STARTED
  └─ Python 连接成功 / 空 chunk / 空白 chunk / HTTP 200 ─► WAITING_FIRST_TOKEN
WAITING_FIRST_TOKEN
  ├─ trim(chunk.data) 长度 > 0 ─► STREAMING_LOCKED
  ├─ 连接失败 / 5xx / 超时 / provider error ─► FALLBACK_OR_FAILED
  ├─ 401/403 / 422 / 协议错误 / 畸形 SSE ─► FAILED
  └─ done 且累计答案为空 ─► FAILED
STREAMING_LOCKED
  ├─ 非空 chunk ─► STREAMING_LOCKED
  ├─ 合法 done ─► PERSISTING
  └─ 断连 / 超时 / provider error / 协议错误 ─► FAILED_NO_FALLBACK
PERSISTING
  ├─ 助手保存和会话更新成功 ─► DONE
  └─ 持久化失败 ─► ERROR
FALLBACK_OR_FAILED
  ├─ fallback-enabled=true ─► SPRING_AI_STREAMING
  └─ fallback-enabled=false ─► FAILED
SPRING_AI_STREAMING
  ├─ 首个非空片段 ─► STREAMING_LOCKED
  ├─ 正常结束 ─► PERSISTING
  └─ 失败 ─► FAILED_NO_SECOND_FALLBACK
```

关键规则：

1. 只有第一个 `trim()` 后长度大于 0 的 chunk 才会锁定实现。
2. 空 chunk、空白 chunk、HTTP 200 和 done 不会锁定实现。
3. 首个 token 前最多降级一次。
4. 降级后的 Spring AI 失败不再尝试其他实现。
5. 首个 token 后任何失败都不能启动 Spring AI。
6. 用户取消不触发降级、不落库未完成回答。

## 7. 消息持久化策略

1. Java 完成用户、笔记、会话和问题校验后，只保存一次用户消息。
2. Agent 和 Spring AI 均复用同一条用户消息，不在 fallback 时重新保存。
3. 成功完成后在同一事务中保存一条 `status=success` 的助手消息并更新会话计数和时间；两项都成功后才发送对外 `done`。
4. Python 首个 token 后失败时保存一条 `status=failed` 的助手消息，内容使用已累计的部分回答或统一错误内容，具体采用项目现有错误策略。
5. Agent 首个 token 前失败且不降级时保存一条失败助手消息。
6. 空答案不生成成功助手消息。
7. 失败助手消息不进入下一轮成功记忆窗口。
8. Java 落库成功但前端连接断开时不补偿、不重复落库；客户端通过历史接口确认状态。
9. 本 Story 不新增 requestId 数据库字段；requestId 只用于一次请求的日志和内存状态关联。若未来需要持久化幂等键，另立数据模型变更。

## 8. 任务拆解与逐步验收

任务之间按依赖顺序执行。每个任务完成后必须通过该任务的局部验收，才能进入下一任务。

### T1：冻结 Java-Python 请求协议

责任范围：

1. 核对 `AgentRunRequest` 的 JSON 字段和 Python Pydantic alias。
2. 核对 `AgentRequestFactory` 的 user、note、history、question、allowedTools 和 promptVersion。
3. 确认真实用户 role 的来源。
4. 明确 requestId 生成规则。
5. 明确本 Story 中 `allowedTools` 不开放执行。

主要文件：

```text
backend/src/main/java/org/backend/dto/AgentRunRequest.java
backend/src/main/java/org/backend/service/AgentRequestFactory.java
agent-service/app/model.py
agent-service/tests/test_agent_service.py
```

局部验收：

1. Java 序列化请求被 Python Pydantic 接受。
2. 无效 UUID、空正文、空问题和超出历史上限被拒绝。
3. 请求不包含前端 JWT。
4. role 不再无依据固定为 `0`。

前置 / 后置：无前置；完成后才能进行 T2。

### T2：建立 Java Agent 配置与上下文准备

责任范围：

1. 建立 `agent.service` 配置绑定。
2. 增加安全默认值和环境变量映射。
3. 将记忆窗口从硬编码改为配置，并限制为不超过 12。
4. 在 Agent 请求构造前复用 Markdown 截断逻辑。
5. 增加 promptVersion 配置。

主要文件：

```text
backend/src/main/resources/application.yml
backend/src/main/resources/application-dev.yml
backend/src/main/resources/application-dev.yml.example
backend/src/main/java/org/backend/config/*
backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java
```

局部验收：

1. `agent.service.enabled=false` 时 Spring AI 所需路径不受影响。
2. 没有真实 token 时不会启动失败或泄露凭证。
3. memory-message-limit 配置生效且最大为 12。
4. 超长 Markdown 传给 Agent 前已截断并包含统一截断标记。
5. 配置文件和示例文件不包含真实密钥。

前置：T1。后置：T3。

### T3：实现 Agent Client 与 SSE 解析器

责任范围：

1. 使用 WebClient POST 到 `/internal/v1/agent/runs/stream`。
2. 设置 Bearer 服务凭证和 UTF-8 / SSE 请求头。
3. 实现跨网络分片的 SSE event/data 解析。
4. 定义内部 Agent 事件模型和异常分类。
5. 实现连接超时、响应超时和取消传播。
6. 对未知事件、畸形 data 和非法响应提供明确异常。

主要文件：

```text
backend/pom.xml
backend/src/main/java/org/backend/service/AgentClient.java
backend/src/main/java/org/backend/service/impl/AgentClientImpl.java
backend/src/main/java/org/backend/config/*
backend/src/main/java/org/backend/vo/* 或 dto/*
```

局部验收：

1. 模拟 Python 返回多个 chunk 和 done，Client 能按顺序输出内部事件。
2. SSE 事件被拆在任意网络边界时仍能正确解析。
3. 401、422、5xx、连接失败和超时被分类。
4. 未知事件、缺 data 和非法 done 被拒绝。
5. WebClient 订阅取消能触发底层请求取消。
6. Client 不负责数据库落库、不负责用户权限、不直接生成对外 messageId。

前置：T2。后置：T4。

### T4：接入统一问答编排

责任范围：

1. 保留现有 Java 校验和用户消息落库流程。
2. 增加 Agent / Spring AI 实现选择。
3. 使用首 token 状态机控制 fallback。
4. 统一 Agent 和 Spring AI 的 chunk 累计、助手落库和会话更新。
5. 根据 Agent done 生成 Java 对外 done。
6. 统一 error、空答案和落库失败路径。

主要文件：

```text
backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java
backend/src/main/java/org/backend/service/AiNoteService.java
backend/src/main/java/org/backend/controller/UserNoteAiController.java
```

局部验收：

1. Agent 成功时前端收到兼容的 chunk 和 done。
2. done 的 messageId 是 Java 实际保存的助手消息 ID。
3. Agent 首个 token 前失败时，按配置只降级一次。
4. Agent 首个 token 后失败时不启动 Spring AI。
5. 成功路径只保存一条助手成功消息。
6. 失败路径只保存一条助手失败消息。
7. `enabled=false` 时不调用 Agent。
8. Controller 路径、请求体和 SSE Content-Type 不变。

前置：T3。后置：T5。

### T5：错误分类与运行观测

责任范围：

1. 区分基础设施失败、认证/协议错误、Python provider error 和客户端取消。
2. 连接失败、5xx、超时及可降级 provider error 在首 token 前按配置安全降级。
3. 认证错误、请求协议错误和畸形 SSE 快速失败，不以 fallback 掩盖配置问题。
4. 首 token 后失败不切换实现；客户端取消不降级。
5. 记录 requestId、实现类型、首 token 状态、结束原因和降级原因。
6. 跨请求熔断和健康检查路由归 Story 9.3，不加入本 Story 的依赖和状态机。

主要文件：

```text
backend/pom.xml
backend/src/main/resources/application.yml
backend/src/main/java/org/backend/config/*
backend/src/main/java/org/backend/service/*
backend/README.md
```

局部验收：

1. 首 token 前的连接失败、5xx、超时和 provider error 按 `fallback-enabled` 降级或快速失败。
2. 401/403、422 和畸形 SSE 快速失败。
3. 首 token 后失败不启动 Spring AI。
4. 客户端取消不触发 fallback。
5. Java 和 Python 日志都包含 requestId，且不输出 JWT、token 和完整笔记正文。

前置：T4。后置：T6。

### T6：补齐自动化测试与协议回归

责任范围：

1. Java 请求工厂和配置测试。
2. Java Agent Client 和 SSE 解析测试。
3. Java AiNoteService 状态机测试。
4. Python 协议和 SSE 回归测试。
5. Controller 对外契约回归测试。

建议文件：

```text
backend/src/test/java/org/backend/service/AgentRequestFactoryTest.java
backend/src/test/java/org/backend/service/AgentClientTest.java
backend/src/test/java/org/backend/service/impl/AiNoteServiceImplAgentTest.java
backend/src/test/java/org/backend/controller/UserNoteAiControllerTest.java
agent-service/tests/test_agent_service.py
```

最小测试矩阵：

| 场景 | 预期 |
| --- | --- |
| Agent 开关关闭 | 只调用 Spring AI |
| Agent 成功多个 chunk | 顺序转发，落库一次，发送一次 done |
| Agent 401 | 脱敏 error，不无界重试 |
| Agent 422 | 脱敏 error，不无界重试 |
| 首 token 前连接失败 | 按配置降级或 error |
| 首 token 前超时 | 按配置降级或 error |
| 首 token 后断连 | 不降级，保存 failed，发送 error |
| 连续空 chunk | 不锁定首 token状态 |
| Python done 空答案 | 不保存成功助手消息 |
| Agent 流格式错误 | error，不重复落库 |
| Spring AI fallback 再失败 | 不二次降级，保存失败状态 |
| 客户端取消 | 取消底层请求，不降级 |
| 超长笔记 | Java 截断并带标记 |
| 历史窗口 | 只传最近成功消息，最多 12 条 |
| 未登录 / 越权会话 | Java 优先拒绝，不请求 Python |

局部验收：

1. 所有状态转换都有至少一个可观察测试。
2. 测试不依赖真实 MySQL、Redis、Python 或外部模型。
3. 测试验证对外事件和数据库可观察结果，不测试具体私有实现。
4. Python 原有 Story 9.1 测试继续通过。

前置：T5。后置：T7。

### T7：端到端联调与逐项验收

责任范围：

1. 启动 Python Agent 和 Spring Boot。
2. 使用现有前端 AI 面板或 ApiFox 完成正常问答。
3. 验证 Spring AI、Python Agent 和 fallback 三条路径。
4. 模拟 401、422、provider error、断连和超时。
5. 验证消息表、会话状态和前端 SSE 事件。
6. 形成可复核的命令、日志、响应和数据库证据。

逐步验收顺序：

1. `agent.service.enabled=false`，验证原 Spring AI 路径。
2. Python 返回模拟 chunk/done，验证 Agent 成功路径。
3. 检查前端无需改动即可消费事件。
4. 检查用户消息、助手消息、messageId 和 session 状态。
5. Python 首 token 前失败，验证 fallback。
6. Python 首 token 后断连，验证禁止 fallback。
7. 客户端主动断开，验证底层取消。
8. 确认各类失败按 Story 9.2 的单次请求规则处理；跨请求熔断和恢复留给 Story 9.3。
9. 超长 Markdown 和 12 条历史消息，验证上下文限制。
10. 检查非 AI 课程、笔记和评论路径不受影响。

完成条件：

1. PRD §9 验收清单全部有证据。
2. 前端公开 API、数据库 schema 和 Story 9.3 范围没有变更。
3. 发现的问题已修复或记录为明确的后续风险，不以“暂时忽略”收口。

## 9. 文件变更边界

### 预计会修改

```text
backend/pom.xml
backend/src/main/resources/application.yml
backend/src/main/resources/application-dev.yml
backend/src/main/resources/application-dev.yml.example
backend/src/main/java/org/backend/dto/AgentRunRequest.java
backend/src/main/java/org/backend/service/AgentRequestFactory.java
backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java
backend/src/main/java/org/backend/service/*Agent* 或 config/*
backend/src/test/java/org/backend/service/*Agent*
agent-service/app/model.py（仅协议必要调整）
agent-service/app/routers/agent.py（仅取消 / 事件必要调整）
agent-service/tests/test_agent_service.py
```

### 明确不得修改

```text
frontend/src/api/ai.ts
frontend/src/components/notes/NoteAiPanel.vue
frontend/src/router/index.ts
数据库迁移脚本
ai_chat_session 表结构
ai_chat_message 表结构
Story 9.3 工具实现
```

若实现确实需要修改上述禁止文件，必须先更新 PRD 和本技术文档的范围说明，不得隐式扩大 Story。

## 10. 风险与回滚

1. Python Agent 事件格式不稳定：以协议模型和分片测试作为接入门槛。
2. WebClient 与 MVC 混用导致上下文问题：Client 通过局部测试隔离，Controller 保持现有返回类型。
3. fallback 重复落库：统一由 Java 编排层落库，用户消息只保存一次，助手终态只能提交一次。
4. 首 token 边界竞态：只有已发送且 `trim()` 后非空的 chunk 才能锁定状态；状态锁定后不可逆。
5. 错误类别混淆：取消、用户输入错误、协议配置错误和 provider error 分开处理；熔断失败统计归 Story 9.3。
6. Python 配置错误：关闭 Agent 时完全不依赖 Python URL 和 token；保留 `enabled=false` 作为立即回滚开关。
7. 上下文过大：Java 统一截断笔记和历史，Python 不自行扩展上下文。

立即回滚方式：

```text
agent.service.enabled=false
```

回滚不得删除数据库数据，不得修改前端代码，不得要求用户重新创建会话。

## 11. 文档同步要求

完成 T2 后同步：

1. `docs/architecture/agent-service.md` 的配置和协议事实。
2. `backend/README.md` 的本地启动和环境变量说明。

完成 T4 后同步：

1. `docs/references/api-contracts.md`，确认公开 AI API 未改变。
2. 本技术文档的已实现状态和文件清单。

完成 T6 后同步：

1. `docs/architecture/testing.md` 的 Epic 9 测试覆盖。
2. `docs/references/testing-report.md` 的验收证据。

完成 T7 后同步：

1. `docs/exec-plans/active/README.md` 的 Story 状态。
2. Story 9.2 PRD 的状态和实际未决项。
3. 将已完成的技术执行计划移入 `docs/exec-plans/completed/`。

## 12. 完成标准

Story 9.2 只有同时满足以下条件才可标记完成：

1. Java 能以独立服务凭证调用 Python Agent。
2. Java 正确解析并映射 Python SSE。
3. 前端公开 AI 契约无需改动。
4. Java 继续控制鉴权、上下文、合规和持久化。
5. 首 token 前可按配置降级，首 token 后绝不切换。
6. 超时、取消、provider error、401、422、断连和畸形事件都有确定结果；熔断由 Story 9.3 验收。
7. 成功和失败消息不会重复落库，失败消息不会进入记忆。
8. 自动化测试和真实联调均通过。
9. 非 AI 主流程无回归。
10. 文档、测试覆盖和验收证据同步完成。

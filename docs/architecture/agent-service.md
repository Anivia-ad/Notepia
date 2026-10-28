# Agent Service 架构设计

> 当前实现：Story 9.1、9.2、9.3-A、9.3-B。本文区分已实现的内部协议与后续故事，不把规划当作现状。

## 服务边界

前端继续使用既有 Java AI 接口；Java 使用 WebClient 调用无状态 Python FastAPI 服务。Python 使用 OpenAI 兼容 SDK，不引入 LangGraph。

Java 负责 JWT、用户角色和会话归属校验、笔记读取与 Markdown 截断、历史消息窗口、内容合规、消息落库以及前端 SSE。当前 chat 操作的 `allowedTools` 由 `AgentRequestFactory` 的后端常量派生，恰为 `summarize`、`quiz`、`mindmap`、`read_session_context`，不是前端请求字段。业务工具只能通过 Java 内部 callback 读取本人的笔记会话。

Python 只使用本次请求中的已授权上下文，完成模型调用和学习工具执行；不查询业务数据库、不解析用户 JWT、不保存跨请求会话状态。注册表只保存无状态工具实例。模型不能通过工具参数指定其他笔记、用户或正文。

## 内部请求协议

`POST /internal/v1/agent/runs/stream` 使用独立的 `Authorization: Bearer ${AGENT_SERVICE_TOKEN}`，不转发前端 JWT。认证失败返回 HTTP 401；请求字段不合法返回 HTTP 422。

```json
{
  "requestId": "d51942dc-fcd7-47a6-a6e5-a2c2ceadbd63",
  "sessionId": 789,
  "user": {"userId": 123, "role": 0},
  "note": {
    "noteId": 456,
    "title": "数据结构笔记",
    "courseName": "数据结构",
    "content": "# 栈\n栈遵循后进先出。"
  },
  "conversationHistory": [],
  "currentQuestion": "总结当前笔记",
  "allowedTools": ["summarize", "quiz", "mindmap", "read_session_context"],
  "toolCapabilities": {"read_session_context": "v1.<payload>.<signature>"},
  "promptVersion": "v2-grounding"
}
```

`requestId` 为 UUID。正文、问题和历史消息保留既有长度校验；Java 截断正文，Python 不再截断或替换正文。`allowedTools` 必填，可以为 `[]`；元素必须是非空字符串，重复项保序去重，未知名称返回 422。实际可用工具必须同时位于请求白名单和 Python 注册表内。

## Story 9.3-A 工具执行

空白名单沿用 `stream=True` 普通问答，请求 provider 时完全不发送 `tools` 或 `tool_choice`。非空白名单使用 `stream=False` 取得完整模型回复；仅向模型公布授权工具，内部 tool-call 和中间结果不直接输出为 SSE。

仅接受正常完成的非流式回复，`length`、`content_filter` 等不完整终态不会当作成功答案输出。三个学习工具的内部 JSON completion 必须以 `stop` 正常结束；`finish_reason` 缺失、`length`、`content_filter`、`tool_calls` 或其他非 `stop` 值均按工具失败安全回填，即使回复文本仍是合法 JSON。续轮 assistant 消息保留 provider 返回的 `reasoning_content`（仅在本请求内回放），不发送给前端，不扩展历史消息或持久化协议。工具参数的严格校验在本地完成，不依赖 provider 的 Beta strict 功能。

同一模型回复中的全部 tool-call 先校验函数类型、工具名、白名单、非空且同批唯一的调用 ID、JSON 对象参数和 Pydantic 参数模型；任一失败则整批拒绝，不执行任何同批工具，并以脱敏 `error` / `done` 结束。三个工具的参数均为严格空对象 `{}`，额外字段（包括模型提供的笔记正文）被拒绝。通过预校验后，工具逐个执行，正文只来自服务端构造的不可变 `ToolContext`。

| 工具 | 强类型结果 |
| --- | --- |
| `summarize` | `summary` 为非空字符串 |
| `quiz` | `questions` 恰为 3 题；每题包含非空问题、恰好 A/B/C/D 四个非空选项和一个 A-D 答案 |
| `mindmap` | `markdown` 为非空 Markmap Markdown；提示词要求标题层级 |

工具结果通过 Pydantic 校验，拒绝未知字段和 `raw_content`，不再返回原始文本兜底。模型生成的结果不保证事实正确，格式不合法会按工具失败处理，而不是伪造成功结果。

### 版本化回填

每条模型 `tool` 消息包含完整 `ToolInvocation`，示例：

```json
{
  "toolProtocolVersion": "v1",
  "invocationId": "call_123",
  "toolName": "summarize",
  "arguments": {},
  "status": "succeeded",
  "error": null,
  "result": {"summary": "栈遵循后进先出。"}
}
```

状态限定为 `requested`、`running`、`succeeded`、`rejected`、`failed`。待执行状态没有错误和结果；成功状态只有匹配工具类型的结果；拒绝或失败状态只有固定安全错误，没有结果。原始异常仅进入带 `requestId` 的日志，不回填异常详情。

| 环境变量 | 默认值 | 允许范围 |
| --- | --- | --- |
| `MAX_TOOL_ROUNDS` | 5 | 1–5 |
| `TOOL_TIMEOUT_SECONDS` | 10 | 大于 0 且不超过 10 秒 |
| `MAX_TOOL_RESULT_CHARS` | 8000 | 256–16000 |

轮次按编排模型请求计数，包括最后一次生成最终答案的请求；第五轮若仍请求工具，完成批量预校验后直接发送安全错误，不执行无法被后续轮次消费的工具，不发第六次编排请求。每次工具执行由 `asyncio.wait_for` 限时；工具内部模型请求也使用工具超时，取消不会被转成成功或继续生成。

字符上限检查的是实际回填的整个序列化 `ToolInvocation`，包括协议字段，按字符而非 UTF-8 字节计数。超限或工具结果非法时，用固定安全失败摘要替换；如果连带调用 ID 的安全摘要也超过上限，则终止而不发送超限载荷。工具模型调用不使用会截断推理模型 JSON 的低额外 token 上限，仍受上述超时、结果校验和回填长度约束。

工具路径的全部轮次和工具执行共用既有 30 秒请求预算，而不是各轮累计等待；工具失败状态逐项更新，同批后续工具或续轮耗尽总预算时也发送固定工具安全错误。部署时 Java 的响应等待期限应大于该预算并留网络余量（默认 60 秒）；若将 Java 期限缩短到 30 秒以下，仍可能先发生基础设施超时，应同步协调配置。

## SSE、错误分类与 Story 9.2 兼容性

Python 仍只发送 `chunk`（JSON 字符串）、`done`（空对象）和 `error`（JSON 字符串）。工具路径仅将最终自然语言回复输出为 `chunk`，内部调用协议不发送给 Java 或前端。Java 持久化成功助手消息后，才将真实 `messageId` 放入前端 `done`。

以下固定工具安全错误由 Java `AgentClientImpl` 归类为 `PROTOCOL`，即使首 token 尚未发送也不触发 Spring AI fallback：

- `Tool invocation rejected`
- `Tool result unavailable`
- `Tool execution timed out`
- `Tool execution limit reached`

工具失败后允许模型根据安全摘要继续回复；若随后 provider 失败，Python 仍发送工具安全错误，不将工具失败转换成可降级的 provider 错误。普通 provider 错误保留原有分类。

`agent.service.enabled` 默认关闭。启用后，Story 9.2 的首个非空 token 状态机、一次性 fallback、客户端取消和消息落库逻辑保持不变：连接失败、响应等待超时、HTTP 5xx 或普通 provider 错误可在首 token 前按配置降级；401/403、422、其他协议错误、首 token 后错误和取消不降级。跨网络分片 SSE 与增量 UTF-8 解码仍由 Java 负责。
## Story 9.3-B Java 业务工具边界

Story 9.3-B 首个业务工具固定为 `read_session_context`，仅接入现有 C 端用户 AI 会话，不接入管理员后台。Python 通过单次 `POST /internal/v1/agent/tools/execute` 请求 Java，Java 负责用户身份、笔记阅读权限和会话归属校验，并读取最多 10 条成功消息；Python 不访问业务数据库。

共享 `AGENT_SERVICE_TOKEN` 只证明调用方是 Agent 服务。Java 另外生成按工具绑定的 request-scoped HMAC-SHA256 capability，通过 `AgentRunRequest.toolCapabilities` 传递。capability 使用固定 key set、`aud=agent-tool-callback`、canonical UTF-8 JSON claims、60 秒 TTL、CSPRNG UUIDv4 nonce 和一次性消费，绑定 `requestId`、用户、角色、笔记、会话与工具名；Java 在任何 Mapper 调用前校验签名、有效期、nonce 和字段一致性。回调错误继续映射为既有安全工具错误，不改变前端 `chunk`、`done`、`error` SSE。

Java 已提供 callback Controller、严格请求/响应 DTO、独立服务令牌拦截器、capability 服务和执行服务；Python 通过 `JavaToolClient` 与 `ReadSessionContextTool` 原样转发本次请求的 capability。`toolCapabilities` 为严格字符串映射，键必须属于 `allowedTools`；业务工具缺少对应 capability 时 Python 返回 422，不注册或执行该工具。模型参数只允许严格整数 `limit`（1–10），无法指定其他资源。

Java 先验证服务令牌，再解析请求，随后验证 capability；业务查询固定按用户存在且数据库角色匹配、笔记存在且可阅读、会话属于该用户与笔记、读取成功消息的顺序执行。当前所有存在的笔记均公开可读，没有私有或可见性字段，因此不要求提问者是笔记作者；笔记作者也不能借此读取其他用户的会话。`selectByIdForUser(sessionId,noteId,userId)` 的三个约束必须同时满足。未来若新增笔记可见性，应与公开阅读接口同步收紧工具的阅读校验。未知字段、重复 JSON 键、非整数和非法调用 ID 均被拒绝。callback 错误由专用 handler 返回固定 `{code,message,data:null}`，绕过公开 API 的 `Result` 包装：认证失败 401，协议或参数错误 422，capability 或资源越权 403，执行异常或结果超限 500。

HTTP 200 只返回 `v1/succeeded`，包括四个回显字段和 `{messages:[{role,content}]}`。完整紧凑 JSON envelope 按 UTF-8 字节计数，8000 字节成功，8001 字节拒绝，不截断；这是独立于 Python 工具回填字符上限的边界。Python 严格校验结构和回显字段，401/403/422 映射为安全拒绝，其他失败映射为 `Tool result unavailable`，超时沿用 `Tool execution timed out`。同一 Agent request 最多尝试一次 `read_session_context`，同批或后续轮次的重复调用不会发起第二次 callback；失败 callback 不重试。

Java 配置 `agent.service.tool-capability-secret`（`AGENT_TOOL_CAPABILITY_SECRET`）必须由 Java 持有；空 secret 或空服务令牌时 callback fail-closed。Python 使用 `JAVA_BACKEND_URL`（默认 `http://localhost:8080`）与 `JAVA_TOOL_CALLBACK_TIMEOUT_SECONDS`（默认 5 秒，范围 1–10）。nonce grant 只保存在签发 capability 的 Java 进程中，生成/验证时清理过期项，并以原子移除消费；重启后未消费 grant 失效。支持拓扑固定为单 Java 实例直连，callback 不能经无粘性负载均衡分发到其他实例。

完整请求/响应 schema、固定错误载荷、canonical claims 和跨实现测试向量见 [Story 9.3-B 实施规格](../../_bmad-output/implementation-artifacts/spec-9-3b-java-tool-execution-boundary.md)。

## 本地运行与验证

服务配置见 `agent-service/.env.example`。凭据通过本地 `.env` 或环境变量提供，不提交到仓库。

`agent-service/.env` 仅由 Python 读取，不能配置 Java 的 capability secret。启用 Agent 时，给 Java 进程设置以下环境变量；服务令牌与 Python 相同，签名密钥使用独立值，仅提供给 Java。在仓库根目录的 PowerShell 中运行：

```powershell
$env:AGENT_SERVICE_ENABLED = "true"
$env:AGENT_SERVICE_TOKEN = "replace-with-the-same-agent-service-token"
$env:AGENT_TOOL_CAPABILITY_SECRET = "replace-with-an-independent-strong-random-secret"
mvn -f backend/pom.xml spring-boot:run
```

缺少 secret 时业务请求 fail-closed，并沿公开安全 SSE 错误路径结束，不触发 fallback。需要恢复既有 Spring AI 路径时，将 Java 的 `AGENT_SERVICE_ENABLED` 设为 `false` 并重启。

```bash
cd agent-service
uv sync --group dev
uv run uvicorn app.main:app --host 127.0.0.1 --port 8001
```

在已安装项目 Python 开发依赖的环境中，从仓库根目录执行：

```bash
mvn -f backend/pom.xml test
python -m pytest agent-service/tests -v
python -m ruff check agent-service
python -m compileall -q agent-service/app
```

## 未在本故事实现的能力

持久化审计、幂等和 Prompt 合规属于 9.3-C，跨请求熔断和健康检查路由属于 9.3-D。受控外部检索与来源展示仍是后续范围；当前三个学习工具仅处理本次笔记，业务工具只读当前授权会话。不引入审计表、共享 grant store、熔断器、前端新页面或新 SSE 事件。

## 相关文档

- [接口契约](../references/api-contracts.md)
- [后端架构](backend.md)
- [Story 9.3-A 执行边界](../exec-plans/active/story-9.3a-agent-tool-protocol-and-whitelist.md)

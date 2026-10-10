# Agent Service 架构设计

> 当前实现：Story 9.1、9.2、9.3-A。本文区分已实现的内部协议与后续故事，不把规划当作现状。

## 服务边界

前端继续使用既有 Java AI 接口；Java 使用 WebClient 调用无状态 Python FastAPI 服务。Python 使用 OpenAI 兼容 SDK，不引入 LangGraph。

Java 负责 JWT、用户角色和会话归属校验、笔记读取与 Markdown 截断、历史消息窗口、内容合规、消息落库以及前端 SSE。当前 chat 操作的 `allowedTools` 由 `AgentRequestFactory` 的后端常量派生，恰为 `summarize`、`quiz`、`mindmap`，不是前端请求字段。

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
  "allowedTools": ["summarize", "quiz", "mindmap"],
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

## 本地运行与验证

服务配置见 `agent-service/.env.example`。凭据通过本地 `.env` 或环境变量提供，不提交到仓库。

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

Java 业务工具回调属于 Story 9.3-B，持久化审计属于 9.3-C，跨请求熔断和健康检查路由属于 9.3-D。受控外部检索与来源展示仍是后续范围；当前三个工具仅处理本次笔记。不引入业务工具接口、审计表、熔断器、前端新页面或新 SSE 事件。

## 相关文档

- [接口契约](../references/api-contracts.md)
- [后端架构](backend.md)
- [Story 9.3-A 执行边界](../exec-plans/active/story-9.3a-agent-tool-protocol-and-whitelist.md)

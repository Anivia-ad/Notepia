# Agent Service 架构设计

> 本文档描述 Epic 9 引入的内部 Python Agent 服务的架构边界、职责划分和 Harness Engineering 约束。

## 1. 架构定位

### 1.1 服务边界

```
前端 (Vue) 
  ↓ JWT
Java (Spring Boot)          Python (FastAPI)
  - JWT 校验                  - 推理编排
  - 笔记查询                  - 工具调用
  - 会话持久化         ←内部协议→   - 无状态
  - 权限校验                  - 不查业务库
  - 内容合规                  - 不管权限
  ↓ MySQL
```

### 1.2 职责划分

**Java 侧（安全边界）：**
- 用户认证与鉴权（JWT 签发、解析、角色校验）
- 业务数据访问（`NoteMapper`、`AiChatSessionMapper`、`AiChatMessageMapper`）
- 会话生命周期管理（创建、查询、删除会话）
- 消息持久化（用户问题、模型回答、状态标记）
- 笔记内容截断和知识范围过滤（传给 Python 前完成）
- 外部资料检索策略、数据最小化和来源过滤
- 内容合规检测（复用 Epic 8 的 `SensitiveWordService`）
- SSE 事件映射（Python 内部事件 → 前端 `chunk`/`done`/`error`）

**Python 侧（新增）：**
- 接收已授权、已截断的上下文（笔记内容、会话历史、用户身份和允许的外部来源）
- 多步骤推理与工具编排（LangGraph 或等价框架）
- 仅在 `allowedTools` 明确允许时执行外部资料检索，并返回来源信息
- 流式输出生成（SSE 事件流）
- 工具白名单校验（只执行 `allowedTools` 内的工具）
- 不查业务数据库、不负责业务权限、不持久化跨请求状态

### 1.3 为什么拆分

- **技术栈适配**：Python 生态的 LangChain/LangGraph 工具编排能力成熟，Java 侧无等价方案
- **安全边界清晰**：Java 继续掌握业务数据和权限，Python 只是"推理引擎"
- **故障隔离**：Python 服务挂了可以降级到 Spring AI，不影响核心功能
- **独立演进**：AI 能力升级（模型切换、prompt 优化、工具扩展）不需要重启 Java 服务

## 2. 内部协议

### 2.1 服务间认证

- 使用独立的 `AGENT_SERVICE_TOKEN`（环境变量或配置文件）
- Java 调 Python 时在请求头带 `Authorization: Bearer ${AGENT_SERVICE_TOKEN}`
- Python 校验 token，不匹配直接返回 HTTP 401
- **不转发前端用户的 JWT**，避免 Python 需要理解 JWT 结构和角色体系

### 2.2 请求体结构（Story 9.1）

```json
{
  "requestId": "uuid-v4",
  "user": {
    "userId": 123,
    "role": 0
  },
  "note": {
    "noteId": 456,
    "title": "数据结构笔记",
    "courseName": "计算机科学基础",
    "content": "已截断的 Markdown 正文..."
  },
  "conversationHistory": [
    {"role": "user", "content": "什么是栈？"},
    {"role": "assistant", "content": "栈是后进先出..."}
  ],
  "currentQuestion": "栈和队列的区别？",
  "allowedTools": ["summarize", "quiz", "mindmap"],
  "promptVersion": "v2-grounding"
}
```
RAG 外部资料扩展（目标）：如果内部笔记证据不足，Java 可以授权受控的外部检索工具。Python 只能使用请求中明确允许的工具，不能自行访问项目数据库或把外部内容伪装成项目笔记。返回结果必须保留来源标题、URL 或可访问标识和获取时间，最终由 Java 映射到前端证据展示。

**关键约束（Pydantic 校验）：**
- `requestId`：必填，UUID 格式
- `note.content`：必填，min_length=1（Java 侧已保证非空和已截断）
- `conversationHistory`：可选，最多 N 条（Java 侧已截断）
- `allowedTools`：必填，非空列表
- `promptVersion`：必填，用于审计和 A/B 测试

### 2.3 响应格式（SSE 事件流）

```
event: chunk
data: "栈和队列"

event: chunk
data: "的主要区别在于"

event: done
data: {"messageId": 789}

或

event: error
data: "AI 服务超时"
```

**Java 侧映射**：
- Python `event: chunk` → 前端 `ServerSentEvent.event("chunk")`
- Python `event: done` → 前端 `ServerSentEvent.event("done")` + 落库 `AiChatMessage`
- Python `event: error` → 前端 `ServerSentEvent.event("error")` + 落库失败状态

## 3. Harness Engineering 约束

### 3.1 模型会犯错 → Pydantic 强类型

**问题**：模型生成的内容可能格式错误、字段缺失。

**约束**：
- 所有请求/响应模型用 Pydantic v2 定义
- 设置 `Field(..., min_length=1)` / `conlist(min_length=1)` 等约束
- 模型输出需要结构化时（如工具调用参数），强制走 JSON Schema validation
- 格式错误在 Python 边界拦截（HTTP 422），不传播到 Java

**示例（agent-service/app/models.py）：**
```python
from pydantic import BaseModel, Field, conlist

class AgentRequest(BaseModel):
    requestId: str = Field(..., min_length=36, max_length=36)
    note: NoteContext = Field(...)
    currentQuestion: str = Field(..., min_length=1, max_length=1000)
    allowedTools: conlist(str, min_length=1) = Field(...)
```

### 3.2 工具会扩大错误后果 → 白名单 + 幂等

**问题**：模型可能错误调用工具、重复调用、传错参数。

**约束**：
- Python 只接受 `allowedTools` 列表内的工具名，白名单外直接拒绝
- 涉及写操作的工具带 `requestId` 去重（Java 侧落库前检查）
- 所有工具调用记录审计日志：`userId`、`toolName`、`args`、`timestamp`、`status`
- 配置 `MAX_TOOL_ROUNDS=5` 和单次 `timeout=10s`，Python 侧用 asyncio timeout 兜底

**示例（agent-service/app/tools.py）：**
```python
async def execute_tool(tool_name: str, args: dict, allowed: list[str]) -> str:
    if tool_name not in allowed:
        raise ToolNotAllowedError(f"{tool_name} not in {allowed}")
    # ... 执行工具
```

### 3.3 上下文会膨胀 → 分段截断 + 显式边界

**问题**：笔记内容可能几万字，会话历史累积后 token 爆炸。

**约束**：
- Java 侧强制截断：复用 `AiNoteServiceImpl.truncateMarkdownForPrompt()`
- 截断策略：soft limit 10000 字符 → 向前找段落边界 → 闭合代码块 → 补 `AI_NOTE_TRUNCATED_SUFFIX`
- Python 只接收已截断的 `note.content`，不自己判断是否需要截断
- 会话记忆窗口配置化：`MEMORY_MESSAGE_LIMIT` 从硬编码改为 `application.yml` 配置项

**Java 侧示例：**
```java
// AiNoteServiceImpl.buildAgentRequest()
String content = note.getContent();
if (content.length() > SOFT_LIMIT) {
    content = truncateMarkdownForPrompt(content);
    content += AI_NOTE_TRUNCATED_SUFFIX;
}
```

### 3.4 状态会污染下一轮 → 无状态 Agent

**问题**：Python 如果在内存里缓存会话状态，多并发请求会串话。

**约束**：
- Python 完全无状态：每次 `/internal/v1/agent/runs/stream` 请求独立处理
- 会话历史、用户上下文全由 Java 传入，Python 用完即弃
- `ai_chat_session` / `ai_chat_message` 表持久化留在 Java 侧
- 请求级 `requestId`（UUID）贯穿 Python 日志、Java 日志、审计表

### 3.5 用户会打断你 → 可取消流式 + 超时兜底

**问题**：用户关闭浏览器、点"停止生成"，前端 SSE 连接断了但 Python 可能还在跑。

**约束**：
- Java 侧检测断连：SSE Flux 被 cancel 时主动关闭 Python HTTP 连接
- Python 侧超时保护：调模型时设 `timeout=30s`，超时返回 `event: error`
- Java 侧二次兜底：`WebClient.timeout(60s)`，超过时间主动断开

**Java 侧示例：**
```java
return webClient.post()
    .uri("/internal/v1/agent/runs/stream")
    .bodyValue(request)
    .retrieve()
    .bodyToFlux(ServerSentEvent.class)
    .timeout(Duration.ofSeconds(60))
    .doOnCancel(() -> log.info("用户取消请求：{}", requestId));
```

### 3.6 失败会反复出现 → 熔断 + 降级

跨请求熔断和健康检查路由属于 Story 9.3-D。Story 9.2 只实现单次请求超时、错误分类，以及首 token 前按配置安全降级。

**问题**：Python 服务挂了、模型 API 限流，不能每次都让用户等到超时。

**约束**：
- 引入 Resilience4j CircuitBreaker：连续 N 次失败后自动熔断
- 熔断状态快速返回"AI 服务暂时不可用"，避免雪崩
- 配置开关选择 Spring AI 或 Python Agent（Story 9.2）；跨请求熔断打开后的快速失败或降级在 Story 9.3-D 实现
- Java 定期调 `/internal/health`，连续失败时标记服务不可用

**Java 侧示例：**
```java
@CircuitBreaker(name = "agentService", fallbackMethod = "fallbackToSpringAI")
public Flux<ServerSentEvent<String>> callPythonAgent(...) {
    // ...
}

private Flux<ServerSentEvent<String>> fallbackToSpringAI(...) {
    log.warn("Python Agent 熔断，降级到 Spring AI");
    return springAiService.chat(...);
}
```

### 3.7 System Prompt 是规章制度 → 外置 + 版本化

**问题**：Prompt 硬编码在代码里，Java 和 Python 容易不一致。

**约束**：
- Prompt 提取到 `application.yml` 或独立的 `prompts.yml`
- Java 和 Python 共享同一份（或 Java 传给 Python）
- Prompt 改动纳入 Git，打 tag（如 `prompt-v2-tool-grounding`）
- 内部协议请求体带 `promptVersion` 字段，审计表记录使用版本

**配置示例（application.yml）：**
```yaml
agent:
  prompts:
    system: |
      你是校园 Markdown 笔记学习助手。
      优先依据当前笔记和用户选中的内容回答；只有在内部资料不足且请求允许时，才使用带来源的外部资料补充。
      必须明确区分笔记证据、外部补充和无法确认的内容，不要把能力扩展成无边界开放域聊天。
    version: v3-grounding-external-fallback
```

## 4. 技术栈

### 4.1 Python 侧

- **Web 框架**：FastAPI（异步、类型提示、自动文档）
- **依赖管理**：uv（快速、可复现）
- **校验**：Pydantic v2（强类型、自动校验）
- **模型调用**：OpenAI SDK（兼容 Claude / 本地模型）
- **工具编排**：LangGraph（多步骤、状态机）
- **测试**：pytest + pytest-asyncio
- **代码规范**：ruff（格式化 + lint）

### 4.2 Java 侧（新增部分）

- **HTTP 客户端**：WebClient（Spring WebFlux，支持 SSE）
- **熔断器**：Resilience4j CircuitBreaker（Story 9.3-D）
- **配置管理**：`application.yml` 新增 `agent.service.url` / `agent.service.token`
- **降级开关**：`agent.service.enabled=true/false`

## 5. 部署与运维

### 5.1 本地开发

```bash
# Python 侧
cd agent-service
uv sync
uv run uvicorn app.main:app --reload --port 8001

# Java 侧
cd backend
./mvnw.cmd spring-boot:run -Dspring-boot.run.arguments=--agent.service.url=http://localhost:8001
```

### 5.2 生产部署（预留）

- Python 服务部署为独立容器（Docker）
- Java 通过内网 URL 调用（`http://agent-service:8001`）
- `AGENT_SERVICE_TOKEN` 通过环境变量或密钥管理服务注入
- 健康检查：`/internal/health` 接入监控（Prometheus / 云监控）

### 5.3 监控指标

- Python 侧：请求 QPS、P99 延迟、模型调用成功率、工具调用次数
- Java 侧：熔断器状态、降级次数、SSE 连接活跃数
- 审计日志：工具调用记录、prompt 版本分布

## 6. 参考文档

- Epic 9 Story 细节：`docs/exec-plans/active/campus-notes-mvp-epics-stories.md`
- Epic 9 总览：`docs/exec-plans/active/campus-notes-mvp-epics-overview.md`
- 现有 AI 能力：`docs/architecture/backend.md` AI 章节
- 内容合规集成：`docs/exec-plans/completed/story-8.1-sensitive-word-ac-write-gate.md`

## 7. Story 9.2 当前实现事实

- Java 通过 `AgentClient`/`AgentClientImpl` 使用 WebClient 调用 `/internal/v1/agent/runs/stream`，携带独立 `AGENT_SERVICE_TOKEN`，并在 Java 侧解析跨网络分片 SSE。
- SSE 正文使用跨 `DataBuffer` 的增量 UTF-8 解码；畸形协议快速失败，合法 Python provider `error` 在首 token 前可按配置 fallback。
- `agent.service.enabled` 默认关闭；启用后由 `AiNoteServiceImpl` 负责首个非空 token 状态机，首 token 前最多降级一次到 Spring AI，首 token 后禁止切换。
- Agent 请求和 Spring AI fallback 共用 `MarkdownPromptTruncator`；成功助手消息与会话更新时间在独立事务服务中提交，提交完成后才发送 `done`。
- Agent 请求的用户角色来自 `UserContextHolder`，笔记正文在 Java 侧截断，记忆窗口由 `agent.service.memory-message-limit` 配置且上限为 12。
- 对外 `chunk`/`done`/`error` 事件、消息落库和会话归属仍由 Java 负责；Python 服务保持无状态且不访问业务数据库。
- Story 9.2 不保留跨请求熔断状态；熔断统计和健康检查路由留给 Story 9.3-D。

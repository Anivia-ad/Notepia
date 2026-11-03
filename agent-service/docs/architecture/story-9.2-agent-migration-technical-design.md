---
title: Story 9.2 Java-Python AI 对话迁移技术设计（简化版）
status: draft
created: 2026-09-07
updated: 2026-09-13
---

# Story 9.2 Java-Python AI 对话迁移技术设计

## 1. 目标与边界

将笔记问答从单一 Spring AI 扩展为可选择调用 Python Agent 的双实现链路，保持前端和业务边界不变。

核心原则：
- Java 继续负责 JWT、笔记、会话、消息持久化
- Python 只处理请求级推理，不访问业务数据
- 首个 token 前可降级，首个 token 后禁止切换

## 2. 当前基线

**Java 现状：** `AiNoteServiceImpl` 通过 Spring AI ChatClient 生成回答

**Python 现状：** Story 9.1 已提供 FastAPI 骨架和 SSE 事件（chunk、done、error）

**缺口：** Java Agent Client、配置、降级、取消传播、SSE 解析

## 3. 总体架构

```
浏览器 / AI 面板
    ↓ JWT + question
Spring Boot Controller
    ↓
AiNoteServiceImpl
  ├─ 用户/笔记/会话校验
  ├─ Markdown 截断（Java 侧）
  ├─ 用户消息落库
  ├─ 实现选择 + 首 token 状态机
  └─ 助手消息落库 + 对外 SSE
       ├─ Spring AI ChatClient
       └─ AgentClient ──→ FastAPI Agent
            (Bearer AGENT_SERVICE_TOKEN)
```

**职责分配：**

Java 必须：
1. 用户/笔记/会话校验
2. Markdown 截断
3. 历史消息窗口控制（最多 10 条）
4. Agent 请求工厂
5. SSE 解析和事件映射
6. 首 token 状态机
7. 消息落库

Python 必须：
1. 校验请求结构
2. 执行推理
3. 返回 SSE 事件
4. 使用 sessionId 记录日志

Python 不得：
1. 解析或验证 JWT
2. 访问 MySQL/Redis
3. 判断用户权限
4. 保存跨请求状态

## 4. 技术选型

**Java HTTP Client：** Spring WebFlux WebClient
- 原生支持 SSE 和响应式流
- 可传播 Flux 取消到底层 HTTP 请求
- 已在项目中存在

**配置：** Spring Boot properties + 环境变量注入
- AGENT_SERVICE_URL
- AGENT_SERVICE_TOKEN

**超时和降级：** 简单实现
- 移除 Resilience4j（减少依赖）
- 每次请求独立判断超时/失败后是否 fallback
- 首 token 前可降级，首 token 后禁止

**测试：** JUnit 5 + Mockito + WebClient mock

## 5. 协议设计

### 5.1 Agent 请求（简化版）

```json
{
  "sessionId": 12345,
  "user": {"userId": 100, "role": 0},
  "note": {"content": "Java 侧已截断的 Markdown"},
  "conversationHistory": [
    {"role": "user", "content": "什么是栈？"},
    {"role": "assistant", "content": "栈是..."}
  ],
  "currentQuestion": "栈和队列的区别？"
}
```

**移除字段：**
- requestId（用 sessionId 替代）
- note.noteId/title/courseName
- allowedTools（Story 9.2 不开放工具）
- promptVersion（改为 Python 侧默认）

### 5.2 Agent SSE

```text
event: chunk
data: "回答片段文本"

event: done
data: {}

event: error
data: "错误提示"
```

### 5.3 首 token 状态机（简化版）

**4 个核心状态：**

```
INIT
  ├─ 接收到第一个 trim()后非空 chunk ─→ AGENT_STREAMING
  ├─ 超时/连接失败（首个 token 前）─→ FALLBACK（如果启用）
  └─ 超时/连接失败（不降级）─→ COMPLETED

AGENT_STREAMING
  ├─ 继续接收 chunk ─→ AGENT_STREAMING
  ├─ 收到 done ─→ COMPLETED
  └─ 断连/超时 ─→ COMPLETED（失败）

FALLBACK
  ├─ Spring AI 成功 ─→ COMPLETED
  └─ Spring AI 失败 ─→ COMPLETED（不再降级）

COMPLETED（终态，成功/失败/取消）
```

**规则：**
- 空 chunk、空白 chunk、done（无内容）都不锁定实现
- 首个 `trim()` 后非空 chunk 到达后锁定为 AGENT_STREAMING
- 锁定后不得切换实现，只能以 error 结束
- 用户消息仅保存一次
- 一次请求最多一份对外回答

## 6. 协议字段简化

**Pydantic 模型变更：** 移除 requestId、allowedTools、promptVersion

```python
class AgentRunRequest(BaseModel):
    sessionId: int
    user: UserContext
    note: NoteContext
    conversationHistory: list[MessageContext]
    currentQuestion: str
```

## 7. 实现阶段

### Phase 1：协议 + 配置 + Client

任务：
- 冻结 Java-Python 请求协议
- 建立 Agent 配置（5 个核心项）
- 实现 Agent Client 与 SSE 解析

验收：
- Client 能正确调用 Python
- SSE 事件解析无误
- 协议字段被 Python 正确解析

### Phase 2：编排 + Fallback

任务：
- 接入统一问答编排（Agent vs Spring AI 选择）
- 实现首 token 前 fallback 逻辑
- 集成用户消息和助手消息落库

验收：
- Agent 成功路径完整
- Fallback 路径工作正常
- 权限校验不被绕过

### Phase 3：测试 + 联调

任务：
- 核心路径自动化测试
- 6 个关键场景端到端验证
- 生成证据文档

验收标准（6 个核心场景）：
1. ✓ Agent 关闭时 Spring AI 仍可用
2. ✓ Agent 成功：多 chunk + done，前端兼容
3. ✓ Agent 首 token 前失败：fallback 或快速失败
4. ✓ Agent 首 token 后断连：不 fallback，保存失败消息
5. ✓ 超时处理正确
6. ✓ 权限校验和前端无改动

## 8. 配置

**application.yml：**
```yaml
agent:
  service:
    enabled: false
    url: ${AGENT_SERVICE_URL:http://localhost:8001}
    token: ${AGENT_SERVICE_TOKEN:}
    timeout: 60s
    fallback-enabled: true
```

**硬编码默认值：**
- 记忆窗口：10 条
- 连接超时：5 秒
- 响应超时：60 秒

## 9. 消息持久化

1. 用户消息在请求开始时保存一次
2. 成功完成后保存一条 `status=success` 的助手消息
3. 首 token 后失败时保存一条 `status=failed` 的助手消息
4. 失败消息不进入下一轮记忆窗口
5. 空答案不生成成功消息

## 10. 文件变更

**修改：**
- backend/pom.xml（可能添加依赖，通常已有）
- backend/src/main/resources/application.yml
- backend/src/main/java/org/backend/dto/AgentRunRequest.java
- backend/src/main/java/org/backend/service/AgentClient.java
- backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java
- backend/src/test/java/org/backend/service/*Agent*.java
- agent-service/app/model.py（移除字段）
- agent-service/tests/test_agent_service.py

**不修改：**
- frontend/src/api/ai.ts
- frontend/src/components/notes/NoteAiPanel.vue
- 数据库 schema
- 业务 API 路由

## 11. 核心风险和缓解

| 风险 | 缓解 |
|------|------|
| Fallback 重复落库 | 用户消息只保存一次，首 token 状态不可逆 |
| 已输出后切换实现 | 首 token 状态机作为硬边界 |
| 上下文无界增长 | Java 侧截断笔记，限制历史 10 条 |
| 配置错误导致故障 | 保留 `enabled=false` 快速回退 |

## 12. 验证清单

- ✓ PRD 和技术设计协议字段一致
- ✓ 状态机规则清晰，无歧义
- ✓ 核心场景（6 个）有明确验收标准
- ✓ 文件变更范围明确，不涉及前端和 schema
- ✓ 配置项精简（5 个核心）
- ✓ 无 requestId（改用 sessionId）
- ✓ 无熔断器（改用简单超时+fallback）
- ✓ 无分布式追踪复杂度
- ✓ 保留核心教学价值（Java-Python 集成、SSE、边界控制）

## 13. 文档关联

- `docs/product-specs/story-9.2-agent-migration-prd.md`
- `docs/exec-plans/active/story-9.2-simplified-design-proposal.md`
- `docs/architecture/agent-service.md`
- `docs/references/api-contracts.md`

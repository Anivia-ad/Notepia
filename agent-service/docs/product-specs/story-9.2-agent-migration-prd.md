---
title: Story 9.2 Java-Python AI 对话迁移（简化版）
status: draft
created: 2026-09-07
updated: 2026-09-13
---

# Story 9.2 Java-Python AI 对话迁移

## 0. 文档目的

本文档定义 Story 9.2 的产品范围和验收标准。核心目标：完成 Java 到 Python Agent 的问答接线，保持现有用户体验和业务边界不变。

## 1. 愿景

Notepia 当前由 Spring AI 直接编排问答。Story 9.2 将 Python Agent 引入问答链路，为后续复杂推理和工具能力提供独立、可控的内部执行层。

用户使用方式不变：从笔记详情页打开 AI 面板、提问、接收流式回答。Java 仍负责用户身份、笔记内容、会话归属和消息持久化。Python Agent 只接收 Java 授权的上下文，执行请求级推理并返回流式事件。

## 2. 目标用户

学生用户在笔记详情页使用 AI 学习助手，围绕当前笔记提问。用户无需知道回答由 Spring AI 还是 Python Agent 生成。

课程项目开发者通过配置启用或关闭 Python Agent，观察超时、断连和降级行为。

## 3. 核心用户旅程

**UJ-1：学生完成笔记问答**
1. 小林在 AI 面板输入问题提交
2. Java 校验登录、笔记、会话归属
3. 系统保存用户问题，发送当前笔记、历史消息和问题给 Python Agent
4. Java 将 Python 流式片段转换为现有 `chunk` 事件推送前端
5. Python 结束后 Java 保存助手回答，发送 `done` 事件

**异常路径：** Python 首个回答片段前不可用时，按配置回退到 Spring AI 或返回错误；首个片段后断连不得启动第二套实现。

## 4. 核心术语

- **Agent 请求：** Java 发送给 Python 的内部请求，包含 sessionId、用户上下文、笔记内容、历史消息、当前问题
- **Agent 事件：** Python 返回的 SSE 事件（chunk、done、error）
- **首个 token：** 第一个 `trim()` 后非空的 chunk。首个 token 输出后锁定实现，不得切换
- **降级：** 首个 token 前从 Python 切换到 Spring AI，最多降级一次
- **记忆窗口：** 最近成功消息，最多 10 条

## 5. 功能需求

### 5.1 请求边界

Java 为每次问答创建独立 Agent 请求，只传递已校验的上下文。Python Agent 不接收前端 JWT，不访问业务数据库。

**FR-1：协议字段**
- 简化协议：`sessionId`、`user.userId`、`user.role`、`note.content`、`conversationHistory`、`currentQuestion`
- 移除字段：requestId（用 sessionId 替代）、note.noteId/title/courseName、allowedTools、promptVersion
- 使用独立 `AGENT_SERVICE_TOKEN` 认证

**FR-2：上下文控制**
- 超长 Markdown 由 Java 截断（复用现有算法）
- 历史消息最多 10 条最近成功消息
- 失败助手消息不进入记忆窗口

**FR-3：业务边界**
- Java 负责登录校验、笔记归属、会话归属、消息落库
- Python 不访问 MySQL/Redis，不解析前端 JWT

### 5.2 实现选择与降级

**FR-4：配置开关**
- `agent.service.enabled = false` 时只用 Spring AI
- `enabled = true` 时优先调用 Python Agent

**FR-5：降级规则**
- 首个 token 前超时/连接失败：按 `fallback-enabled` 配置降级到 Spring AI 或快速失败
- 用户消息只保存一次，降级最多一次
- 降级后的 Spring AI 失败不再二次降级
- 首个 token 后断连：只返回 error，不降级

### 5.3 SSE 事件映射

**FR-6：映射规则**
- Python `chunk` → 对外 `chunk`，保持原顺序
- Python `done` → Java 落库后发送对外 `done` + messageId
- Python `error` / 超时 / 连接失败 → 脱敏后的对外 `error`

**FR-7：取消传播**
- 前端断开 SSE 时，Java 取消 Python 请求
- 已累计但未完成的回答不落库
- 取消不触发降级

### 5.4 配置

**FR-8：最小配置集**
```yaml
agent:
  service:
    enabled: false
    url: ${AGENT_SERVICE_URL}
    token: ${AGENT_SERVICE_TOKEN}
    timeout: 60s
    fallback-enabled: true
```

硬编码默认值：
- 记忆窗口 10 条
- 连接超时 5 秒
- 响应超时 60 秒

### 5.5 对外接口不变

- `POST /api/user/note/{id}/ai/sessions/{sessionId}/chat` 路径不变
- 请求体 `AiChatRequest` 不变
- 响应仍为 `text/event-stream`
- 现有会话列表、消息历史、删除会话接口不受影响

## 6. 非功能需求

### 安全
- Python 只接受独立服务凭证，不接收前端 JWT
- Python 不访问业务数据库
- 错误提示脱敏，不暴露堆栈和凭证

### 可靠性
- Python 不可用时，课程、笔记、评论功能不受影响
- 超时和断连在有限时间内结束
- 单次请求只产生一份回答，禁止重复落库

### 性能
- Java 使用支持流式和取消传播的 HTTP 客户端
- 逐片转发 chunk，不无界缓存
- 笔记和历史在 Java 侧限制大小

## 7. 范围边界

### 包含
1. Java Agent Client 与 SSE 解析
2. 简化协议（sessionId、用户、笔记内容、历史、问题）
3. 首个 token 前降级
4. 超时、断连、取消处理
5. 配置开关（5 个核心配置）
6. 测试和端到端验证

### 不包含
1. Python 工具编排（Story 9.3）
2. Python 直连业务数据库
3. 前端改版
4. 会话表结构变更
5. 跨笔记长期记忆
6. 实时敏感词审核
7. 笔记截断算法优化

## 8. 验收标准

**必须验收：**
1. Agent 关闭时 Spring AI 仍可用
2. Agent 成功：多个 chunk + done，前端兼容
3. Agent 首 token 前失败：fallback 或快速失败，用户消息只保存一次
4. Agent 首 token 后断连：不 fallback，保存失败消息
5. 超时处理正确
6. 权限校验（未登录、越权）
7. 前端无需改动即可使用
8. Python 不访问业务数据库

**可选验收（联调手工确认）：**
- 401/422/5xx 错误
- 空答案处理
- 客户端取消
- 超长笔记截断

## 9. 风险

- fallback 重复落库：用户消息只保存一次，首 token 状态不可逆
- Python 已输出后切换：首 token 后只能结束为 error
- 上下文过大：Java 统一截断和窗口限制
- 配置错误：保留 `enabled=false` 快速回退路径

## 10. 关联文档

- `docs/architecture/story-9.2-agent-migration-technical-design.md`（技术设计）
- `docs/exec-plans/active/story-9.2-simplified-design-proposal.md`（简化方案）
- `docs/architecture/agent-service.md`
- `docs/references/api-contracts.md`

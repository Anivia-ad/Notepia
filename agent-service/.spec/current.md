# Story 9.2 验收记录：Java-Python AI 对话迁移与 SSE 兼容

## 状态

- 状态：`done`
- 验收日期：2026-09-28
- 后续 Story：9.3 Agent 工具编排与学习能力扩展

## 交付范围

- Java 保留用户鉴权、笔记读取、会话与消息持久化以及面向前端的 SSE 契约；前端仍通过 Java API 访问 AI 对话。
- Java Agent Client 调用带服务间 Bearer Token 的 Python Agent 服务。Python 使用 OpenAI 兼容 SDK，并通过配置连接 DeepSeek API。
- Python `POST /internal/v1/agent/runs/stream` 输出 JSON 字符串格式的 `chunk`、`error` 和 `done` SSE 事件。
- Java 将 Python SSE 映射为前端流；只在首个 token 前允许降级到现有 Spring AI 实现，首 token 后不重试生成，取消会传播到 Agent 流。
- 笔记正文被放在 `<note>` 标签中提供给模型；Python 请求超时为 30 秒。

## 验收证据

- Python：`uv run pytest`，16 项通过。
- Python lint：目标文件 `uv run ruff check app/routers/agent.py app/model.py tests/test_agent_service.py` 通过；完整 `uv run ruff check .` 仍受 `app/tools/base.py` 的 `PIE790` 阻塞。
- Java 专项：`AgentClientImplTest` 2 项、`AiNoteServiceImplAgentTest` 14 项通过。
- 后端回归：`backend` 目录下 `cmd /c mvnw.cmd test`，87 项通过，0 失败、0 错误、0 跳过。
- 运行联调：浏览器 Network 显示 Java 对话接口返回 HTTP 200 和 `text/event-stream`，收到多个 `chunk` 及终止 `done` 事件；消息查询结果显示 assistant 消息 `status=success`。Python 日志同时记录 `POST /internal/v1/agent/runs/stream` 返回 200。

## 暂存的非阻塞优化

- Python SDK 当前 `max_retries=2`；后续可评估流式请求重试与重复计费风险。
- LLM 错误通过 SSE `error` 事件传递，因此流已建立后的 HTTP 状态仍为 200。
- Python 现在限制笔记正文、历史消息及组合提示的字符数；`max_tokens` 仍未配置。
- `<note>` 标签只能标记不可信内容；笔记已移出 `system` 消息并明确要求模型将其视为参考资料，但这仍不是完整的 prompt injection 防护。
- 空白笔记、Base URL 格式校验和反向代理 `X-Accel-Buffering` 仍可继续完善。

以上优化不阻塞 Story 9.2 的迁移、SSE、降级边界和取消验收。

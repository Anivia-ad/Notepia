# Story 9.2 技术设计决策记录

## 2026-09-07

1. 技术文档以 `docs/product-specs/story-9.2-agent-migration-prd.md` 为产品边界，以现有 `docs/architecture/agent-service.md` 和代码事实为实现依据。
2. Java 内部 HTTP Client 选用项目已有的 Spring WebFlux `WebClient`，用于 SSE 流式消费、超时和取消传播。
3. Python 继续使用 FastAPI + Pydantic v2 + uv + pytest，不在 Story 9.2 引入 LangGraph 或真实工具编排。
4. 服务故障隔离选用 Resilience4j CircuitBreaker；熔断只包围 Python Agent 调用，不包围消息持久化。
5. `agent.service.enabled=false` 作为安全默认值和立即回滚开关，Spring AI 保留为关闭 Agent 或首 token 前的安全降级路径。
6. 首个 token 定义为第一个 `chunk.data` 经 `trim()` 后长度大于 0 的片段；空 chunk、空白 chunk、HTTP 200 和 Python done 不锁定实现。
7. 用户消息只保存一次；Java 在 Python done 后保存成功助手消息，再发送对外 done。Agent 失败消息不进入后续记忆。
8. 不改变前端公开 AI API、SSE 事件语义、数据库 schema 和 Story 9.3 工具范围。
9. 技术任务拆为 T1 协议、T2 配置和上下文、T3 Client、T4 业务编排、T5 熔断观测、T6 自动化测试、T7 端到端联调；每个任务设置局部验收门槛。

## 2026-09-28

用户确认跨请求熔断、半开探测和健康检查路由属于 Story 9.3。此决定覆盖 2026-09-07 第 4、9 项中把熔断列入 Story 9.2 的安排；Story 9.2 保留单次请求超时、错误分类和首 token 边界内的降级。

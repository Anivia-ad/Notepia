# Epic 9.3 总览：Agent 工具编排与学习能力扩展

## 1. 规划状态

状态：split

原 Story 9.3 范围过大，现拆分为四个可独立验收的 Story。第一切片 `9.3-A` 已冻结协议并进入 `ready-for-dev`；其余切片保持 `backlog`，按依赖顺序推进。

## 1.1 拆分结果

| Story | 主题 | 状态 | 依赖 |
| --- | --- | --- | --- |
| 9.3-A | 工具协议与 Python 白名单执行 | `ready-for-dev` | Story 9.2 |
| 9.3-B | Java 工具执行边界与权限校验 | `backlog` | 9.3-A |
| 9.3-C | 工具审计、幂等、Prompt 版本与合规闸门 | `backlog` | 9.3-A、9.3-B |
| 9.3-D | Agent 跨请求熔断与健康检查路由 | `backlog` | Story 9.2、9.3-B |

详细验收边界分别记录在：

- `story-9.3a-agent-tool-protocol-and-whitelist.md`
- `story-9.3b-java-tool-execution-boundary.md`
- `story-9.3c-agent-audit-compliance-and-prompt.md`
- `story-9.3d-agent-circuit-breaker-and-health-routing.md`

三个正式学习工具名称固定为 `summarize`、`quiz`、`mindmap`。原有临时名称 `summarize_note`、`generate_quiz`、`generate_mindmap` 不再作为协议名称。

## 2. 要解决的问题

当前 Python Agent 已支持基于笔记上下文的流式问答，但仍是单次模型调用，`allowedTools` 尚未形成实际工具执行链路，跨请求故障也没有独立熔断状态机。

本 Story 要增加总结、测验、思维导图等受控学习能力，同时保持以下既有边界：

- 前端继续使用现有 AI API 和 `chunk`、`done`、`error` SSE 事件，不新增前端工具协议。
- Java 继续负责 JWT 上下文、笔记和会话归属、业务权限、消息持久化以及内容合规。
- Python Agent 不直接访问 MySQL，不复制 JWT 和角色权限逻辑，只负责模型编排和工具白名单校验。
- 非流式最终结果必须经过合规检查；本 Story 不宣称已经解决流式 token 的逐 token 治理。

## 3. 目标架构

一次请求的职责边界如下：

1. Java 在转发用户问题前复用 `ContentComplianceService` 做输入合规检查。
2. Java 根据当前操作派生 `allowedTools`，而不是直接信任前端传入的工具列表。
3. Java 将请求 ID、用户上下文、笔记上下文、最近消息、允许工具列表和 `promptVersion` 发送给 Python。
4. Python 对请求中的工具列表和模型返回的每个工具调用执行双重白名单校验。
5. Python 通过 Java 内部工具回调执行涉及业务数据的工具；Python 不查业务库。
6. Java 对工具调用执行资源权限校验、参数校验、幂等控制、审计记录和业务执行。
7. Python 在工具调用完成后继续有限轮次编排，最终仍输出现有兼容的 `chunk`、`done`、`error` 事件。
8. Java 对完整的非流式最终结果执行合规检查，合规通过后才落库。
9. Java Agent 调用边界增加跨请求熔断器；熔断打开时，只允许首 token 前按配置快速失败或安全降级到 Spring AI。

## 4. 实施切片

### 切片一：基线盘点和协议冻结

盘点并确认 `agent-service/app/routers/agent.py`、`app/model.py`、`AgentRequestFactory`、`AgentClientImpl`、`AiNoteServiceImpl`、`ContentComplianceService` 以及现有未接入的 Python tools 脚手架。

冻结以下内部协议字段：`requestId`、`invocationId`、`userContext`、`noteContext`、`messages`、`question`、`allowedTools`、`promptVersion`。工具调用至少包含工具名、参数、调用状态和错误信息。

验证：协议模型测试覆盖缺失字段、空工具名、未知工具名、非法参数和 UTF-8 内容；普通对话的空 `allowedTools` 行为保持不变。

### 切片二：Python 工具注册表和白名单执行器

新增强类型工具定义、工具注册表和统一执行器。第一批工具名固定为 `summarize`、`quiz`、`mindmap`，具体参数模型分别定义，禁止使用任意工具名或任意参数透传。

模型返回工具调用时，Python 必须再次检查工具名是否属于当前请求的 `allowedTools`；不属于时立即产生 `error`，不向 Java 发起执行请求。

工具编排使用非流式模型工具轮次，最大轮次和单次工具超时均配置化，默认最大 5 轮、单次 10 秒。工具事件不直接暴露给前端，最终回答继续映射为既有 SSE 事件。

验证：Python 测试覆盖允许工具、请求未授权工具、模型越权工具调用、单次超时、最大轮次和普通问答回归。

### 切片三：Java 内部工具执行边界

新增 Java 内部工具回调或等价的统一执行入口，由 Java 完成服务认证、用户上下文校验、笔记归属校验、工具参数校验和实际业务调用。

工具执行不得让 Python 直接访问 MySQL。总结和思维导图复用现有笔记上下文及对应服务能力；测验使用当前笔记内容生成结构化结果，具体业务数据读取仍由 Java 控制。

验证：Java 定向测试覆盖服务认证失败、普通用户资源越权、未知工具、非法参数、有效工具调用和业务异常映射。

### 切片四：幂等和工具审计

新增工具调用审计持久化结构，至少记录 `requestId`、`invocationId`、`userId`、`toolName`、安全序列化参数摘要、`promptVersion`、开始时间、结束时间和最终状态。

涉及写操作的工具必须使用 `requestId` 或 `invocationId` 去重；重复请求不得重复执行业务写入。审计写入与业务结果状态必须有明确事务边界，失败也要留下安全审计状态，不记录完整笔记正文或敏感词。

验证：重复调用测试确认业务只执行一次；成功、超时、拒绝和异常状态均可审计；日志和审计不包含完整正文及具体敏感词。

### 切片五：Prompt 外置和版本化

将 Agent system prompt 从 Python 路由代码中移出到配置资源，建立明确的 `promptVersion`。请求、工具审计和日志统一记录该版本。

Prompt 只描述当前允许的工具协议和基于笔记回答的边界，不授予模型超出 `allowedTools` 的权限。Prompt 变更必须随 Git 版本记录，不通过代码硬编码静默变化。

验证：配置加载测试确认版本和内容来自外部资源；审计记录与请求中的 `promptVersion` 一致。

### 切片六：输入和最终结果合规闸门

在 Java 转发 Agent 前，对用户问题复用现有 `ContentComplianceService.validate()`；命中高风险内容时不调用 Python。

对完整的非流式最终结果在 Java 落库前执行合规检测。命中需要拦截的风险时发送 `error`，不保存违规 assistant 消息。流式 token 逐段治理不纳入本 Story 的完成承诺。

验证：输入命中、输入安全、最终结果命中和最终结果安全四类测试均覆盖，并确认被拦截路径不会产生 Agent 调用或消息落库。

### 切片七：跨请求熔断

在 Java Agent 调用边界增加进程内、线程安全的三态熔断器：`CLOSED`、`OPEN`、`HALF_OPEN`。

阈值、打开后的恢复等待、半开探测并发数、失败类型和打开时行为全部配置化。超时、连接失败、协议错误和服务端错误按配置计入失败；正常业务错误不应误计为 Python 服务故障。

`OPEN` 状态下，在首 token 前按配置快速失败或调用既有 Spring AI fallback；首 token 已发送后禁止切换实现。恢复等待结束后只放行有限探测请求，探测成功关闭熔断器，失败重新打开。

验证：定向测试覆盖连续失败打开、打开状态快速失败、等待后半开、探测成功关闭、探测失败重开、并发限制、首 token 前降级和首 token 后不切换。

### 切片八：端到端回归和文档同步

使用真实登录态和真实笔记完成总结、测验、思维导图及普通问答演示，确认前端无需修改即可继续消费 SSE。

同步更新 `docs/architecture`、`docs/references/api-contracts.md`、数据结构文档和本 Story 的完成记录；如果新增内部接口、权限或 Flyway 表，必须同步记录认证方式、字段和错误行为。

验证：Python 测试、Ruff、Java 定向回归、Java 全量回归，以及至少一次浏览器端真实 AI 对话演示全部通过。

## 5. 明确不做的内容

- 不让前端直接访问 Python Agent。
- 不让 Python 访问 MySQL 或复制 JWT 权限判断。
- 不把工具调用事件暴露为新的前端协议。
- 不在本 Story 中实现流式 token 逐段合规治理。
- 不在本 Story 中引入 LangGraph 等重型编排框架，除非现有工具轮次无法满足验收并另行决策。
- 不改变现有会话历史、消息落库和 `chunk`、`done`、`error` 兼容协议。

## 6. 验收标准

1. `summarize`、`quiz`、`mindmap` 三个工具可按请求白名单受控执行。
2. Python 对请求白名单和模型返回工具调用执行双重校验，未知工具不会执行。
3. Python 工具编排具备配置化最大轮次和单次超时。
4. 业务工具由 Java 完成认证、权限校验、业务执行和结果返回，Python 不直接查库。
5. 工具调用具备幂等控制和审计字段，重复调用不会造成重复写入。
6. Prompt 已外置并带版本号，请求和审计记录该版本。
7. 用户问题转发前经过现有内容合规服务检查。
8. 非流式最终结果在落库前经过内容合规检查；流式治理边界已在文档中明确。
9. 跨请求熔断器具备 `CLOSED`、`OPEN`、`HALF_OPEN` 三态，阈值、恢复等待和半开探测配置化。
10. 熔断打开时可按配置首 token 前快速失败或安全降级，首 token 后不切换实现。
11. 普通 AI 问答、会话历史、消息落库和前端现有 SSE 交互保持兼容。
12. Python 测试、Java 定向测试、Java 全量测试和真实登录问答演示均通过。
13. API、权限、数据结构和架构文档与实现同步。

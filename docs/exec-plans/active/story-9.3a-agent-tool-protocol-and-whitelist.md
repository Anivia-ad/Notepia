# Story 9.3-A：Agent 工具协议与 Python 白名单执行

## 规划状态

状态：review（实现和三层代码审查已完成，等待验收复核）

本 Story 是 Epic 9.3 的第一切片，只处理 Python 侧的纯学习工具协议和受控执行，不新增 Java 业务工具回调、审计持久化或跨请求熔断。

## 目标

在不改变前端 `chunk`、`done`、`error` SSE 契约的前提下，冻结并实现三个学习工具：`summarize`、`quiz`、`mindmap`。Python 必须同时校验 Java 传入的 `allowedTools` 和模型返回的工具调用，禁止未知工具或越权工具进入执行器。

## 边界与约束

- Java 仍然负责用户、笔记和会话权限；Python 只使用 Java 已传入的笔记上下文。
- 本 Story 不让 Python 访问 MySQL、Redis 或其他业务数据源。
- 本 Story 不新增前端工具协议；工具结果继续收敛为现有流式回答事件。
- 工具参数必须使用 Pydantic 或等价的强类型模型校验。
- 工具名称固定为 `summarize`、`quiz`、`mindmap`，不得继续使用临时名称。

## 实施任务

1. 定义版本化工具调用模型：工具名、调用 ID、参数、状态、错误信息和结果。
2. 完善 Python 工具注册表，注册三个正式名称及其参数 Schema。
3. 在请求边界校验 `allowedTools`：去重、拒绝空工具名和未知工具名；空列表保持普通问答行为。
4. 在模型工具调用边界再次校验工具白名单和参数 Schema，越权调用立即返回脱敏 `error`。
5. 实现配置化最大工具轮次和单次工具超时，默认最大 5 轮、单次 10 秒。
6. 将工具结果回填到有限轮次的模型上下文，最终只输出现有 `chunk`、`done`、`error` 事件。

## 验收标准

- Given `allowedTools` 为空，When 发起普通问答，Then 行为与 Story 9.2 保持兼容且不执行工具。
- Given `allowedTools` 包含 `summarize`、`quiz` 或 `mindmap`，When 模型请求对应工具，Then 工具按强类型参数执行并继续有限轮次编排。
- Given 请求包含未知工具名，When Python 校验请求，Then 返回 HTTP 422 或等价协议错误，不调用模型工具执行器。
- Given 模型返回不在 `allowedTools` 中的工具调用，When Python 进行第二次校验，Then 返回 `error`，不执行该工具。
- Given 工具超时或超过最大轮次，When 编排继续执行，Then 在有限时间内返回脱敏 `error`，不进入无限循环。
- Given 普通问答或学习工具成功，When Java 接收结果，Then 前端仍只收到兼容的 `chunk`、`done`、`error` 事件。

## 验证

- Python pytest 覆盖正式工具名、空白和未知白名单、模型越权调用、参数错误、超时、最大轮次和普通问答回归。
- Ruff 检查 `agent-service/app` 和测试目录。
- 使用现有内部请求样例验证 UTF-8 中文笔记内容不会被截断或错误转义。

## 实现与验证结果

- 已实现 `v1` `ToolInvocation`、三个强类型学习工具、后端授权白名单、同批全量预校验、完整结果回填上限、取消与有限轮次；冻结意图和前端 SSE 不变。
- 工具路径共用 30 秒整体请求预算；第五轮仍调用工具时不执行无后续消费机会的批次，不发第六轮。保留请求内 provider 推理字段，拒绝不完整 completion，固定安全错误不触发 Java fallback。
- `mvn -f backend/pom.xml test`：93 项通过；`python -m pytest agent-service/tests -v`：105 项通过；Ruff、compileall 均通过。
- 真实 HTTP + provider 分别调用三个工具并成功续轮；普通问答、未知白名单 422 通过；延迟 provider 场景在 30.13 秒输出安全错误，早于 Java 默认 60 秒期限。
- 审查发现和处置记录在对应 implementation spec；仅累积 provider 上下文容量的未验证风险与既有 Python CI 缺口延后。9.3-B/C/D 未实施。

# Story 9.3-A：Agent 工具协议与 Python 白名单执行

## 规划状态

状态：done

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
- `mvn -f backend/pom.xml test`：93 项通过；`agent-service/.venv/Scripts/python.exe -m pytest agent-service/tests -q`：140 项通过；Ruff、compileall 均通过。
- 真实 HTTP + provider 分别调用三个工具并成功续轮；普通问答、未知白名单 422 通过；延迟 provider 场景在 30.13 秒输出安全错误，早于 Java 默认 60 秒期限。
- 审查发现和处置记录在对应 implementation spec；仅累积 provider 上下文容量的未验证风险与既有 Python CI 缺口延后。9.3-B/C/D 未实施。

## Review 首项修复（2026-10-08）

- 公共工具提取函数现在要求内部 completion 的 `finish_reason=stop`，其他终态复用 `ToolResultError`；三个学习工具不会再把截断或过滤后的合法 JSON 标为成功。
- 新增 24 项回归：12 项覆盖三工具的非法终态拒绝，12 项验证真实工具执行后的安全失败回填、续轮完整上下文及 SSE 不泄露不完整内容。内存恢复基线提取函数后 24 项全部失败；2026-10-08 当时 Python 全量 129 项通过，Ruff 和 compileall 通过。
- 本轮按用户要求只修复第一个 review 问题；测验重复选项与普通问答错误脱敏测试仍待处理，Story 状态保持 `review`。

## Review 修复（2026-10-10）

- 已修复 provider `finish_reason` 与 `tool_calls` 不一致、空续轮成功终态、provider 超时分类、重复测验选项和总结长度上限。
- 已补充普通问答错误脱敏、工具 provider 超时、非法终态、空续轮和重复选项回归测试；Python 全量 140 项、Ruff 通过。
- 已同步 Story、状态页和进度 JSON 中的 Python 验证计数。
### Review Findings

- [x] [Review][Patch] 拒绝 `finish_reason` 与 `tool_calls` 不一致的 provider 响应 [agent-service/app/routers/agent.py:161-168,435-452] — 已在响应边界校验终态与调用列表一致性，非法组合转为安全错误。
- [x] [Review][Patch] 拒绝测验重复选项文本 [agent-service/app/model.py:68-92] — 已在规范化选项后校验 A/B/C/D 文本唯一性，并补充重复选项回归。
- [x] [Review][Patch] 保留工具 provider 超时的固定超时错误 [agent-service/app/tools/base.py:92-114; agent-service/app/routers/agent.py:357-365] — 已将 `APITimeoutError` 映射为 `Tool execution timed out`，并补充 provider 超时回归。
- [x] [Review][Patch] 强制总结结果的 200 字上限 [agent-service/app/model.py:54-65] — `SummaryResult` 已增加 `max_length=200`，超长结果拒绝成功回填。
- [x] [Review][Patch] 统一 Python 验证计数与验收记录 [docs/exec-plans/active/story-9.3a-agent-tool-protocol-and-whitelist.md:49,56; docs/STATUS.md:40,62; docs/progress/status.json] — 已统一为 Python 140 项通过。
- [x] [Review][Patch] 工具失败后的空续轮不得输出成功终态 [agent-service/app/routers/agent.py:163-173] — 空白最终内容现在回填固定安全错误。
- [x] [Review][Patch] 补充普通问答错误脱敏回归 [agent-service/tests/test_agent_service.py:154-177] — 已覆盖普通问答 provider 异常、超时和 `APIError`，并断言私密错误文本不出现在 SSE。
- [x] [Review][Defer] 累积工具转录缺少整体上下文预算 [agent-service/app/routers/agent.py:381-421] — deferred：该风险已在现有延期记录中登记；需要结合实际 provider 上下文上限和合法多轮/批次输入再决定截断或拒绝策略。
- [x] [Review][Defer] 学习工具结果的 Markmap 结构校验不足 [agent-service/app/model.py:99-110] — deferred：Story 只冻结非空强类型结果，标题层级和 Markdown 语法的正式可接受子集尚未定义，需在后续产品/合规约束中明确。
- [x] [Review][Defer] provider 工具输出可能形成间接提示注入 [agent-service/app/routers/agent.py:401-420] — deferred：属于工具结果可信边界与合规闸门，按 Story 9.3-C 处理，不在本切片扩展。
- [x] [Review][Defer] 真实 provider / HTTP 验收证据未随变更入库 [agent-service/tests/test_agent_service.py:747-822; docs/STATUS.md:62] — deferred：当前测试仅证明 `MockTransport` 与 `ASGITransport` 联调；需补充可复核的真实 provider 脱敏日志或命令输出。
- [x] [Review][Defer] 工具批次与调用载荷缺少上限 [agent-service/app/routers/agent.py:260-316; agent-service/app/model.py:167-184] — deferred：当前没有正式的批次、调用 ID、参数字符串和 `allowedTools` 数量上限；需结合内部 provider 响应上限定义统一资源预算。
- [x] [Review][Defer] 工具 provider 完整输出缺少生成期 token 上限 [agent-service/app/tools/learning/summarize.py:35-57; agent-service/app/tools/learning/quiz.py:35-59; agent-service/app/tools/learning/mindmap.py:35-57] — deferred：当前仅在完整响应后检查序列化字符数；需结合 provider 能力和结果契约确定配置化 token 上限。

### Rejected

- [Review][Rejected] 测试 `client` fixture 被删除 — false：`agent-service/tests/test_agent_service.py:30-33` 仍定义 `client` fixture，当前项目环境实际 140 项 Python 测试全部通过。
- [Review][Rejected] 测试环境变量覆盖导致本地验证不可用 — low：测试夹具明确使用固定的 `provider.invalid` 和测试 token 以隔离真实 `.env`，未造成产品运行时问题；引入作用域 monkeypatch 的收益不足以抵消额外复杂度。
- [Review][Rejected] 空输入或不可解码输入导致审查跳过 — false：该审查层未提供可定位到本 Story 代码的有效缺陷。

## 2026-11-02 审查收口验收通过

1. Python 工具与 Agent 路由定向测试（`test_tools.py`、`test_agent_service.py`）172 项测试全部通过，覆盖双重白名单拦截、参数强类型校验、非法终态拒绝、重复测验选项拒绝、总结 200 字上限及脱敏错误输出。
2. 延期项（如整体上下文预算、间接提示词注入合规闸门）确认已纳入后续 Story 9.3-C 与 9.3-D 范围，不阻塞当前切片。
3. Story 9.3-A 正式收口标记为 done。

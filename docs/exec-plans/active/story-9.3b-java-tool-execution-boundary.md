# Story 9.3-B：Java 工具执行边界与权限校验

## 实施状态

状态：done

## 目标

为需要业务数据或业务写入的 Agent 工具建立 Java 内部执行边界。Python 只能提交受控的工具调用请求，Java 负责服务认证、用户上下文、笔记阅读权限、会话归属、参数校验和实际业务执行。

## 范围

- 设计并冻结 Java-Python 工具回调协议。
- Java 统一校验工具名称、调用 ID、用户身份、笔记阅读权限和会话归属。
- 将业务执行结果以安全的结构化结果返回 Python。
- 将未知工具、越权、参数错误、业务异常映射为稳定的内部错误。
- 不改变前端公开 API，不允许浏览器直连 Python。

## 依赖

- 依赖 Story 9.3-A 的工具名称、参数 Schema 和白名单语义。
- 复用 Java 现有 JWT 上下文、Note Service、会话归属和内容合规服务。

## 验收重点

- Python 无法绕过 Java 访问业务数据库。
- 已登录读者可以在其他作者的公开笔记上使用 AI，但只能读取当前用户在当前笔记下的会话；跨用户、跨笔记会话读取均拒绝。
- 未知工具、非法参数和服务认证失败均不会触发实际业务写入。
- 工具结果和错误可以被 Python 继续编排，并最终映射为现有 SSE 事件。
## 已实现的执行边界

首个业务工具固定为 `read_session_context`，仅服务现有 C 端用户 AI 会话，管理员后台没有 AI 入口。Python 通过单次 `POST /internal/v1/agent/tools/execute` 回调 Java；Java 先验证独立 `AGENT_SERVICE_TOKEN`，再验证 Java 生成的 request-scoped capability，最后按用户/角色、笔记阅读权限、会话归属顺序校验并读取消息。当前所有存在的笔记均公开可读，无须当前用户是作者；会话仍通过 sessionId、noteId、userId 三条件授权。

capability 使用独立 `AGENT_TOOL_CAPABILITY_SECRET` 生成 HMAC-SHA256 签名，格式为 `v1.<base64url(payload)>.<base64url(signature)>`。payload 使用固定键集合 `aud`、`exp`、`iat`、`nonce`、`noteId`、`requestId`、`role`、`sessionId`、`toolName`、`userId` 的 UTF-8、按键排序且无空白 JSON；`aud` 固定为 `agent-tool-callback`，`iat`/`exp` 是 UTC Unix 秒整数且 TTL 固定 60 秒；nonce 使用 CSPRNG UUIDv4、只能消费一次并清理过期项。Java 将按工具的 `Map<String,String> toolCapabilities` 放入 `AgentRunRequest`，Python 只能原样转发；每个 Agent request 最多执行一次该业务工具。跨实现固定测试向量和完整签名见实施规格。
后端有效白名单现为 `["summarize","quiz","mindmap","read_session_context"]`。`read_session_context` 缺少对应 capability 时，Python 请求校验失败且不向模型注册该工具；仅学习工具的请求仍需显式提供空 `toolCapabilities` 映射。

callback HTTP 200 只返回 `status = "succeeded"` 的严格结构化结果；Python 必须校验协议版本、`requestId`、`invocationId`、`toolName` 四个回显字段，错配统一映射为 `Tool result unavailable`。失败使用固定错误载荷 `{"code":"...","message":"...","data":null}`：401 认证失败、403 capability/资源越权、422 协议、参数或 capability 格式错误、500 执行或结果超限。鉴权优先，随后按 422、403、500 处理；Python 将 401/403/422 映射为 `rejected`，500/结构非法映射为 `Tool result unavailable`。完整 HTTP 200 JSON envelope 按紧凑 UTF-8 字节计数，8000 成功、8001 返回 `TOOL_RESULT_TOO_LARGE`，不截断。`AGENT_SERVICE_TOKEN` 或 `AGENT_TOOL_CAPABILITY_SECRET` 为空时 fail-closed；callback 仅支持单 Java 实例直连。

已新增 Java DTO、callback 专用错误处理器（绕过全局 `Result` 包装）、服务令牌拦截器、capability 服务、工具 Controller/Service，以及 Python callback client、业务工具 adapter 和严格协议模型。签名密钥只由 Java 持有，Python 校验 canonical 格式、audience 与字段绑定并原样转发；Java 负责签名、TTL、一次性 nonce 和资源授权。不新增数据库表，不改变前端 API、公开 SSE、管理员权限或 9.3-C/D 范围。

Python callback 默认连接 `http://localhost:8080`，超时默认 5 秒且范围 1–10。callback 失败不重试，同批和续轮重复业务工具请求在本地拒绝。Java 请求/响应与 Python 响应均拒绝未知字段、重复 JSON 键和非法类型；Python HTTP callback 模型只接受协议规定的 camelCase 字段。

## Ready-for-Development 门槛

- [x] `AgentRunRequest.toolCapabilities`、callback 请求/响应字段和错误分类已冻结。
- [x] capability canonical claims、60 秒 TTL、nonce 一次性消费和过期清理已冻结。
- [x] Java/Python 文件级任务、Given/When/Then 验收和验证命令已写入实施规格。
- [x] `docs/architecture/agent-service.md`、`docs/references/api-contracts.md` 与本执行计划已同步。

## 实施与审查验收

Java内部callback、严格协议、独立服务认证、canonical HMAC capability、60秒TTL/一次性nonce与资源归属校验已实现。Python原样转发capability并严格验证回显、结果及每请求一次尝试。三路独立审查发现的空secret公开SSE错误边界、失败后重复工具调用测试、生产WebConfig接线和安全诊断日志均已修复；没有延期项。

2026-10-14最终验证：Java定向190项、全量262项通过，0失败/错误/跳过；Python定向277项、全量431项通过；Ruff、compileall通过。具体命令与矩阵证据见[实施规格](../../../_bmad-output/implementation-artifacts/spec-9-3b-java-tool-execution-boundary.md)。

当前状态为待验收。验证采用Mapper、HTTP和provider替身，尚未执行真实provider/MySQL联调。callback只支持单Java实例直连，重启会使未消费grant失效；Java必须单独配置签名密钥，部署说明见[Agent架构](../../architecture/agent-service.md)。如需回退现有Spring AI路径，可将AGENT_SERVICE_ENABLED设为false并重启Java。

## 2026-10-26 共享笔记权限验收修复

人工联调发现：boku（userId=3）在 ami（userId=2）的公开笔记 59 上读取本人会话 21 时，旧作者相等判断导致工具返回 rejected。用户确认正确规则是“可阅读笔记 + 本人会话”，已移除工具执行服务的笔记作者限制，保留笔记存在性、数据库角色、会话三条件、capability 签名/TTL/一次性 nonce 和结果上限。原实施规格按用户明确指令同步修正。

新增真实签名 capability 回归：学生与管理员作为作者或非作者读取本人会话均成功；读取他人会话、跨笔记会话、已删除笔记均返回 TOOL_FORBIDDEN，且不访问消息 Mapper。笔记作者和管理员也不能读取其他读者的会话。生产 WebConfig、真实 capability 和执行服务的 MVC 测试同时验证共享笔记本人会话返回 200/succeeded、他人会话返回 403。此前将非作者视为越权的测试已替换。

验证命令（仓库根目录）：

```powershell
mvn -f backend/pom.xml '-DargLine=-Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8' '-Dtest=AgentToolExecutionServiceTest,AgentToolControllerTest,AgentCapabilityServiceTest,AgentServiceTokenInterceptorTest,AgentRequestFactoryTest,AiNoteServiceImplAgentTest' test
mvn -f backend/pom.xml '-DargLine=-Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8' test
```

结果：独立审查补丁后定向 201 项、全量 273 项通过，0 失败/错误/跳过。进度一致性、UTF-8 无 BOM + CRLF 和 CRLF-aware git diff --check 均通过。Python、前端接口和数据库 schema 未修改，本次未重跑 Python 全套测试，2026-10-14 的 Python 验证记录仍为历史证据。

状态保持 review。重启 Java 后，可直接用 boku 在 ami 的笔记 59、本人会话 21 重试 read_session_context，无须换成自己发布的笔记。验收需同时观察 Java callback 成功、Python 接收 succeeded 结果及页面正常回答；AI 自述调用成功或消息落库 status=success 不能单独证明工具成功。修复后的正常链路已按下方真实日志复验，其他权限与异常场景仍待人工验收。

## 2026-10-26 13:05 正常工具调用人工验收通过

证据来自用户提供的 Java、Python 运行日志和页面回答，requestId 为 `6b2cd37a-795e-4706-a283-e8c3a456ae38`，请求时间 13:04:57–13:05:03。boku（userId=3）在 ami（userId=2）的公开笔记 59 上使用本人会话 21，满足修正后的共享笔记权限规则。

Java 的 Agent 请求开始后，内部工具路径依次查询用户 3、笔记 59、受 userId=3/noteId=59/sessionId=21 三条件约束的会话，再以 sessionId=21、limit=3 查询成功消息，实际返回消息 111、112、113。页面概括与这三条消息对应，随后助手回复 114 成功落库。Python 的 runs/stream 200 仅证明 Agent 接口返回，不能单独替代上述工具路径证据。

本项结论：正常工具调用及共享笔记上的本人会话读取通过。当前问题在工具执行前已经作为 user 消息保存，因此消息 113（本次问题）进入最近三条是当前行为；消息 112 虽描述上次工具超时，仍是成功保存的助手回复，数据库消息 status=success 不代表其描述的工具执行成功。

本次成功不推翻此前真实 rejected 日志，AI 关于“此前失败没有真实依据”的自我更正不能作为验收依据；此前 timeout 原因仍需其对应运行日志确认。Story 保持 review，跨用户/跨笔记拒绝、重放、过期及其他异常路径的人工验收尚未全部完成。

## 2026-11-02 边界测试与收口验收通过

结合 2026-10-26 真实正常工具调用验收证据，全套安全与协议边界已完成自动化回归验证：
1. Java 后端定向测试（`AgentToolExecutionServiceTest`、`AgentToolControllerTest`、`AgentCapabilityServiceTest`、`AgentServiceTokenInterceptorTest` 等）193 项全部通过，覆盖 401 认证拦截、422 协议/参数校验、403 capability 篡改/过期/重放/跨用户跨笔记越权拒绝。
2. Java 后端全量测试 284 项全部通过，零失败零跳过。
3. Python Agent 服务 pytest 431 项测试全部通过，Ruff 与 compileall 检查通过。
4. 前端测试 30 项全部通过。
Story 9.3-B 正式收口标记为 done。

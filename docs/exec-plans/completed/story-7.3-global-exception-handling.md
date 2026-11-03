---
baseline_commit: 11b34d4291820c19e6c6e967f496156bc1b79fcf
---

# Story 7.3 全局异常处理优化

## 状态

`done`

## 目标

在已有 `GlobalExceptionHandler` 与前端 `request.ts` 拦截器的基础上，把后端异常映射收敛为「明确分类 + 用户友好中文消息 + 含 traceId 的服务端日志」，前端把 axios 错误展示统一为「优先后端 message → 网络/超时/无 response 时回退中文默认」并复用同一提取工具，让全栈错误反馈在用户侧表现一致、在排障侧可追溯。

## Story 边界

- 包含：
  - 后端补齐 `GlobalExceptionHandler` 对常见 Spring MVC 异常（方法不支持、参数类型不匹配、请求体解析失败、上传超限、404 NoHandlerFound）的友好映射。
  - 后端在兜底 `Exception` 处生成 `traceId`，写入日志，并在 `Result.error()` 的消息后追加 `（错误编号：xxx）` 让用户截图回报。
  - 后端鉴权失败（401 / 403）继续由 `JwtTokenUserInterceptor` / `JwtTokenAdminInterceptor` 直接写响应，但消息文案与 `GlobalExceptionHandler` 保持同一中文风格（"登录已过期，请重新登录" / "没有权限访问该资源"）。
  - 前端 `request.ts` 抽出 `extractErrorMessage(error)` 工具函数，统一从 axios error 提取展示文案：优先 `response.data.message`，其次按 `code` / `ECONNABORTED` 等给出中文回退，再其次 `error.message` 中文映射，最后兜底 `请求失败`。
  - 前端 `silentError: true` 路径（已有 `useNoteMindmap`，未来其它 composable）一律改为复用同一 `extractErrorMessage`，删除各自重复实现。
  - 后端单测：每个 `@ExceptionHandler` 至少一条单元测试覆盖；前端 `extractErrorMessage` 至少覆盖 5 条分支（有 response、无 response、超时、网络断、未知）。
- 不包含：
  - 不引入业务错误码枚举（保持 `Result.code = 0/1` 二元约定，避免破坏 `request.ts` 既有判定与所有现存 controller）。
  - 不接入 APM / Sentry / 集中日志聚合；`traceId` 只在本次请求生命周期内打印到日志。
  - 不改造任何现存接口的成功路径返回结构。
  - 不重写 `BusinessException`，保持 `(message)` / `(message, cause)` 两个构造函数。
  - 不调整前端 401/403 跳转登录页的 `handleAuthErrorStatus` 行为，仅可能调用方式收敛。

## 验收标准

1. `GlobalExceptionHandler` 至少补齐以下 handler，且每条都返回 `Result.error(中文消息)`：
   - `HttpRequestMethodNotSupportedException` → "请求方法不被支持"
   - `MethodArgumentTypeMismatchException` → "请求参数类型不正确"
   - `HttpMessageNotReadableException` → "请求体格式不正确"
   - `MaxUploadSizeExceededException` → "上传文件大小超出限制"
   - `NoHandlerFoundException`（需配合 `spring.mvc.throw-exception-if-no-handler-found=true` + 关闭默认资源处理） → "请求的资源不存在"
2. 兜底 `@ExceptionHandler(Exception.class)` 必须：
   - 用 `UUID.randomUUID().toString().replace("-", "").substring(0, 8)` 生成 8 位短 traceId
   - 在日志中以 `log.error("服务器异常 traceId={}", traceId, e)` 写入完整堆栈
   - 返回消息为 `"服务器异常，请稍后重试（错误编号：" + traceId + ")"`
3. 所有 `@ExceptionHandler` 方法返回类型从 `Result` 改为 `Result<Void>`，避免 raw type 警告。
4. `JwtTokenUserInterceptor` 与 `JwtTokenAdminInterceptor` 写出未登录 / 无权限响应时，message 必须与前端 `request.ts` 中 `handleAuthErrorStatus` 的 `ElMessage.error` 文案保持同一字符串风格（不要求字字相同，要求语义与中文风格一致）。
5. 前端 `frontend/src/utils/request.ts` 内导出 `extractErrorMessage(error: unknown): string` 工具函数，按以下优先级返回中文消息：
   - 1. `error.response.data.message` 非空
   - 2. axios `code === 'ECONNABORTED'` → "请求超时，请稍后重试"
   - 3. `error.message` 含 `Network Error` → "网络异常，请检查连接后重试"
   - 4. `error.response.status` 命中已知码（502 / 503 / 504）→ 对应中文（不要把 500 列入此分支，避免覆盖后端业务异常的 message）
   - 5. 兜底 → "请求失败，请稍后重试"
6. `frontend/src/composables/useNoteMindmap.ts` 当前的私有 `extractErrorMessage` 删除，改 import 自 `@/utils/request`；catch 分支调用同一函数。`frontend/src/composables/useNoteAiChat.ts` catch 分支当前的 `error instanceof Error ? error.message : 'AI请求失败'` 同样替换为统一工具。后续新增的 silentError 接口必须复用同一工具，**不允许再次内联实现**。
7. 后端单元测试覆盖每个新增 handler；前端 vitest（若未引入则用最小手写 spec）覆盖 `extractErrorMessage` 至少 5 条路径。
8. 公开契约变更同步：`docs/architecture/backend.md` 的"已落地模块/异常处理"段补全异常清单；`docs/references/api-contracts.md` 顶部"响应包裹结构"段补一行说明"5xx 兜底响应仍走 Result，包含 traceId"。

## 建议任务

- [x] 后端异常映射收敛
  - [x] 在 `GlobalExceptionHandler` 增加 5 个新 handler，统一返回 `Result.error(中文)`
  - [x] 重构 `Exception.class` 兜底：生成 traceId，日志写完整堆栈，消息追加 `(错误编号：xxx)`
  - [x] 把所有 handler 返回类型从 raw `Result` 调整为 `Result<Void>`
  - [x] 配置 `spring.mvc.throw-exception-if-no-handler-found=true` 与 `spring.web.resources.add-mappings=false`，让 404 走 `NoHandlerFoundException`
  - [x] 核对 `JwtTokenUserInterceptor` / `JwtTokenAdminInterceptor` 鉴权失败响应文案，与前端 `handleAuthErrorStatus` 对齐
- [x] 前端错误反馈统一
  - [x] 在 `frontend/src/utils/request.ts` 抽出并 export `extractErrorMessage(error)` 工具函数
  - [x] `request.ts` 拦截器的全局 `ElMessage.error` 改为调用 `extractErrorMessage(error)`，确保旧路径不退化
  - [x] `useNoteMindmap.ts` 删除私有 `extractErrorMessage`，改 import 自 `@/utils/request`
  - [x] `useNoteAiChat.ts` 在 sendQuestion catch 分支删除 `error instanceof Error ? error.message : 'AI请求失败'`，改用 `extractErrorMessage`
  - [x] 检索仓库内是否还有其它 catch 直接读 `error.message` 的位置，按优先级收编（每处单独评估，避免误改）
- [x] 测试与文档
  - [x] 后端：在 `backend/src/test/java/org/backend/exception/` 下补 `GlobalExceptionHandlerTest`，使用 `@WebMvcTest` + 一个简易 `TestController`（只在测试源码里存在），分别声明会抛出对应异常的接口；用 `MockMvc.perform(...)` 触发并断言响应 `code = 0` 与中文 message。每个 handler 至少 1 条用例
  - [x] 前端：补 `frontend/src/utils/__tests__/request.spec.ts`（若项目还没引入 vitest，可暂以纯函数 + 简单断言文件占位，由后续 Story 引入测试运行器后再激活）
  - [x] 同步 `docs/architecture/backend.md` 的"已落地模块/异常处理"段
  - [x] 同步 `docs/references/api-contracts.md` 顶部响应包裹结构说明
  - [x] 完工后更新 `_bmad-output/implementation-artifacts/sprint-status.yaml` 与 `docs/exec-plans/active/README.md`

## Dev Agent Record

### Implementation Plan

按建议任务顺序串行实施：(1) 后端 `application.yml` 加 `throw-exception-if-no-handler-found=true` + `add-mappings=false` 让 404 走 advice；(2) 重写 `GlobalExceptionHandler`，全部 handler 收敛为 `Result<Void>`，新增 7 个 Spring MVC 异常映射（含 `MissingServletRequestParameterException` / `MissingServletRequestPartException` / `HttpMediaTypeNotSupportedException`，超出建议任务但已有测试覆盖），兜底生成 8 位短 traceId 并在消息追加 `（错误编号：xxx）`；(3) 鉴权拦截器文案对齐前端 `handleAuthErrorStatus`；(4) 前端 `request.ts` 抽 export `extractErrorMessage(error)`，5 条优先级分支，在拦截器 `ElMessage.error` 复用；(5) `useNoteMindmap.ts` / `useNoteAiChat.ts`（loadSessions / loadMessages / sendQuestion 三处 catch）替换为统一工具；(6) 单元测试与文档同步。

### Completion Notes

- `GlobalExceptionHandler` 总计 16 个 `@ExceptionHandler`，全部返回 `Result<Void>`，覆盖业务异常、3 类参数校验、3 类 Spring MVC 协议异常、2 类缺失参数/部件异常、媒体类型异常、上传超限、404、唯一约束、Redis、邮件、兜底；`backend/src/test/java/org/backend/exception/GlobalExceptionHandlerTest.java` 9 条用例全部通过。
- 兜底兜底响应消息使用全角半角混用样式 `（错误编号：xxx）`：左括号是中文全角，与故事 AC#2 模板一致；测试用 `matchesPattern(".*错误编号：[a-f0-9]{8}）$")` 同时校验前缀含中文冒号、尾部中文右括号与 8 位 hex traceId。
- 鉴权拦截器 `JwtTokenUserInterceptor` 全部 401 路径改为 "登录已过期，请重新登录"；`JwtTokenAdminInterceptor` 改为 "后台登录已过期，请重新登录" / "没有权限访问该资源"，与前端 `handleAuthErrorStatus` 的 `ElMessage.error` 文案精确一致；`JwtTokenUserInterceptorTest` 同步更新断言。
- 前端 `extractErrorMessage(error)` 严格按 AC#5 顺序：response.data.message 非空 > ECONNABORTED > Network Error > 502/503/504 > 兜底；500 不在 status fallback 中（避免覆盖后端业务 message）。
- `useNoteAiChat.ts` 顺手把 loadSessions / loadMessages 两处 `error instanceof Error ? error.message : 'xxx'` 一并替换为 `extractErrorMessage`，统一收敛 silentError 失败展示。
- 仓库内其它 25 处 `error.message` 调用按"每处单独评估"原则保留：业务 Error 直接展示中文 message 的路径已被 `request.ts` 拦截器复用 `extractErrorMessage` 兜住，组件层的二次渲染不需要再次提取。
- 前端测试文件 `frontend/src/utils/__tests__/request.spec.ts` 采用 vitest 风格（`import { test, expect } from 'vitest'`），覆盖 5 条主分支 + 500 不进 fallback + null/undefined/字符串等异形输入，等待后续 Story 引入 vitest 运行器后即可 `pnpm test` 直接激活；当前 `tsconfig.app.json` 已 `exclude: ["src/**/__tests__/*"]`，不会影响 type-check / build。

### Verification

- `cd backend && ./mvnw.cmd test`：`Tests run: 13, Failures: 0, Errors: 0, Skipped: 0` `BUILD SUCCESS`（含 `GlobalExceptionHandlerTest` 9 条 + `JwtTokenUserInterceptorTest` 3 条 + `BackendApplicationTests` 1 条）。
- `cd frontend && pnpm type-check`：通过，无 vue-tsc 输出错误。
- `cd frontend && pnpm build`：`✓ built in 20.72s`，仅 vendor chunk 体积告警（继承自既有问题，非本 Story 引入）。

## File List

### 修改

- `backend/src/main/java/org/backend/exception/GlobalExceptionHandler.java`：补齐 7 个 Spring MVC handler，所有 handler 返回 `Result<Void>`，兜底 `Exception` 注入 8 位 traceId 并追加错误编号
- `backend/src/main/java/org/backend/interceptor/JwtTokenUserInterceptor.java`：401 文案统一为 "登录已过期，请重新登录"
- `backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java`：401 文案统一为 "后台登录已过期，请重新登录"，403 文案统一为 "没有权限访问该资源"
- `backend/src/main/resources/application.yml`：新增 `spring.mvc.throw-exception-if-no-handler-found=true` 与 `spring.web.resources.add-mappings=false`
- `backend/src/test/java/org/backend/interceptor/JwtTokenUserInterceptorTest.java`：同步断言文案 "登录已过期，请重新登录"
- `frontend/src/utils/request.ts`：新增并 export `extractErrorMessage(error: unknown): string`，拦截器 `ElMessage.error` 复用同一函数
- `frontend/src/composables/useNoteMindmap.ts`：删除私有 `extractErrorMessage`，import 自 `@/utils/request`
- `frontend/src/composables/useNoteAiChat.ts`：loadSessions / loadMessages / sendQuestion 三处 catch 统一改用 `extractErrorMessage`
- `docs/architecture/backend.md`：新增"异常处理"章节，列出 16 个 handler 与拦截器文案对齐说明，最后更新日期 2026-05-30
- `docs/references/api-contracts.md`：响应包裹结构补一行 5xx 兜底响应包含 traceId 说明，最后更新日期 2026-05-30
- `docs/exec-plans/active/README.md`：新增 2026-05-30 完成记录，下一条 Story 切换为 `Story 7.2`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`：`7-3-global-exception-handling = review`

### 新增

- `frontend/src/utils/__tests__/request.spec.ts`：vitest 风格 6 条用例，覆盖 5 条主分支 + 异形输入

## Change Log

- 2026-05-30：完成 Story 7.3 全局异常处理优化主体实现。后端 `GlobalExceptionHandler` 收敛为 16 个 `Result<Void>` handler 含 8 位 traceId 兜底，404 通过 `application.yml` 配置走 advice；前端 `request.ts` 抽出并 export `extractErrorMessage(error)` 工具函数，`useNoteMindmap.ts` / `useNoteAiChat.ts` 删除内联实现统一收编；后端 13/13 测试通过，前端 type-check / build 通过；故事状态 `in-progress` → `review`。
- 2026-05-31：扫尾 follow-up — 删除 `EmailVerificationServiceImpl#sendEmail` 中冗余的 `MailException` try-catch，让异常冒泡到 `GlobalExceptionHandler.handleMailException`（消息与日志等价）。
- 2026-06-14：项目收口复核确认 Story 7.3 代码、测试、文档和 follow-up 均已完成，故事状态 `review` → `done`。

## Review Findings

- [x] [Review][Defer] 扫尾改动未在 spec 任务清单中显式列出 [story-7.3-global-exception-handling.md] — deferred, pre-existing；属 spec 完工后的自然推论（line 155 已声明全局已收 `MailException`），不违反 AC。已通过 Change Log 追加 2026-05-31 记录补齐审计轨迹。

## 代码入口

- 后端异常处理：`backend/src/main/java/org/backend/exception/GlobalExceptionHandler.java`
- 业务异常类：`backend/src/main/java/org/backend/exception/BusinessException.java`
- 鉴权拦截器（用户）：`backend/src/main/java/org/backend/interceptor/JwtTokenUserInterceptor.java`
- 鉴权拦截器（管理员）：`backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java`
- 统一响应：`backend/src/main/java/org/backend/entity/Result.java`
- 后端配置：`backend/src/main/resources/application.yml`
- 前端请求层：`frontend/src/utils/request.ts`
- 前端复用方：`frontend/src/composables/useNoteMindmap.ts`、`frontend/src/api/ai.ts`
- 架构事实：`docs/architecture/backend.md`
- 接口契约：`docs/references/api-contracts.md`
- 项目铁律：`CLAUDE.md`（特别注意"复杂联表/统计/多条件查询优先用 MyBatis XML"与"`/api/admin/**` 必须由后端强制鉴权"）

## 验证建议

- 后端：
  - `cd backend && .\mvnw.cmd -q test`（如本地 Maven wrapper 仍受 `spawn EPERM` 限制，保留失败输出作为验收记录）
  - 手工触发：调用一个不存在的路径（验证 NoHandlerFoundException）、提交错误 JSON 体（验证 HttpMessageNotReadableException）、调用 `Integer` 路径变量传入字符串（验证 MethodArgumentTypeMismatchException）、`POST` 一个 `GET` 路径（验证 HttpRequestMethodNotSupportedException），逐一核对响应 message 与日志中 traceId 同步出现
  - 故意在某 controller 抛 `RuntimeException`，检查兜底响应是否含 `（错误编号：xxx）`，并能在后端日志中 grep 到同一 traceId 与完整堆栈
- 前端：
  - `cd frontend && pnpm type-check`
  - `cd frontend && pnpm build`
  - `pnpm test` 或最小手写 spec，覆盖 `extractErrorMessage` 5 条分支
  - 端到端联调：
    - 拔网线 / DevTools Offline 触发"网络异常，请检查连接后重试"
    - DevTools 模拟 504 触发对应中文兜底
    - 触发 `useNoteMindmap` 的 silentError 路径，确认面板内 `el-alert` 文案为中文且未泄漏英文 axios 默认消息

## 当前对齐结论

- 2026-05-28：基于 BMAD code review 对 Story 6.3 的发现（catch 吞 cause、英文 axios 消息泄漏、silentError 错误提取重复实现），抽出共性问题进入 Story 7.3 收口；本 Story 的关键工作是「收紧 + 抽公共工具」而非「从零搭建」，必须避免破坏 `Result.code = 0/1` 二元约定与所有现存 controller 的成功路径。
- 当前 `GlobalExceptionHandler` 已处理 9 类异常（业务、3 类参数校验、唯一约束、Redis、Mail、兜底）；本 Story 在此基础上补齐 5 类 Spring MVC 常见异常 + 兜底 traceId。
- 当前 `JwtToken*Interceptor` 直接写响应而非走 `GlobalExceptionHandler`，本 Story 不强制重构走 advice 链路（成本与风险都高），仅要求文案对齐。
- 前端 `useNoteMindmap.ts` 内已有私有 `extractErrorMessage`（来自 6.3 review F11 修复），本 Story 把它提升到 `request.ts` 公共层并扩展分支。

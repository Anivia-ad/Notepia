# Story 7.3 全局异常处理优化

## 状态

`ready-for-dev`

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

- [ ] 后端异常映射收敛
  - [ ] 在 `GlobalExceptionHandler` 增加 5 个新 handler，统一返回 `Result.error(中文)`
  - [ ] 重构 `Exception.class` 兜底：生成 traceId，日志写完整堆栈，消息追加 `(错误编号：xxx)`
  - [ ] 把所有 handler 返回类型从 raw `Result` 调整为 `Result<Void>`
  - [ ] 配置 `spring.mvc.throw-exception-if-no-handler-found=true` 与 `spring.web.resources.add-mappings=false`，让 404 走 `NoHandlerFoundException`
  - [ ] 核对 `JwtTokenUserInterceptor` / `JwtTokenAdminInterceptor` 鉴权失败响应文案，与前端 `handleAuthErrorStatus` 对齐
- [ ] 前端错误反馈统一
  - [ ] 在 `frontend/src/utils/request.ts` 抽出并 export `extractErrorMessage(error)` 工具函数
  - [ ] `request.ts` 拦截器的全局 `ElMessage.error` 改为调用 `extractErrorMessage(error)`，确保旧路径不退化
  - [ ] `useNoteMindmap.ts` 删除私有 `extractErrorMessage`，改 import 自 `@/utils/request`
  - [ ] `useNoteAiChat.ts` 在 sendQuestion catch 分支删除 `error instanceof Error ? error.message : 'AI请求失败'`，改用 `extractErrorMessage`
  - [ ] 检索仓库内是否还有其它 catch 直接读 `error.message` 的位置，按优先级收编（每处单独评估，避免误改）
- [ ] 测试与文档
  - [ ] 后端：在 `backend/src/test/java/org/backend/exception/` 下补 `GlobalExceptionHandlerTest`，使用 `@WebMvcTest` + 一个简易 `TestController`（只在测试源码里存在），分别声明会抛出对应异常的接口；用 `MockMvc.perform(...)` 触发并断言响应 `code = 0` 与中文 message。每个 handler 至少 1 条用例
  - [ ] 前端：补 `frontend/src/utils/__tests__/request.spec.ts`（若项目还没引入 vitest，可暂以纯函数 + 简单断言文件占位，由后续 Story 引入测试运行器后再激活）
  - [ ] 同步 `docs/architecture/backend.md` 的"已落地模块/异常处理"段
  - [ ] 同步 `docs/references/api-contracts.md` 顶部响应包裹结构说明
  - [ ] 完工后更新 `_bmad-output/implementation-artifacts/sprint-status.yaml` 与 `docs/exec-plans/active/README.md`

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

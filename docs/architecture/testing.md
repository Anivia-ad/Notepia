# 测试基建

> 当前实现事实摘要，按 CLAUDE.md「architecture 区职责」维护。范围限于已落地能力，未启用工具不在此文件登记。
> 编写规范、选型理由、联调与 ApiFox 流程见 `docs/references/testing-strategy.md`。

## Vitest（前端测试运行器）

- **定位**：本项目前端单元测试的执行框架，与现有 Vite 构建链共用 transform 管线，不引入额外 babel / jest 配置。
- **版本**：`vitest@^3.2.0`，`jsdom@^25.0.0`（声明在 `frontend/package.json` devDependencies）。
- **配置文件**：`frontend/vitest.config.ts`，通过 `mergeConfig` 复用 `vite.config.ts`（路径别名 `@/`、Vue 插件等）。
  - 测试环境 = `jsdom`：因为 `frontend/src/utils/request.ts` 顶层 import 了 `vue-router`，`createWebHistory` 需要 `window`，否则 spec 启动即崩。
  - `include = src/**/__tests__/**/*.{spec,test}.{ts,tsx}`，统一放在被测文件同级 `__tests__/` 目录下。
  - `tsconfig.app.json` 已 `exclude: ["src/**/__tests__/*"]`，测试源不进 vue-tsc 增量构建，避免污染发布产物的类型检查。
- **执行命令**：
  - `pnpm test`：watch 模式，开发过程随改随测。
  - `pnpm test:run`：单次运行，CI 与提交前自检使用。
- **当前覆盖**：见下文「测试覆盖（按 Epic / Story 分类）」。
- **后续约定**：
  - 新增的**纯函数 / 工具 / composable** 应同步落 `*.spec.ts`，spec 文件放被测文件同级 `__tests__/`。
  - UI 组件交互测试不在 MVP 范围，不强制 `@vue/test-utils`。
  - 涉及浏览器 API 的 spec 默认 jsdom；纯函数 spec 想跳过 jsdom 启动开销，可在文件顶部加 `// @vitest-environment node`。
- **不使用**：
  - Jest — 与 Vite transform 链路重复，无收益。
  - `@vue/test-utils` — 暂无组件渲染测试需求。
  - Playwright / 端到端测试 — 如启用走 BMad TEA `bmad-testarch-framework`，目前未启用；演示路径手工验收以 `docs/references/demo-checklist.md` 为准。

## 后端测试（Spring Boot）

- **依赖**：`spring-boot-starter-webmvc-test`、`mybatis-spring-boot-starter-test:4.0.1`（`backend/pom.xml`）。
- **关键模式**：所有 Controller / Interceptor / Service 测试均采用 `MockMvcBuilders.standaloneSetup(...)` + Mockito mock 依赖，不拉起完整 Spring 上下文（项目运行依赖 MySQL / Redis，测试环境通常不可用）。`@SpringBootTest` 仅保留在冒烟测试中。
- **执行命令**：在 `backend/` 下 `mvn test`；只跑某一类用 `mvn test -Dtest=类名`，只跑某一条用 `mvn test -Dtest=类名#方法名`。
- **当前覆盖**：见下文「测试覆盖（按 Epic / Story 分类）」。
- **后续约定**：每条新 Story 至少给关键 controller 切面或 service 方法落 1~2 条用例，覆盖鉴权、归属校验、错误返回三类边界。

### Agent 工具权限边界专项验证

- `AgentToolExecutionServiceTest` 保留公开笔记的作者/读者与学生/管理员成功组合，将会话查询失败统一纳入资源拒绝测试，并覆盖管理员不能绕过会话校验；成功用例不再重复真实 capability 签发和完整调用顺序断言，删除仅验证 mock 参数转发的用例。
- 真实 capability 拒绝、拒绝后不读取消息、异常脱敏、会话 ID 越界及完整响应 7999/8000/8001 UTF-8 字节边界仍保留。该类使用模拟 Mapper，不验证数据库 SQL 的用户/笔记隔离条件。
- 2026-10-26 在 `backend/` 执行 `mvnw.cmd -Dtest=AgentToolExecutionServiceTest,AgentToolControllerTest,AgentCapabilityServiceTest test`：150 项通过，失败、错误、跳过均为 0；其中工具执行服务测试 28 项。未包含真实账号和数据库联调。


## 测试覆盖（按 Epic / Story 分类）

> 状态来源：[`docs/STATUS.md`](../STATUS.md) 与 `docs/progress/status.json`；测试覆盖明细仍按 active 计划和 Story 文档交叉核对。仅列已落地的测试文件，未覆盖的 Story 标记为「— 暂无测试」。
> 用例数 = 每个 `@Test` / `test(...)` 的条数，全部用例最近一次 `mvn test -Dtest='!BackendApplicationTests'` 后端 37 条全绿，`pnpm test:run` 前端 30 条全绿。

### Epic 1：认证与授权基础

| Story | 状态 | 测试文件 | 测试方式 | 用例数 |
|---|---|---|---|---|
| 1.1 登录 JWT | done | `backend/src/test/java/org/backend/controller/LoginControllerTest.java` | standaloneSetup + GlobalExceptionHandler 切面，覆盖：登录成功返回 token；密码错误经 BusinessException 转 `code=0`；用户名空串触发 `@NotBlank` 校验 | 3 |
| 1.2 认证基础设施 | done | `backend/src/test/java/org/backend/interceptor/JwtTokenUserInterceptorTest.java` | mock `JwtUtils` + `AuthTokenResolver`，覆盖：token 缺失 401；合法 token 注入 UserContextHolder；token 解析抛错 401 | 3 |
| 1.3 admin 后端保护 | done | `backend/src/test/java/org/backend/interceptor/JwtTokenAdminInterceptorTest.java` | 同上模式，覆盖：token 缺失 401；role=1 放行；role=0（学生）拒 403；token 解析抛错 401 | 4 |
| 1.4 笔记/评论归属校验 | done | `backend/src/test/java/org/backend/service/impl/NoteServiceImplTest.java`（与 Story 3.2/3.3 共享） | mock `NoteMapper` + `CourseMapper` + `NoteCacheService`；通过 `UserContextHolder.set(...)` 模拟登录态；覆盖 update / delete 在「未登录 / 笔记不存在 / 非作者操作」三类拒绝路径 | 6 |

### Epic 2：课程与笔记公开浏览闭环

| Story | 状态 | 测试覆盖 |
|---|---|---|
| 2.1 课程列表 | done | — 暂无专属测试 |
| 2.2 笔记列表分页 | done | — 暂无专属测试（依赖通用工具 `format.spec.ts`） |
| 2.3 笔记详情 | done | — 暂无专属测试 |
| 2.4 笔记浏览数 | done | — 暂无专属测试 |

### Epic 3：笔记创作与 Markdown 导入

| Story | 状态 | 测试文件 | 用例数 |
|---|---|---|---|
| 3.1 发布笔记 | done | — 暂无专属测试 | — |
| 3.2 编辑自己的笔记 | done | `backend/src/test/java/org/backend/service/impl/NoteServiceImplTest.java`（`updateShould*` 系列）| 3 |
| 3.3 删除自己的笔记 | done | `backend/src/test/java/org/backend/service/impl/NoteServiceImplTest.java`（`deleteShould*` 系列） | 3 |
| 3.4 笔记编辑器页面 | done | — 暂无专属测试 | — |
| 3.5 Markdown 文件导入编辑器 | done | — 暂无专属测试 | — |

### Epic 4：评论互动

| Story | 状态 | 测试覆盖 |
|---|---|---|
| 4.1 评论列表 | done | — 暂无专属测试 |
| 4.2 发表评论 | done | `backend/src/test/java/org/backend/service/impl/CommentServiceImplTest.java` — mock `CommentMapper` + `NoteMapper` + `CacheManager`；通过 `UserContextHolder.set(...)` 模拟登录态；覆盖 `create` 在「未登录 / noteId 非法 / 笔记不存在」三类拒绝路径，3 条用例 |

### Epic 5：管理后台 MVP

| Story | 状态 | 测试覆盖 |
|---|---|---|
| 5.1 admin 路由空间与布局 | done | — 暂无专属测试（依赖 Story 1.3 的 `JwtTokenAdminInterceptorTest`） |
| 5.2 后台统计与仪表盘 | done | — 暂无专属测试（数字格式化由通用工具 `format.spec.ts` 覆盖；图表入参归一化由 `admin-stats.spec.ts`（Story 7.2）覆盖） |
| 5.3 管理员删除笔记 | done | `backend/src/test/java/org/backend/controller/admin/AdminNoteControllerTest.java` — standaloneSetup + GlobalExceptionHandler，mock `NoteService.adminDelete`，覆盖删除成功、`BusinessException("笔记不存在")` 透传，2 条用例 |
| 5.4 管理员删除评论 | done | `backend/src/test/java/org/backend/controller/admin/AdminCommentControllerTest.java` — 同上模式，mock `CommentService.adminDelete`，覆盖删除成功、`BusinessException("评论不存在")` 透传，2 条用例 |

### Epic 6：AI 学习助手

| Story | 状态 | 测试覆盖 |
|---|---|---|
| 6.1 笔记 AI 对话 | done | — 暂无专属测试 |
| 6.2 笔记学习总结 | done | — 暂无专属测试 |
| 6.3 思维导图渲染 | done | — 暂无专属测试 |

### Epic 7：后台增强与异常治理

| Story | 状态 | 测试文件 | 用例数 |
|---|---|---|---|
| 7.1 后台课程 CRUD | done | — 暂无专属测试 | — |
| 7.2 后台更丰富图表 | done | `backend/src/test/java/org/backend/controller/admin/AdminStatsControllerTest.java` — standaloneSetup + GlobalExceptionHandler，mock `AdminStatsService`，覆盖 `/api/admin/stats` overview 成功、`/stats/timeline` 成功并透传 range 参数、timeline range 非法走 `BusinessException`、`/stats/top-users` 默认 limit、`/stats/content-health` 缺数据时零值兜底；前端 `frontend/src/utils/__tests__/admin-stats.spec.ts` — 直接测 `buildTimelineSeries` / `buildTopUserSeries` / `buildContentHealthDisplay` 的归一化（null/空数组、字段缺失或非数字、用户名空串 fallback、`activeUserRatio` 转百分比保留 1 位小数、NaN 回退 0） | 后端 5 + 前端 10 |
| 7.3 全局异常处理优化（后端段） | done | `backend/src/test/java/org/backend/exception/GlobalExceptionHandlerTest.java` — `standaloneSetup` + 内嵌 `TestController`，覆盖每个 `@ExceptionHandler`（method not supported / type mismatch / not readable / no handler / max upload / media type / missing param / missing part / 兜底 traceId 等） | 9（具体条数随 handler 增减） |
| 7.3 全局异常处理优化（前端段） | done | `frontend/src/utils/__tests__/request.spec.ts` — `extractErrorMessage`，覆盖：后端 message 优先 / ECONNABORTED / Network Error / 502 / 503 / 504 / 500 走兜底 / 未知形态 | 7 |
| 7.4 拖拽式 Markdown 导入 | done | — 暂无专属测试 | — |

### Epic 8：内容合规基础能力

| Story | 状态 | 测试文件 | 用例数 |
|---|---|---|---|
| 8.1 AC 自动机敏感词检测与写入闸门 | done | `SensitiveWordMatcherTest`、`ComplianceTextNormalizerTest`、`ContentComplianceServiceImplTest`、`NoteServiceImplTest`、`CommentServiceImplTest` 覆盖 AC 匹配、Markdown 可见文本、映射 token 统一规范化和三条写路径 | 当前专项回归 |
| 8.2 内容合规配置重载与运行保障 | done | `AdminContentComplianceControllerTest` 覆盖重载成功、失败信息脱敏、状态响应和匿名/学生/管理员访问；`ContentComplianceServiceImplTest` 覆盖成功重载、失败保留旧 runtime、非法 UTF-8、安全异常、非阻塞状态读取和原子切换 | Controller 4 + Service 8 |

### Epic 9：Python Agent 升级能力

| Story | 状态 | 测试文件 | 用例数 |
|---|---|---|---:|
| 9.1 Python Agent 服务基础与内部协议 | done | `agent-service/tests/test_agent_service.py` | 10 |
| 9.2 Java-Python AI 对话迁移与 SSE 兼容 | review | `AgentRequestFactoryTest`、`AgentClientImplTest`、`AgentSseParserTest`、`AiNoteServiceImplAgentTest`、`agent-service/tests/test_agent_service.py` | Java 16 + Python 10 |

Story 9.2 覆盖请求协议与真实 role、历史/Markdown 限制、跨网络分片 SSE、非法事件、Agent 成功、首 token 前 fallback、首 token 后失败、空答案、取消传播、Python 认证/422 和对外事件兼容。完整 Maven 回归与 Python pytest/Ruff 均已通过；真实登录问答联调因本地无可用测试账号暂缺。

### 跨 Epic 通用工具

| 文件 | 测试目标 | 用例数 | 被哪些 Epic 间接依赖 |
|---|---|---|---|
| `frontend/src/utils/__tests__/format.spec.ts` | `formatCompactNumber`（万级 / 千级 / 兜底 / 临界 1000 / 临界 10000 / 9999 舍入至 10.0k）+ `formatDisplayDate`（null / undefined / 空串 / 自定义 fallback / 非法日期 / Date 对象 / ISO 字符串带时区） | 13 | Epic 2 笔记列表与详情；Epic 5 仪表盘统计卡片 |
| `frontend/src/utils/__tests__/admin-stats.spec.ts` | `buildTimelineSeries` / `buildTopUserSeries` / `buildContentHealthDisplay` 三个图表入参归一化函数：null / 空数组兜底、字段缺失或非数字回退 0、保留后端排序、用户名空串 fallback 到「匿名」、`activeUserRatio` 转百分比保留 1 位小数 | 10 | Epic 5 仪表盘 + Epic 7.2 多维度图表 |

### 冒烟测试（不归属具体 Story）

| 文件 | 作用 | 备注 |
|---|---|---|
| `backend/src/test/java/org/backend/BackendApplicationTests.java` | `@SpringBootTest contextLoads` —— 验证 Spring 上下文能否正常起来 | 测试环境若没有 MySQL / Redis 会失败，是已知现实；CI 启用前可用 `mvn test -Dtest='!BackendApplicationTests'` 跳过 |

## 当前覆盖差距与下一步

按 ROI 排序的下一步建议（仅记录差距事实，不强制执行）：

1. **Epic 6 AI 路径（Story 6.1）** — `UserNoteAiController` 涉及外部 AI 调用，建议给 service 层加 1 条「笔记不存在则拒绝」的 mock 测试；外部 AI 调用本身不可单测，留给 ApiFox 与浏览器联调覆盖。
2. **Epic 7.1 后台课程 CRUD** — 与 5.3 / 5.4 同模式，可参考 `AdminNoteControllerTest` / `AdminCommentControllerTest` 给 `AdminCourseController` 各增删改查方法各加 1 条 happy path + BusinessException 透传用例。
3. **Epic 3.1 发布笔记** — `NoteServiceImpl.create` 当前未覆盖「课程不存在」分支，可仿 `NoteServiceImplTest` 模式补 1 条用例。

新加测试时同步更新本文件「测试覆盖」表格，并在 `docs/progress/status.json` 的验证记录中登记可复用的回归证据；状态页通过 `python tools/progress_status.py sync` 重新生成。

## CI 接入（待办）

当前未配置任何 CI；提交前自检靠人工跑 `pnpm test:run` + `mvn test`。如后续接入 GitHub Actions / 其它 CI，建议走 `bmad-testarch-ci` 生成对应工作流，再回写本文件。

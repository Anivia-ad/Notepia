# 测试策略与规范

> 本文档为 SaaS（校园 Markdown 笔记共享社区）项目的完整测试策略与编写规范。
> `docs/architecture/testing.md` 是「当前实现事实」的压缩快照；本文档是面向编写测试时查阅的「策略与规范」。

---

## 1. 测试工具选型与理由

### 1.1 工具栈全景

| 测试层 | 工具 | 解决什么 | 选它的理由 |
|---|---|---|---|
| 后端单元测试 | JUnit 5 + Spring Boot Test + MockMvc | 验证 Controller / Service / 异常处理逻辑 | Spring Boot 官方默认测试栈，无需额外配置；`@WebMvcTest` 只起 MVC 切片，启动快 |
| 后端依赖 mock | Mockito（随 `spring-boot-starter-test` 自带） | 隔离外部依赖（数据库、AI 接口） | 与 JUnit 5 深度集成，注解式 mock 简洁直观 |
| 接口测试 | ApiFox | 接口契约验证、用例集合、自动化回归 | 中文 UI 学习成本低；OpenAPI 自动同步；课程演示友好 |
| 前端单元测试 | Vitest | 验证 utils / composables 等纯逻辑 | 与 Vite 共用 transform 管线，零额外配置；API 兼容 Jest |
| 前端浏览器环境模拟 | jsdom | 让需要 `window` 的代码能在 Node 中跑 | Vitest 推荐方案，与项目 Vue 3 生态匹配 |

### 1.2 选型原则

工具选型理由不堆形容词（「业界最流行」「现代化」），写**对项目而言的具体收益**。例如：
- Vitest 复用 `vite.config.ts`，避免维护第二套 babel / jest 配置
- ApiFox 接口同步与课程演示场景契合，导入 OpenAPI 即用
- jsdom 为 `request.ts` 顶层 import 的 `vue-router` 提供最小可用浏览器环境

### 1.3 不引入的工具

避免读者疑惑「为什么不用 X」，明确边界：

- 后端：不引入 Testcontainers / DBUnit。`spring-boot-starter-test` 自带能力足以覆盖 MVP 范围；如未来需要持久层契约测试再评估。
- 前端：不引入 Jest（与 Vite transform 链路重复，无收益）。
- 前端：不引入 `@vue/test-utils`。MVP 不做组件渲染测试，UI 行为验证靠 `docs/references/demo-checklist.md` 手工兜底。
- 端到端：暂不启用 Playwright。视演示需要由 BMad TEA 工作流 `bmad-testarch-framework` 接入；目前 `_bmad-output/test-artifacts/` 为空。

---

## 2. 后端测试（JUnit + MockMvc）

### 2.1 测试栈

依赖来自 `backend/pom.xml`：

```xml
<dependency>
  <groupId>org.springframework.boot</groupId>
  <artifactId>spring-boot-starter-webmvc-test</artifactId>
  <scope>test</scope>
</dependency>
<dependency>
  <groupId>org.mybatis.spring.boot</groupId>
  <artifactId>mybatis-spring-boot-starter-test</artifactId>
  <version>4.0.1</version>
  <scope>test</scope>
</dependency>
```

`spring-boot-starter-webmvc-test` 间接带来：JUnit 5、Mockito、AssertJ、MockMvc、Spring Test、Spring Boot Test。

### 2.2 当前覆盖范围

> 最近一次 `mvn test -Dtest='!BackendApplicationTests'`：37 条全绿（冒烟 `BackendApplicationTests` 依赖 MySQL/Redis，CI 启用前默认跳过）。

| 测试文件 | 覆盖目标 | 测试方式 | 用例数 |
|---|---|---|---|
| `backend/src/test/java/org/backend/BackendApplicationTests.java` | Spring 上下文加载冒烟 | `@SpringBootTest`，验证容器能起来 | 1 |
| `backend/src/test/java/org/backend/controller/LoginControllerTest.java` | Story 1.1 登录路径与参数校验 | standaloneSetup + GlobalExceptionHandler，覆盖登录成功 / 密码错误 / `@NotBlank` 校验 | 3 |
| `backend/src/test/java/org/backend/interceptor/JwtTokenUserInterceptorTest.java` | Story 1.2 用户态 JWT 拦截器 | mock `JwtUtils` + `AuthTokenResolver` | 3 |
| `backend/src/test/java/org/backend/interceptor/JwtTokenAdminInterceptorTest.java` | Story 1.3 管理员 JWT 拦截器 + 角色门槛 | 同上模式，覆盖 token 缺失 / role=1 放行 / role=0 拒 403 / 解析异常 | 4 |
| `backend/src/test/java/org/backend/service/impl/NoteServiceImplTest.java` | Story 1.4 / 3.2 / 3.3 笔记归属校验 | mock `NoteMapper` + `CourseMapper` + `NoteCacheService`，`UserContextHolder.set(...)` 模拟登录态 | 6 |
| `backend/src/test/java/org/backend/service/impl/CommentServiceImplTest.java` | Story 4.2 发表评论的拒绝路径 | mock `CommentMapper` + `NoteMapper` + `CacheManager` | 3 |
| `backend/src/test/java/org/backend/controller/admin/AdminNoteControllerTest.java` | Story 5.3 管理员删除笔记 | standaloneSetup + GlobalExceptionHandler，mock `NoteService.adminDelete` | 2 |
| `backend/src/test/java/org/backend/controller/admin/AdminCommentControllerTest.java` | Story 5.4 管理员删除评论 | 同上模式 | 2 |
| `backend/src/test/java/org/backend/controller/admin/AdminStatsControllerTest.java` | Story 7.2 后台仪表盘四接口（overview / timeline / top-users / content-health） | standaloneSetup + GlobalExceptionHandler，mock `AdminStatsService`，覆盖成功路径、range 透传、参数非法 BusinessException、默认 limit、零值兜底 | 5 |
| `backend/src/test/java/org/backend/exception/GlobalExceptionHandlerTest.java` | Story 7.3 全局异常映射（method not supported / type mismatch / not readable / no handler / max upload / media type / missing param / missing part / 兜底 traceId） | `standaloneSetup` + 内嵌 `TestController` 触发对应异常 | 9 |

### 2.3 如何运行

```bash
cd backend
mvn test                                       # 跑所有测试
mvn test -Dtest=GlobalExceptionHandlerTest     # 只跑某一个
mvn test -Dtest=GlobalExceptionHandlerTest#shouldHandleNotFound   # 只跑某一条
```

提交前自检：合并到 `main` 前必须 `mvn test` 全绿；Story 完成同步要求测试通过。

### 2.4 编写约定

- 新增 Controller → 至少 1 条 `@WebMvcTest` 测试，覆盖**鉴权失败、归属校验失败、错误返回**三类边界。
- 新增 Service 含分支逻辑 → 用 Mockito mock Mapper，覆盖每条分支。
- 测试数据 → 写在测试源码内（in-line），**不依赖 dev / prod 数据库**；需要持久层时用 `@MybatisTest` 内存 H2。
- 断言风格 → AssertJ（`assertThat(...).isEqualTo(...)`），不用 JUnit 原生 `assertEquals`，可读性更好。
- 命名 → `should<动词><对象>When<条件>`（例：`shouldReturn404WhenNoteNotFound`）。
- 一个测试只断言一件事，多分支拆多条 test。

### 2.5 何时不写后端测试

- DTO / VO 等无逻辑数据载体
- Controller 仅一行透传到 Service 且 Service 已被独立测试
- Configuration / 注解组合等框架行为

---

## 3. 接口测试（ApiFox）

### 3.1 ApiFox 项目位置

- ApiFox 工作区项目名：参见 `docs/generated/apifox-setup.md`（首次接入由 PM 或后端 lead 统一新建并邀请协作者）。
- 接口契约同步源：本仓库 `docs/generated/Notepia.openapi.json`。
- 配置说明：`docs/generated/apifox-setup.md` 记录账号、环境变量、导入步骤。

### 3.2 接口契约同步流程

```
后端 Controller 改动
       ↓
springdoc-openapi 自动生成 Notepia.openapi.json
       ↓
ApiFox 「导入数据」→ 选 OpenAPI → 选本地 json
       ↓
ApiFox 项目接口列表更新（保留已有用例的 mock 数据）
```

**约定**：每次改 Controller 后必须重新生成 `Notepia.openapi.json` 并更新 ApiFox。该文件已纳入版本控制，PR 评审时可直接 diff。

### 3.3 测试用例组织方式

按 Epic / 接口模块分组：

```
ApiFox 项目根
├── 01. 认证（auth）
│   ├── 登录 - 正常路径
│   ├── 登录 - 密码错误
│   └── 登录 - 账号不存在
├── 02. 笔记（note）
│   ├── 列表 - 默认分页
│   ├── 列表 - 课程筛选
│   ├── 详情 - 浏览数自增
│   ├── 创建 - 标题缺失
│   └── 编辑 - 非作者拒绝（归属校验）
├── 03. 评论（comment）
│   ├── 列表 - 空笔记
│   └── 创建 - 未登录返回 401
├── 04. AI（ai）
│   ├── 对话 - 基于笔记内容
│   └── 思维导图 - 大纲生成
└── 05. 后台（admin）
    ├── 统计 - 未登录返回 401
    ├── 统计 - 学生角色返回 403
    ├── 课程 CRUD
    └── 删除笔记 / 评论
```

每个用例至少覆盖：**正常 + 鉴权失败 + 业务校验失败** 三类。

### 3.4 自动化测试场景（演示前回归）

把多个用例串成场景：

| 场景 | 串联接口 | 价值 |
|---|---|---|
| 学生发笔记完整流 | 登录 → 创建笔记 → 列表能查到 → 详情能看到 → 删除 → 列表查不到 | 锁住 Epic 1 + 3 主链路 |
| 评论流 | 登录 → 进笔记 → 发评论 → 评论列表能看到 | 锁住 Epic 4 |
| 管理员后台流 | admin 登录 → dashboard 统计 → 删某条评论 → 评论列表少一条 | 锁住 Epic 5 |

演示前一天跑完三条场景再演示，比手工点一遍页面有保障。

### 3.5 团队协作约定

- 接口实现完成后由开发本人在 ApiFox 录入用例。
- Code Review 时 reviewer 顺手在 ApiFox 跑对应用例集合。
- ApiFox 用例**不写死 token / id**，用环境变量管理（如 `{{token}}`、`{{noteId}}`）。
- 环境拆分：本地（`http://localhost:8080`）/ 演示（视部署再加）。

---

## 4. 前端测试（Vitest）

### 4.1 测试栈

| 工具 | 版本 | 配置文件 |
|---|---|---|
| Vitest | `^3.2.0` | `frontend/vitest.config.ts` |
| jsdom | `^25.0.0` | 在 vitest.config.ts 里 `environment: 'jsdom'` |

`vitest.config.ts` 通过 `mergeConfig` 复用 `vite.config.ts`，路径别名 `@/`、Vue 插件、TS 编译等自动生效。

**为什么用 jsdom**：`frontend/src/utils/request.ts` 顶层 import 了 `vue-router`，`createWebHistory` 调用需要 `window`；纯 Node 环境会在 spec 启动时崩溃。

### 4.2 当前覆盖范围

> 最近一次 `pnpm test:run`：30 条全绿。

| 测试文件 | 覆盖目标 | 用例数 |
|---|---|---|
| `frontend/src/utils/__tests__/request.spec.ts` | `extractErrorMessage` 7 条分支：后端 message 优先 / ECONNABORTED / Network Error / 502 503 504 / 兜底 / 未知形态 | 7 |
| `frontend/src/utils/__tests__/format.spec.ts` | `formatCompactNumber`（万级 / 千级 / 兜底 / 临界 / 9999 舍入到 10.0k）+ `formatDisplayDate`（null / undefined / 空串 / 自定义 fallback / 非法日期 / Date 对象 / ISO 字符串）全分支 | 13 |
| `frontend/src/utils/__tests__/admin-stats.spec.ts` | Story 7.2 仪表盘图表入参归一化：`buildTimelineSeries` / `buildTopUserSeries` / `buildContentHealthDisplay` 三个函数的 null / 空数组、字段缺失或非数字回退 0、保留后端排序、用户名空串 fallback 到「匿名」、`activeUserRatio` 转百分比保留 1 位小数 | 10 |

### 4.3 如何运行

```bash
cd frontend
pnpm test          # watch 模式，文件改动自动重跑（开发用）
pnpm test:run      # 单次运行（CI / 提交前自检用）
```

提交前自检：合并到 `main` 前必须 `pnpm test:run` 全绿且 `pnpm build` 成功。

### 4.4 测试分层与边界

| 层 | 是否测 | 理由 |
|---|---|---|
| `src/utils/` 纯函数 | ✅ 必测 | 输入输出确定，分支可穷举，性价比最高 |
| `src/composables/` 业务逻辑 | ✅ 选测 | 涉及 loading / error / data 状态流转的 composable 值得测；用 `vi.mock` 隔离 axios |
| `src/stores/` Pinia | ⏭️ 按需 | 含计算属性 / 复杂 action 才测；纯 setter / getter 不测 |
| `src/api/` 接口封装 | ❌ 不测 | 多为 axios 透传，无逻辑可测 |
| `src/components/` 组件渲染 | ❌ 不测 | MVP 不做组件单测；UI 行为靠 demo-checklist 手工验收 |
| `src/views/` 页面 | ❌ 不测 | 同上 |
| 端到端 | ⏭️ 待启用 | 由 BMad TEA `bmad-testarch-framework` 接入 |

### 4.5 新增测试约定

- spec 位置：被测文件同级 `__tests__/<同名>.spec.ts`。
- 命名：`xxx.spec.ts`（vitest.config.ts 配置规定 include 模式）。
- import：`from 'vitest'` 而非 `node:test`（混用会导致 vitest 扫不到 test 而报 `No test suite found`）。
- import：`from '../format'` 不带 `.ts` 后缀，与 `request.spec.ts` 风格一致。
- 一条 `test(...)` 测一种输入分支，断言写明确的期望文案。
- 用例名格式：`函数名: 输入种类描述`（例：`formatCompactNumber: 临界 1000 显示 1.0k`），失败时看名字就懂哪条挂了。
- 不测涉及网络请求、DOM 操作、真实 router 跳转的代码。
- 日期 / 数字格式断言对 ICU 输出不稳定时，用 `toMatch(/regex/)` 替代 `toBe`。

### 4.6 写测试前先列「输入种类」

测试不是为了证明函数对，而是找出函数错的那种输入。下笔前先列：

- 正常路径
- 边界值（空字符串、`0`、`null`、`undefined`、临界数）
- 异常输入（类型不对、超长、特殊字符）
- 反直觉但合理的现实（如 `formatCompactNumber(9999)` 实际是 `'10.0k'`）

每种输入对应一条 test，断言写得显式，把「这是设计而非 bug」沉淀进测试代码。

---

## 5. 前后端联调测试

### 5.1 联调测试的定义和目的

单元测试 / 接口测试 / 前端测试都通过 ≠ 系统能跑。联调测试要验证：

- 前端发出的请求 URL / 参数和后端 Controller 期望一致
- JWT token 透传是否正常（请求头 `Authorization: Bearer <token>`）
- 错误响应的 `code` / `message` 结构与前端 `request.ts` 解析逻辑一致
- 跨域 / CORS 配置正确
- 真实数据库的边界数据（空表、超长字段、特殊字符）是否被正确处理
- 真实 AI 接口（DeepSeek / 自建模型）的响应能被前端 composable 正确消化

### 5.2 联调环境准备

```bash
# 终端 1：起后端（默认 8080）
cd backend
mvn spring-boot:run

# 终端 2：起前端（默认 5173）
cd frontend
pnpm dev
```

前端 `vite.config.ts` 已配置 `/api → http://localhost:8080` 代理，浏览器请求自动转发到后端。

数据库准备：
- 本地 MySQL 已按 `backend/src/main/resources/db/migration/V1__init_schema.sql` 初始化。
- 演示数据可加载 `docs/references/note-seed-20.sql`、`docs/references/notepia.sql` 等种子。

### 5.3 联调路径清单

按 Epic 维度组织（Epic 范围对齐 active 计划、Story Order 与 Story 完成跟踪表；`_bmad-output/implementation-artifacts/sprint-status.yaml` 已移出版本控制）：

| 路径 | 验证内容 | 验收依据 |
|---|---|---|
| Epic 1 登录鉴权 | 学生登录 → JWT 返回 → 后续请求 Authorization 头携带 → 401 跳登录 | 浏览器 Network 面板 |
| Epic 2 浏览 | 课程列表 → 笔记列表分页 → 笔记详情 → 浏览数自增 | 详情页刷新前后 view_count 比对 |
| Epic 3 笔记 CRUD | 创建 → 编辑 → 删除 → 列表实时反映 + 归属校验 | 个人中心 ↔ 列表页对照；尝试编辑他人笔记应被拒 |
| Epic 4 评论 | 详情页发评论 → 评论列表立即显示 → 删除评论同步刷新 | 详情页评论区刷新 |
| Epic 5 后台 | admin 登录 → dashboard 统计准确 → 删除笔记 / 评论生效 → 学生访问 `/admin/**` 被 403 | 仪表盘数字 ↔ 数据库 count 对照；权限矩阵参考 `docs/references/permissions-matrix.md` |
| Epic 6 AI | 发笔记 → AI 对话基于该笔记内容 → 思维导图 Markmap 渲染 | 答案 / 导图与笔记内容相关性；关闭网络后前端展示「网络异常」 |
| Epic 7 异常处理 | 故意触发 4xx / 5xx → 后端返回 traceId → 前端弹中文提示 | DevTools 看响应包，前端 `ElMessage` 文案符合 `extractErrorMessage` 优先级 |

### 5.4 演示前完整回归

演示日前一天必跑（**最值钱的一项**）：

1. `cd backend && mvn test` 全绿
2. `cd frontend && pnpm test:run` 全绿
3. `cd frontend && pnpm build` 成功（含 `pnpm type-check`）
4. ApiFox 三条自动化场景（学生发笔记 / 评论流 / 管理员后台）全绿
5. 浏览器手动按 `docs/references/demo-checklist.md` 走一遍

任何一项失败 → 不演示，先修。

### 5.5 联调常见坑

- **CORS 报错** → 检查后端 `CorsConfig` 是否覆盖了前端 origin；本地代理走 vite 不会触发 CORS，部署后才暴露。
- **401 死循环** → JWT 过期但前端无感知；检查 `request.ts` 是否在 401 分支清了 token 并跳登录。
- **AI 响应为空** → 检查 `application-dev.yml` 是否注入 `OPENAI_API_KEY`；后端日志确认 Spring AI 调用未抛 401。
- **思维导图空白** → 后端 `outline` 字符串格式不符合 Markmap 约定（缺一级标题或层级错位）；前端 `useNoteMindmap` 解析后再 render。
- **浏览数跳两次** → SPA 路由组件复用，确认是否在 `onMounted` 与 `watch` 双重触发。

---

## 6. CI 接入（待办）

当前未配置任何 CI；提交前自检靠人工跑 `mvn test` + `pnpm test:run` + `pnpm build`。

如后续接入 GitHub Actions / 其它 CI，建议走 `bmad-testarch-ci` 生成对应工作流，再回写本文件，并把以下三步设为强制门：

```yaml
# 概念示意，非最终配置
- name: Backend test
  run: cd backend && mvn test
- name: Frontend test
  run: cd frontend && pnpm install --frozen-lockfile && pnpm test:run
- name: Frontend build
  run: cd frontend && pnpm build
```

---

## 7. 文档维护约定

- 接口或测试相关的事实更新（新增测试文件、新增 ApiFox 场景、新增联调路径）→ 同步更新 `docs/architecture/testing.md`。
- 编写规范、选型理由、流程性说明的更新 → 改本文件 `docs/references/testing-strategy.md`。
- 当前事实与规范两份文档**互为索引**，不重复同一事实，避免漂移。
- 测试相关的 Sprint 行为变化（新增 BMad TEA 工件等）→ 同步 `_bmad-output/test-artifacts/`。

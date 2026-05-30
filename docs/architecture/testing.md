# 测试基建

> 当前实现事实摘要，按 CLAUDE.md「architecture 区职责」维护。范围限于已落地能力，未启用工具不在此文件登记。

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
- **当前覆盖**：
  - `frontend/src/utils/__tests__/request.spec.ts` — `extractErrorMessage` 6 条用例，对齐 Story 7.3 AC#5 的 5 条分支优先级（后端 message → ECONNABORTED → Network Error → 504 → 兜底）+ 未知形态兜底。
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
- **现有测试**：
  - `backend/src/test/java/org/backend/BackendApplicationTests.java` — 上下文加载冒烟。
  - `backend/src/test/java/org/backend/exception/GlobalExceptionHandlerTest.java` — 全局异常处理（Story 7.3 AC#7 后端段）。
  - `backend/src/test/java/org/backend/interceptor/JwtTokenUserInterceptorTest.java` — JWT 拦截器路径覆盖。
- **执行命令**：在 `backend/` 下 `mvn test`。
- **后续约定**：每条新 Story 至少给关键 controller 切面或 service 方法落 1~2 条 `@WebMvcTest` / `@SpringBootTest` 用例，覆盖鉴权、归属校验、错误返回三类。

## CI 接入（待办）

当前未配置任何 CI；提交前自检靠人工跑 `pnpm test:run` + `mvn test`。如后续接入 GitHub Actions / 其它 CI，建议走 `bmad-testarch-ci` 生成对应工作流，再回写本文件。

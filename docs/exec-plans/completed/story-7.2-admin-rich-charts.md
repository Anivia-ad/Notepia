---
baseline_commit: HEAD
---

# Story 7.2 后台更丰富图表

## 状态

`done`

## 目标

在 `Story 5.2` 已落地的「单卡片 + 课程笔记分布柱状图」之上，把 `/admin/dashboard` 扩展为一组按时间维度与内容维度划分的可视化面板：新增「最近 N 天用户/笔记/评论新增曲线」「Top N 活跃用户」「内容健康度（评论密度、平均浏览量）」三组新图表，并把后台前端的导航与工作区组织方式向 RuoYi-Vue-Plus 的视觉基线对齐。后端继续以 `GET /api/admin/stats/*` 系列只读接口承载，复杂聚合走 MyBatis XML，纳入既有 `adminStats` Spring Cache 体系，不引入新的框架或重型依赖。

## Story 边界

- 包含：
  - 后端在 `AdminStatsController` 下新增 3 条只读端点（按时间序列的内容增长、Top 活跃用户、内容健康度），全部纳入 `/api/admin/**`，保留 `JwtTokenAdminInterceptor` 强制鉴权。
  - 后端 `AdminMapper.xml` 内补充对应聚合查询，复杂联表/多条件统计统一在 XML 里完成；不在 Controller / Service 层拼 SQL。
  - 后端为新端点的 Service 方法补齐 `@Cacheable(cacheNames = "adminStats", key = ...)`，并把笔记/评论/用户写路径已有的 `@CacheEvict(cacheNames = "adminStats", key = "'overview'")` 扩展为 `allEntries = true`，确保新增图表与既有 `overview` 卡片一起同步失效。
  - 后端把 `AdminStatsController#status` 的 raw `Result` 收紧为 `Result<AdminStatsVO>`，与 `Story 7.3` 全局异常处理建立的「全部 handler 返回 `Result<Void>`」体例对齐；新增端点同样使用泛型 `Result<T>`。
  - 前端在 `frontend/src/api/admin.ts` 暴露 3 个新请求 + TS 类型，`frontend/src/views/admin/DashboardView.vue` 改造为「KPI 卡片区 + 内容增长趋势区 + Top 活跃用户 + 内容健康度」四段式工作区，统一沿用 `BaseChart`（即既有 `echarts ^6.0.0` 包装），不引入新的图表库。
  - 前端调整 `AdminLayout.vue` 的菜单视觉与 `Story 5.1` 既有导航对齐 RuoYi-Vue-Plus 的纵向折叠菜单：保持 4 项菜单不变，但把品牌区/菜单项/折叠态的视觉细节（间距、icon 尺寸、当前项强调色、hover 反馈）向 RuoYi-Vue-Plus 后台基线收敛；不调整路由结构。
  - 时间维度统一支持 `range = 7 | 14 | 30`（天），默认 `30`，由前端通过 query 参数下发，后端校验白名单。
  - 仪表盘的所有图表都要支持「加载态 / 失败态 / 空数据兜底」三态，沿用 `Story 5.2` 已有的 `el-empty` / `el-alert` 模式与 `Story 7.3` 抽出的 `extractErrorMessage`。
  - 后端单测：每个新 Service 方法 ≥ 1 条 `MockMvcBuilders.standaloneSetup(...)` + Mockito mock Mapper 的轻量 controller 测试；前端 vitest：覆盖时间序列日期对齐与空数据分支。
  - 公开契约同步：在 `docs/references/api-contracts.md` 后台治理与统计段补齐 3 条端点；`docs/architecture/backend.md`「已落地模块」段同步加 1 行；`docs/product-specs/admin-console.md` 仪表盘段补充本轮新增图表的口径。

- 不包含：
  - 不引入 RuoYi-Vue-Plus 的任何代码、UI 组件库、CSS/SCSS 文件或主题切换器；只对齐视觉与导航组织方式。
  - 不引入 ECharts 之外的第二套图表库（包括 chart.js / vue-chartjs / D3 等）。
  - 不引入实时刷新（WebSocket / SSE / 轮询），所有图表是「打开页面拉一次」+「手动刷新按钮」。
  - 不做导出 / 报表下载 / PDF 截图。
  - 不做按学院 / 课程 / 单用户的下钻；本轮只做总览级别的时间序列与 Top N。
  - 不重构 `AdminMapper`，新查询追加在同一 namespace 下；不拆分多个 Mapper。
  - 不调整 `Result` / `BusinessException` / `JwtTokenAdminInterceptor` 任何公共契约。
  - 不调整 sprint-status.yaml（`_bmad-output` 已自 commit `df2ef33` 起从版本控制中移除，无在仓 sprint-status 文件可同步）。

## 验收标准

1. 后端新增 3 条端点，均位于 `/api/admin/**` 之下，匿名 → 401，学生（`role=0`）→ 403，管理员（`role=1`）→ 200，且响应统一使用 `Result.success(data)`：
   - `GET /api/admin/stats/timeline?range=7|14|30` → 返回最近 N 天每天的 `newUsers / newNotes / newComments` 三个序列。`range` 不在白名单时返回 `Result.error("时间范围不合法")`。
   - `GET /api/admin/stats/top-users?limit=5|10` → 返回按笔记数 + 评论数加权后的活跃用户 Top N（默认 `limit=5`），含 `userId / username / avatar / noteCount / commentCount / totalViews`。`limit` 上限 20。
   - `GET /api/admin/stats/content-health` → 返回平台级 `commentsPerNote`（评论/笔记）、`avgViewsPerNote`、`activeUserRatio`（最近 30 天发过笔记或评论的用户占比）三项指标，全部为 `Number`，缺数据时回退为 `0`。
2. 现有 `GET /api/admin/stats` 行为完全保留：返回字段、缓存 key（`adminStats:overview`）、SQL 聚合都不动；仅把方法签名 `Result` 收紧为 `Result<AdminStatsVO>`，并把方法名 `status` 改名为更贴切的 `overview`（路由 `/api/admin/stats` 不变）。
3. 复杂聚合一律写在 `AdminMapper.xml`：
   - timeline 用 `DATE(create_time)` 分组 + 应用层补齐缺失日期，避免 SQL 端 `WITH RECURSIVE` 在不同 MySQL 版本下不一致。
   - top-users 用 `LEFT JOIN note + LEFT JOIN comment` 两次聚合后合并；不允许 N+1。
   - content-health 三个指标各自一条 SQL，Service 内组装为 VO；不允许在 Controller 拼装。
4. 新增 Service 方法全部带 `@Cacheable(cacheNames = "adminStats", key = "...")`，并把现有写路径的 `@CacheEvict(cacheNames = "adminStats", key = "'overview'")` 改为 `@CacheEvict(cacheNames = "adminStats", allEntries = true)`，覆盖以下文件：
   - `NoteServiceImpl#create / update / delete / adminDelete`
   - `CommentServiceImpl#create / adminDelete`
   - `UserServiceImpl#register / deleteAccount`
   - 不要遗漏 `Caching(evict = ...)` 复合注解里的同名条目。
5. 前端 `frontend/src/api/admin.ts` 新增 3 个请求函数与对应 TypeScript 类型；类型定义放在 `frontend/src/types/admin.ts`。请求函数继续走 `request.ts`，错误展示走 `Story 7.3` 抽出的 `extractErrorMessage`，不再内联 `error.message`。
6. `DashboardView.vue` 改造为四段式：
   - 顶部 KPI 卡片区（保留现有 4 张卡）
   - 「内容增长趋势」区：1 张多线折线图（用户 / 笔记 / 评论），右上角放 `el-radio-group` 切换 `7 / 14 / 30` 天
   - 「Top 活跃用户」区：1 张横向柱状图，y 轴用户名 + 头像或首字母，x 轴笔记数 + 评论数堆叠
   - 「内容健康度」区：3 张小卡片或单图（评论密度、平均浏览、活跃占比），数值采用大字号 + 副标题
   - 全部图表沿用 `BaseChart`，不绕过封装直接 `echarts.init`
   - 整页保留加载态（骨架或 `loading` 属性）、失败态（`el-alert` + `extractErrorMessage`）、空数据兜底（`el-empty`）
7. `AdminLayout.vue` 视觉对齐 RuoYi-Vue-Plus：品牌区高度、菜单项内边距、icon + 文字间距、当前项强调色、hover 反馈与折叠态切换按钮（如启用）；菜单数据结构与路由保持不变。视觉变更只通过 scoped CSS / Element Plus token 调整，不引入第三方主题包。
8. 测试：
   - 后端：在 `backend/src/test/java/org/backend/controller/admin/AdminStatsControllerTest.java`（新建）补 4 条用例：`overview` 一条、`timeline` 一条（含非法 range 返回 error message）、`top-users` 一条（验 limit 边界）、`content-health` 一条（验空数据回退 0）。Service 层方法 mock Mapper 返回。沿用现有 `MockMvcBuilders.standaloneSetup(...)`。
   - 前端：`frontend/src/views/admin/__tests__/DashboardView.spec.ts`（新建）至少覆盖 timeline 切换 range 触发新请求 + 失败态展示 `extractErrorMessage` 文案 2 条；或者把图表数据归一化逻辑抽到 `frontend/src/utils/admin-stats.ts` 单独单测，避免在 vitest jsdom 里跑 ECharts 渲染。后者更稳健。
9. 公开契约变更同步：
   - `docs/references/api-contracts.md` 后台治理与统计段，按 5.2 既有列法补 3 条端点，包含 method、path、query、响应字段。
   - `docs/architecture/backend.md`「已落地模块」段补 1 行：`AdminStatsController` 现在包含 4 条只读端点。
   - `docs/product-specs/admin-console.md` 仪表盘段补「时间序列、Top 活跃用户、内容健康度」三段口径。
   - 完工后更新 `docs/exec-plans/active/README.md`，把当前 ready-for-dev 主线推进到 `Story 7.4` 或下一条；如已无可做主线，标注 `当前 ready-for-dev Story：暂无`。

## 建议任务

- [x] 后端：端点与 SQL
  - [x] `AdminStatsController` 新增 `GET /stats/timeline`、`GET /stats/top-users`、`GET /stats/content-health` 三条端点；`status()` 改名 `overview()`，签名收紧为 `Result<AdminStatsVO>`
  - [x] 新增 VO：`AdminStatsTimelinePointVO`（`date / newUsers / newNotes / newComments`）、`AdminStatsTopUserVO`、`AdminStatsContentHealthVO`
  - [x] `AdminMapper.java` + `AdminMapper.xml` 增加 5~6 条聚合查询：`countNewUsersByDay / countNewNotesByDay / countNewCommentsByDay`（带 `@Param("startDate")`）、`listTopActiveUsers(@Param("limit"))`、`avgViewsPerNote()`、`activeUserCountSince(@Param("startDate"))`
  - [x] `AdminStatsServiceImpl` 新增三个 Service 方法，应用层补齐 timeline 缺失日期为 0；`@Cacheable(cacheNames = "adminStats", key = "'timeline:' + #range")` / `'topUsers:' + #limit` / `'contentHealth'`
  - [x] 把所有写路径的 `@CacheEvict(cacheNames = "adminStats", key = "'overview'")` 改为 `allEntries = true`，确保新缓存项一并失效
  - [x] `range` / `limit` 入参在 Service 层做白名单校验；非法值抛 `BusinessException(中文)`，由 `GlobalExceptionHandler` 翻译

- [x] 前端：API 与类型
  - [x] `frontend/src/types/admin.ts` 增 3 组类型
  - [x] `frontend/src/api/admin.ts` 增 3 个请求函数
  - [x] 抽出 `frontend/src/utils/admin-stats.ts`：timeline 日期序列归一化（缺值补 0）、Top 用户柱图 series 拼装、content-health 数值兜底

- [x] 前端：视觉与交互
  - [x] `DashboardView.vue` 改为四段式工作区，沿用 `BaseChart`
  - [x] 增加「内容增长趋势」`el-radio-group` 切换 `7 / 14 / 30` 天 + 右侧「刷新」按钮
  - [x] 「Top 活跃用户」横向柱图 + 用户头像 / 首字母 fallback
  - [x] 「内容健康度」3 个小卡片或同一面板内分区
  - [x] 全段统一加载态、失败态、空数据兜底，错误文案统一来自 `extractErrorMessage`
  - [x] `AdminLayout.vue` 视觉对齐 RuoYi-Vue-Plus（仅 scoped CSS / Element Plus token）

- [x] 测试与文档
  - [x] 后端：`AdminStatsControllerTest` 4 条用例（实际 5 条：overview / timeline 成功 / timeline 非法 range / top-users 默认 limit / content-health 零兜底）
  - [x] 前端：`admin-stats.spec.ts` 覆盖 timeline 归一化、Top 用户 series 装配、content-health 兜底（10 条）
  - [x] 同步 `docs/references/api-contracts.md`、`docs/architecture/backend.md`、`docs/product-specs/admin-console.md`
  - [x] 完工后更新 `docs/exec-plans/active/README.md`

## Dev Notes

### 当前代码现实（动手前必看）

- `AdminStatsController` 当前在 `backend/src/main/java/org/backend/controller/admin/AdminStatsController.java`，仅一个 `@GetMapping("/stats")`，方法名 `status`、返回 raw `Result`。本 Story 改名 `overview` + 收紧为 `Result<AdminStatsVO>`；外部路由不变，前端 `getAdminStats` 不需改 URL。
- `AdminMapper.java` 当前只有 `countUsers / countNotes / countComments / sumNoteViews / listTopCoursesByNoteCount`，namespace 在 `backend/src/main/resources/org/backend/mapper/AdminMapper.xml`。新增聚合按现有命名风格（驼峰转下划线、`coalesce(sum(...), 0)`）继续追加。
- `AdminStatsServiceImpl` 已接入 `@Cacheable(cacheNames = "adminStats", key = "'overview'")`。Spring Cache 在 `backend/src/main/java/org/backend/config/RedisCacheConfig.java`（`Story 5.2` / `Story 6.x` 缓存优化批次落地）。本 Story 必须把所有写路径的 `key = "'overview'"` 切到 `allEntries = true`，否则新增的 timeline / topUsers / contentHealth 缓存项不会随写操作失效，会出现「发新笔记后 Top 用户榜不变」的视觉 bug。
- 前端 `frontend/src/views/admin/DashboardView.vue` 已使用 `@/components/BaseChart.vue` + `echarts ^6.0.0`；`type EChartsCoreOption from 'echarts/core'` 这条路径要继续用，不改导入风格。
- 错误展示统一走 `Story 7.3` 抽出的 `frontend/src/utils/request.ts` 中 `extractErrorMessage(error)`；不要在 `DashboardView.vue` 里写 `error instanceof Error ? error.message : '...'` 的旧模式。
- `AdminLayout.vue` 当前菜单为：数据概览 / 笔记管理 / 评论管理 / 课程管理。本 Story **不增删菜单项**，仅做视觉对齐，避免触发路由级回归。

### RuoYi-Vue-Plus 视觉对齐要点（仅取视觉，不取代码）

- 品牌区：左上角固定高度 60px，深色底（aside 内继续白底亦可，主要在内边距与字号上对齐）。
- 菜单项：`padding: 0 16px`、`height: 50px`、icon 尺寸 18~20px、icon 与文字间距 ~12px。
- 当前项：左侧 3px 强调色边或右侧主色背景（任选其一即可，一致即可）。
- hover 反馈：浅灰背景或 4% 主色透明度。
- 不引入 RuoYi 的代码、CSS 文件或图标包；本仓继续用 `@element-plus/icons-vue`。

### 时间维度与缺失日期的处理

- 后端只 `GROUP BY DATE(create_time)`，结果可能不连续（某天为 0 不返回行）。Service 层负责补齐 `range` 天内每一天的占位 0，前端拿到的就是定长序列，避免前端日期对齐逻辑。
- 时区：服务端时区按 `application.yml` 当前已配置的 JVM 默认时区；如果团队部署到 UTC，需要在 SQL 里 `CONVERT_TZ` 处理 — 本 Story 默认本地时区，跨时区在文档里点出风险即可。
- 测试用例的 timeline 数据 mock 时应包含「中间几天为 0」的场景，验证补齐逻辑正确。

### 缓存失效的隐含坑

- 既有写路径全部用 `key = "'overview'"`，本轮改造为 `allEntries = true` 后**测试失效行为**才能确认。建议在 `AdminStatsServiceImpl` 上加一个 `@CacheEvict(cacheNames = "adminStats", allEntries = true)` 的 `refresh()` 私有方法供集成测试触发，或直接在测试里通过 CacheManager 验证 size。

### Top 活跃用户的得分口径

- 加权公式：`score = noteCount * 3 + commentCount * 1`。可调，但本 Story 固定这一组权重，避免无穷展开。
- 排序断点：`score DESC, totalViews DESC, userId ASC`。
- `limit` 默认 5，最大 20。

### 内容健康度三项指标

- `commentsPerNote = comment 总数 / note 总数`（笔记为 0 时回退 0）
- `avgViewsPerNote = sum(view_count) / note 总数`（笔记为 0 时回退 0）
- `activeUserRatio = (最近 30 天发过笔记或评论的去重 user_id 数) / user 总数`（用户为 0 时回退 0）
- 全部精度保留 2 位小数。

### 前端 ECharts 在 vitest 下的稳健性

- 默认不在 vitest 里渲染 ECharts。把数据归一化、series 装配抽到 `utils/admin-stats.ts`，单测纯函数；UI 行为只测「失败态展示文案」。

### 必要时引用的资料

- 缓存策略基础：`docs/references/spring-cache-note-list-pagination.md`
- 后台权限矩阵：`docs/references/permissions-matrix.md`
- API 列表：`docs/references/api-contracts.md`
- DB 字段事实：`docs/generated/db-schema.md`
- 产品边界：`docs/product-specs/admin-console.md`

## 代码入口

- 后端控制器：`backend/src/main/java/org/backend/controller/admin/AdminStatsController.java`
- 后端服务：`backend/src/main/java/org/backend/service/AdminStatsService.java` / `backend/src/main/java/org/backend/service/impl/AdminStatsServiceImpl.java`
- 后端 Mapper：`backend/src/main/java/org/backend/mapper/AdminMapper.java` + `backend/src/main/resources/org/backend/mapper/AdminMapper.xml`
- 后端 VO：`backend/src/main/java/org/backend/vo/AdminStatsVO.java` 等
- 后端缓存配置：`backend/src/main/java/org/backend/config/RedisCacheConfig.java`
- 后端鉴权拦截器：`backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java`
- 前端 API：`frontend/src/api/admin.ts`
- 前端类型：`frontend/src/types/admin.ts`
- 前端仪表盘：`frontend/src/views/admin/DashboardView.vue`
- 前端布局：`frontend/src/views/admin/AdminLayout.vue`（视觉对齐目标）
- 前端图表封装：`frontend/src/components/BaseChart.vue`
- 前端错误工具：`frontend/src/utils/request.ts` 内 `extractErrorMessage`
- 项目铁律：`CLAUDE.md`（特别注意「复杂联表/统计/多条件查询优先用 MyBatis XML」「`/api/admin/**` 必须由后端强制鉴权」「不引入 RuoYi 等重型框架」）

## 验证建议

- 后端：
  - `cd backend; .\mvnw.cmd test` 应全绿，新增 `AdminStatsControllerTest` 4 条用例
  - 手工：用学生 token 调 `/api/admin/stats/timeline` 应得 403；管理员 token 调 `range=7|14|30` 应分别得 7/14/30 行；`range=99` 应得 `Result.error("时间范围不合法")`
  - 缓存：发表一条笔记后立刻调 `/api/admin/stats/top-users`，应看到刚发笔记的用户出现或 noteCount +1（验证 `allEntries = true` 失效生效）
- 前端：
  - `cd frontend; pnpm type-check` 通过
  - `cd frontend; pnpm test:run` 应全绿
  - `cd frontend; pnpm build` 通过
  - `pnpm dev` 后用管理员账号登录，依次切换 `/admin/dashboard` 时间区间 `7 / 14 / 30`，确认 3 张新图表 + 顶部 KPI 同时刷新；故意断网 / DevTools Offline 触发失败态，确认 `el-alert` 文案为中文（来自 `extractErrorMessage`）

## 当前对齐结论

- 2026-05-31：基于 `Story 5.2` 已落地的统计接口与 `Story 7.3` 已落地的全局异常处理，Story 7.2 收口为「在不引新框架的前提下，把后台仪表盘的图表从 1 张扩到 4 段，并补齐时间序列与活跃用户能力」。Story 边界明确禁止引入 RuoYi 代码、第二套图表库、实时刷新与导出能力，沿用 `echarts ^6.0.0` + `BaseChart` + `MyBatis XML`。`_bmad-output/implementation-artifacts/sprint-status.yaml` 已自 commit `df2ef33` 起从版本控制中移除，本 Story 不做 sprint-status 同步，状态以本文件为准。

## Dev Agent Record

### Agent Model Used

claude-opus-4.7-thinking[1M]

### Debug Log References

- `mvn test -Dtest='!BackendApplicationTests'`：37/37 全绿（含 `AdminStatsControllerTest` 5 条新增）
- `pnpm type-check`：通过
- `pnpm test:run`：30/30 全绿（含 `admin-stats.spec.ts` 10 条新增）
- `pnpm build`：26.67s 完成（仅既有 vendor chunk 体积告警，非本 Story 引入）

### Completion Notes List

- 后端 `AdminStatsController` 由 1 条端点扩展为 4 条只读端点（`overview / timeline / top-users / content-health`），`status()` 重命名为 `overview()` 并把 raw `Result` 收紧为 `Result<AdminStatsVO>`，与 Story 7.3 全局异常处理体例对齐。
- 6 条新聚合 SQL 全部写在 `AdminMapper.xml`，`top-users` 用双子查询 `LEFT JOIN` 避开 N+1，`activeUserCountSince` 用 `UNION` 去重 user_id；timeline 在 Service 层用 `Map<LocalDate, Long>` 合并 + `for offset in [0, range)` 补 0，避开 SQL 端 `WITH RECURSIVE` 跨 MySQL 版本不一致。
- 8 处 `@CacheEvict(cacheNames = "adminStats", key = "'overview'")` 全部切换为 `allEntries = true`，分布在 `NoteServiceImpl`(4) / `CommentServiceImpl`(2) / `UserServiceImpl`(2)，确保新增的 timeline / topUsers / contentHealth 缓存项随写路径一并失效。
- 前端把数据归一化（timeline 日期序列、Top 用户 series 装配、content-health 兜底）抽到 `frontend/src/utils/admin-stats.ts` 纯函数层，`DashboardView.vue` 不在 vitest 里跑 ECharts，单测稳健性优先。
- `DashboardView.vue` 改造为四段式工作区：KPI 卡片 + 内容增长趋势（多线折线 + 7/14/30 切换）+ Top 活跃用户横向堆叠柱图（与课程笔记分布并列）+ 内容健康度三指标卡片；4 个独立 loading/error 状态 + 1 个聚合 `el-alert`，错误文案统一走 `extractErrorMessage`。
- `AdminLayout.vue` 仅通过 scoped CSS + Element Plus token 对齐 RuoYi-Vue-Plus 视觉基线（深底品牌区、菜单项 50px 高度、当前项左侧 3px 主色边线、浅蓝 hover），菜单数据结构与路由保持不变。
- 验证：后端 37/37 全绿、前端 type-check / vitest(30/30) / build 全绿；前端 build 仅有既有的 vendor chunk 体积告警，非本 Story 引入。
- `_bmad-output/implementation-artifacts/sprint-status.yaml` 自 commit `df2ef33` 起从版本控制移除，本 Story 不做 sprint-status 同步，状态以本文件 + `docs/exec-plans/active/README.md` 为准。

### Verification

- `cd backend && .\mvnw.cmd -o test '-Dtest=!BackendApplicationTests'`：`Tests run: 37, Failures: 0, Errors: 0, Skipped: 0` `BUILD SUCCESS`
- `cd frontend && pnpm type-check`：通过
- `cd frontend && pnpm test:run`：`Test Files 3 passed (3) | Tests 30 passed (30)`
- `cd frontend && pnpm build`：`built in 26.67s`，仅 vendor chunk 体积告警

## File List

### 修改

- `backend/src/main/java/org/backend/controller/admin/AdminStatsController.java`：`status()` → `overview()`；新增 `timeline / topUsers / contentHealth` 三条端点，全部 `Result<T>` 泛型
- `backend/src/main/java/org/backend/service/AdminStatsService.java`：接口扩展为 4 个方法
- `backend/src/main/java/org/backend/service/impl/AdminStatsServiceImpl.java`：实现 4 个方法 + `range` 白名单 + `limit` 默认 5/上限 20 + 应用层补齐 timeline 缺失日期 + `BigDecimal` 2 位小数兜底；新增 3 条 `@Cacheable` key
- `backend/src/main/java/org/backend/mapper/AdminMapper.java`：+6 个方法
- `backend/src/main/resources/org/backend/mapper/AdminMapper.xml`：+6 条聚合 SQL（`countNew{Users,Notes,Comments}ByDay` / `listTopActiveUsers` / `avgViewsPerNote` / `activeUserCountSince`）
- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`：4 处 `@CacheEvict` `key = "'overview'"` → `allEntries = true`
- `backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java`：2 处同上
- `backend/src/main/java/org/backend/service/impl/UserServiceImpl.java`：2 处同上
- `frontend/src/types/admin.ts`：+4 个类型（`AdminTimelineRange / AdminStatsTimelinePoint / AdminStatsTopUser / AdminStatsContentHealth`）
- `frontend/src/api/admin.ts`：+3 个请求函数 + 类型 import 扩展
- `frontend/src/views/admin/DashboardView.vue`：改造为四段式工作区，沿用 `BaseChart`；错误文案统一走 `extractErrorMessage`
- `frontend/src/views/admin/AdminLayout.vue`：scoped CSS 视觉对齐 RuoYi-Vue-Plus（深底品牌区、菜单项 50px 高度、当前项 3px 主色边线、浅蓝 hover）
- `docs/references/api-contracts.md`：后台治理与统计段补 3 条端点 + 简要响应包裹结构表同步
- `docs/architecture/backend.md`：后台统计流程段更新为 4 条端点 + 6 条 SQL + 4 个缓存 key + `@CacheEvict allEntries=true` 切换说明
- `docs/product-specs/admin-console.md`：后台最小范围段从「至少 1 个图表」展开为四段式工作区清单；最后更新加 2026-05-31 记录
- `docs/exec-plans/active/README.md`：当前 ready-for-dev 主线推进，待验收增加 Story 7.2

### 新增

- `backend/src/main/java/org/backend/vo/AdminStatsTimelinePointVO.java`
- `backend/src/main/java/org/backend/vo/AdminStatsTopUserVO.java`
- `backend/src/main/java/org/backend/vo/AdminStatsContentHealthVO.java`
- `backend/src/main/java/org/backend/vo/AdminDailyCountVO.java`（service 层合并 timeline 用的中间 VO）
- `backend/src/test/java/org/backend/controller/admin/AdminStatsControllerTest.java`：5 条用例
- `frontend/src/utils/admin-stats.ts`：3 个纯函数 + 类型
- `frontend/src/utils/__tests__/admin-stats.spec.ts`：10 条 vitest 用例

## Change Log

- 2026-05-31：完成 Story 7.2 后台更丰富图表主体实现。后端 `AdminStatsController` 扩展为 4 条只读端点（`overview / timeline / top-users / content-health`），`AdminMapper.xml` 新增 6 条聚合 SQL，`AdminStatsServiceImpl` 在应用层补齐 timeline 缺失日期并做 `range` / `limit` 白名单校验；8 处 `@CacheEvict key = "'overview'"` 全部切换为 `allEntries = true`，确保新增缓存项随写路径同步失效。前端 `DashboardView.vue` 改造为四段式工作区（KPI / 内容增长趋势 / Top 活跃用户 + 课程分布 / 内容健康度），数据归一化抽到 `utils/admin-stats.ts` 纯函数层；`AdminLayout.vue` 通过 scoped CSS 视觉对齐 RuoYi-Vue-Plus，菜单数据与路由不变。新增 `AdminStatsControllerTest` 5 条 + `admin-stats.spec.ts` 10 条用例；后端 37/37、前端 30/30 全绿，type-check / build 通过。故事状态 `ready-for-dev` → `review`。
- 2026-05-31：通过 BMAD code review 三层对抗式评审（Blind Hunter / Edge Case Hunter / Acceptance Auditor），发现 2 条 decision-needed + 1 条 defer。评审收尾：(C1) 时区一致性接受风险延后处理；(A2) `AdminMapper.xml#listTopActiveUsers` 加 `where n.note_count is not null or c.comment_count is not null` 筛掉「注册但 0 笔记 0 评论」的死用户；后端 37/37 全绿。
- 2026-06-14：项目收口复核确认 Story 7.2 代码、测试、文档和 review follow-up 均已完成，故事状态 `review` → `done`。

## Review Findings

- [x] [Review][Defer] 时区一致性 — 应用层 vs DB 时区可能偏一天 [AdminStatsServiceImpl.java:58-95] — `LocalDate.now()` / `LocalDateTime.now()` 用 JVM 默认时区，SQL `date(create_time)` 用 DB 时区。spec Dev Notes 已声明「默认本地时区」为 known limitation。2026-05-31 评审决策：**接受风险（C1）**，当前 dev / 生产部署均在 +08:00 时区，跨时区部署时再处理；不在代码里加 TODO 以避免噪声。
- [x] [Review][Patch] Top 用户口径包含完全不活跃用户 [AdminMapper.xml:listTopActiveUsers] — `from user LEFT JOIN ...` 之前没有过滤注册即返回，极端情况下会包含 score=0 的死用户。2026-05-31 评审决策：**应用 patch（A2）**，SQL 加 `where n.note_count is not null or c.comment_count is not null`，让 LEFT JOIN 后两个聚合子查询的 user_id 至少有一个匹配上才保留，筛掉「注册但 0 笔记 0 评论」的用户；后端 37/37 全绿。
- [x] [Review][Defer] 「活跃用户占比」措辞容易误导 [AdminStatsContentHealthVO.activeUserRatio] — deferred；分母是历史总注册（含未登录用户），分子是近 30 天有发笔记或评论的去重用户。命名上看似「活跃 / 在册」，实际是「活跃 / 历史总注册」。当前不影响功能，仅在文档措辞层面可以补充注解。

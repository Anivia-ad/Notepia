# Story 5.2 后台统计接口与仪表盘

## 状态

`done`

## 目标

在已完成的 `/admin` 后台路由和布局中接入最小统计能力：后端提供受管理员保护的 `GET /api/admin/stats`，前端 `/admin/dashboard` 展示统计卡片和基础图表，帮助管理员快速了解平台内容规模与活跃情况。

## Story 边界

- 包含：后台统计接口、统计响应 VO、必要的 MyBatis XML 聚合查询、前端请求封装、后台仪表盘统计卡片、至少 1 个图表、加载态和失败态。
- 不包含：管理员删除笔记、管理员删除评论、课程 CRUD、AI 统计、导出报表、实时刷新、复杂图表工作台。
- 后台入口沿用 `Story 5.1` 已完成的 `/admin/login`、`/admin` 和前端管理员守卫；普通前台不需要新增可见后台入口。

## 验收标准

1. 后端提供 `GET /api/admin/stats`，接口位于 `/api/admin/**` 下，并继续经过 `JwtTokenAdminInterceptor` 保护。
2. 匿名访问统计接口返回 `401`，学生账号访问统计接口返回 `403`，管理员账号可获得成功响应。
3. 响应使用 `Result.success(data)` 包装，`data` 至少包含 4 个统计卡片所需字段，例如用户数、笔记数、评论数、总浏览量。
4. 后端统计 SQL 使用 MyBatis XML 或既有 Mapper 分层实现，复杂聚合不写在 Controller 中。
5. 前端新增或扩展后台 API 封装，`/admin/dashboard` 调用统计接口并展示至少 4 个统计卡片。
6. 仪表盘至少展示 1 个图表，可使用当前项目已具备或轻量可接受的前端实现；如需新增依赖，先确认依赖必要性。
7. 仪表盘具备加载态、失败态和空数据兜底展示。
8. API 行为变更同步更新 `docs/references/api-contracts.md`；如统计口径依赖 schema 字段，同步核对 `docs/generated/db-schema.md`。

## 建议任务

- [x] 后端统计接口
  - [x] 新增 `AdminStatsController`，提供 `GET /api/admin/stats`。
  - [x] 新增统计 Service 与响应 VO，避免 Controller 直接拼装复杂统计。
  - [x] 在 `AdminMapper.xml` 中实现用户数、笔记数、评论数、总浏览量和课程分布聚合查询。
  - [x] 确认接口继续命中 `/api/admin/**` 后端管理员保护。
- [x] 前端仪表盘接入
  - [x] 新增 `frontend/src/api/admin.ts` 与统计响应类型。
  - [x] 改造 `frontend/src/views/admin/DashboardView.vue`，替换原占位空态。
  - [x] 展示 4 个统计卡片，并提供 1 个课程笔记分布柱状图。
  - [x] 补齐加载态、失败态和空数据兜底。
- [x] 文档与验证
  - [x] 本轮同步更新 `docs/references/api-contracts.md` 等相关文档。
  - [x] 运行前端类型检查。
  - [ ] 后端测试仍受本地 Maven wrapper 启动失败限制，需在可用环境复跑。
  - [ ] 匿名、学生、管理员三类访问结果仍缺集中手工验收记录。

## 代码入口

- 后端权限入口：`backend/src/main/java/org/backend/utils/WebConfig.java`
- 后端管理员保护：`backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java`
- 后端测试控制器参考：`backend/src/main/java/org/backend/controller/AdminTestController.java`
- 统计 SQL 参考：`backend/src/main/resources/org/backend/mapper/AdminMapper.xml`
- 前端后台路由：`frontend/src/router/index.ts`
- 前端后台仪表盘：`frontend/src/views/admin/DashboardView.vue`
- 前端请求封装：`frontend/src/utils/request.ts`

## 验证建议

- `cd frontend; pnpm type-check`
- 后端按当前环境尝试运行测试；若 `mvnw.cmd test` 或系统 Maven 仍不可用，保留失败输出作为验收记录。

## 当前验收结论

- 2026-05-12 代码核对确认：`AdminStatsController`、`AdminStatsServiceImpl`、`AdminMapper.xml`、`frontend/src/api/admin.ts`、`frontend/src/types/admin.ts` 与 `frontend/src/views/admin/DashboardView.vue` 已共同形成后台统计闭环。
- 本轮验证：`cd frontend; pnpm type-check` 通过。
- 本轮限制：`cd backend; .\mvnw.cmd -q test` 未通过，失败原因为本地 Maven wrapper 启动异常，不是已确认的业务断言失败。


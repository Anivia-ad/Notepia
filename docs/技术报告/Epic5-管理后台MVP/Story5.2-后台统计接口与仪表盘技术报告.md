# Story 5.2 后台统计接口与仪表盘技术报告

## 用户视角实现流程概述

管理员完成后台登录后进入 `/admin/dashboard`。页面加载时自动请求后台统计接口，展示用户总数、笔记总数、评论总数和总浏览量四个统计卡片。页面下方用柱状图展示课程笔记分布，接口失败时显示错误提示，暂无数据时显示空态。

## 后端结构

- `backend/src/main/java/org/backend/controller/admin/AdminStatsController.java` 提供 `GET /api/admin/stats`。
- `AdminStatsController.status()` 只负责接收请求、记录日志、调用 `AdminStatsService.getStats()` 并返回 `Result.success(stats)`。
- `backend/src/main/java/org/backend/service/impl/AdminStatsServiceImpl.java` 负责组装 `AdminStatsVO`。
- `AdminStatsServiceImpl.getStats()` 使用 `@Cacheable(cacheNames = "adminStats", key = "'overview'")` 缓存后台概览。
- `backend/src/main/resources/org/backend/mapper/AdminMapper.xml` 承担统计 SQL，包括用户数、笔记数、评论数、总浏览量和课程笔记分布。
- `AdminStatsVO` 返回 `totalUsers`、`totalNotes`、`totalComments`、`totalViews`、`topCourses`。

## 前端结构

- `frontend/src/views/admin/DashboardView.vue` 在 `onMounted()` 中调用 `loadStats()`。
- `frontend/src/api/admin.ts` 通过 `getAdminStats()` 调用 `/admin/stats`。
- `frontend/src/types/admin.ts` 定义 `AdminStats` 和 `AdminCourseStatsItem`。
- `DashboardView.vue` 根据返回数据生成四个统计卡片。
- `DashboardView.vue` 使用 `BaseChart` 和 ECharts 配置渲染课程笔记分布柱状图。
- 页面包含 `loading`、`errorMessage`、空数据兜底和响应式卡片布局。
- `frontend/src/utils/request.ts` 识别 `/admin/` 请求并写入后台 token。

## 数据库

- `user` 表用于统计用户总数。
- `note` 表用于统计笔记总数和 `view_count` 总浏览量。
- `comment` 表用于统计评论总数。
- `course` 表与 `note` 表左连接，用于统计每门课程的笔记数量和浏览量。
- `AdminMapper.xml` 中课程分布按 `note_count desc, total_views desc, c.id asc` 排序，并限制前 8 门课程。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/admin/stats` | 返回后台统计概览，包含用户数、笔记数、评论数、总浏览量和课程维度分布 |

响应数据由 `Result.success(data)` 包装，`data.topCourses` 的元素包含 `courseId`、`courseName`、`noteCount`、`totalViews`。

## 权限

- `GET /api/admin/stats` 位于 `/api/admin/**` 下，由 `JwtTokenAdminInterceptor` 强制保护。
- 匿名请求没有后台 Bearer Token 时返回 `401`。
- 普通学生 token 或非管理员角色访问时返回 `403`。
- 前端 `/admin/dashboard` 配置 `meta.requireAuth` 和 `meta.requireAdmin`，未登录会跳转 `/admin/login`。

## 运行方式

- 后端启动后，确保数据库已执行 Flyway 迁移并存在 `user`、`note`、`comment`、`course` 表。
- 前端启动后，用管理员账号登录 `/admin/login`，再访问 `/admin/dashboard`。
- 可在浏览器开发者工具中观察 `GET /api/admin/stats`，请求头应包含 `Authorization: Bearer <admin token>`。

## 简化时序图

```mermaid
sequenceDiagram
    actor Admin as 管理员
    participant Dashboard as DashboardView
    participant AdminApi as admin.ts
    participant Request as request.ts
    participant Interceptor as JwtTokenAdminInterceptor
    participant Controller as AdminStatsController
    participant Service as AdminStatsServiceImpl
    participant Mapper as AdminMapper.xml
    participant DB as MySQL
    participant Chart as BaseChart

    Admin->>Dashboard: 打开 /admin/dashboard
    activate Dashboard
    Dashboard->>AdminApi: getAdminStats()
    activate AdminApi
    AdminApi->>Request: GET /admin/stats
    activate Request
    Request->>Request: 写入 adminUser Bearer Token
    Request->>Interceptor: GET /api/admin/stats
    activate Interceptor
    Interceptor->>Interceptor: 校验后台 JWT 和 role=1
    Interceptor->>Controller: 放行请求
    activate Controller
    Controller->>Service: getStats()
    activate Service
    Service->>Mapper: countUsers/countNotes/countComments/sumNoteViews/listTopCoursesByNoteCount
    activate Mapper
    Mapper->>DB: 执行聚合 SQL
    activate DB
    DB-->>Mapper: 统计结果
    deactivate DB
    Mapper-->>Service: 聚合数据
    deactivate Mapper
    Service-->>Controller: AdminStatsVO
    deactivate Service
    Controller-->>Request: Result.success(stats)
    deactivate Controller
    Interceptor-->>Request: 响应完成
    deactivate Interceptor
    Request-->>AdminApi: stats
    deactivate Request
    AdminApi-->>Dashboard: AdminStats
    deactivate AdminApi
    Dashboard->>Chart: 生成课程笔记分布配置
    activate Chart
    Chart-->>Admin: 展示卡片和柱状图
    deactivate Chart
    deactivate Dashboard
```

## 关键依据

- `backend/src/main/java/org/backend/controller/admin/AdminStatsController.java`
- `backend/src/main/java/org/backend/service/impl/AdminStatsServiceImpl.java`
- `backend/src/main/resources/org/backend/mapper/AdminMapper.xml`
- `backend/src/main/java/org/backend/vo/AdminStatsVO.java`
- `frontend/src/views/admin/DashboardView.vue`
- `frontend/src/api/admin.ts`
- `frontend/src/types/admin.ts`
- `frontend/src/utils/request.ts`
- `docs/references/api-contracts.md`
- `docs/references/permissions-matrix.md`

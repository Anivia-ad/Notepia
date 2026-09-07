# Story 7.2 更丰富的后台图表 技术报告

## 实现状态

部分实现。

当前代码已经实现后台统计概览和一个课程笔记分布柱状图：包括用户总数、笔记总数、评论总数、总浏览量，以及按笔记数量排序的前 8 门课程。Story 目标中的“更多趋势图和分布图”没有完整落地；当前没有时间趋势统计接口，没有新增用户趋势、笔记发布趋势、评论趋势或浏览趋势图。

## 用户视角实现流程概述

管理员进入后台首页后，页面会自动加载统计数据。页面上方展示用户、笔记、评论、浏览量四个统计卡片，下方展示“课程笔记分布”柱状图。当前图表只展示课程维度的笔记数量，不支持切换时间范围，也没有趋势折线图。

## 后端结构

- `backend/src/main/java/org/backend/controller/admin/AdminStatsController.java`
  - `GET /api/admin/stats` 后台统计入口。
- `backend/src/main/java/org/backend/service/AdminStatsService.java`
  - 定义后台统计服务接口。
- `backend/src/main/java/org/backend/service/impl/AdminStatsServiceImpl.java`
  - 组装 `AdminStatsVO`。
  - 使用 `@Cacheable(cacheNames = "adminStats", key = "'overview'")` 缓存统计结果。
  - 调用 `AdminMapper` 聚合用户、笔记、评论、浏览量和课程 Top 数据。
- `backend/src/main/java/org/backend/mapper/AdminMapper.java`
  - 定义统计查询 Mapper 方法。
- `backend/src/main/resources/org/backend/mapper/AdminMapper.xml`
  - `countUsers()`：统计用户数。
  - `countNotes()`：统计笔记数。
  - `countComments()`：统计评论数。
  - `sumNoteViews()`：统计所有笔记浏览量。
  - `listTopCoursesByNoteCount()`：按课程聚合笔记数和浏览量，取前 8。
- `backend/src/main/java/org/backend/vo/AdminStatsVO.java`
  - 返回统计概览：`totalUsers`、`totalNotes`、`totalComments`、`totalViews`、`topCourses`。
- `backend/src/main/java/org/backend/vo/AdminCourseStatsItemVO.java`
  - 课程维度统计项：`courseId`、`courseName`、`noteCount`、`totalViews`。

## 前端结构

- `frontend/src/views/admin/DashboardView.vue`
  - 后台仪表盘页面。
  - 调用 `getAdminStats()` 加载统计数据。
  - 使用 `overviewCards` 渲染四个统计卡片。
  - 使用 `courseChartOption` 生成 ECharts 柱状图配置。
  - 图表当前只使用 `topCourses.noteCount`，未展示 `totalViews`。
- `frontend/src/components/BaseChart.vue`
  - ECharts 通用封装。
  - 当前注册了 `BarChart`、`LineChart`、`PieChart`，但 Dashboard 实际只使用柱状图。
  - 监听 `option` 和 `loading`，支持 `ResizeObserver` 自适应。
- `frontend/src/api/admin.ts`
  - `getAdminStats()` 调用 `GET /admin/stats`。
- `frontend/src/types/admin.ts`
  - `AdminStats` 和 `AdminCourseStatsItem` 类型与后端 VO 对齐。
- `frontend/src/router/index.ts`
  - `/admin/dashboard` 已注册为后台首页。

## 数据库

当前统计直接读取既有业务表，没有新增统计表或图表配置表。

- `user`
  - `count(*)` 统计用户总数。
- `note`
  - `count(*)` 统计笔记总数。
  - `sum(view_count)` 统计总浏览量。
  - 与 `course` 左连接后聚合课程笔记数量和浏览量。
- `comment`
  - `count(*)` 统计评论总数。
- `course`
  - 与 `note` 左连接，生成课程维度 Top 8 数据。

当前没有按日期分组的趋势 SQL，也没有物化统计快照。

## 接口

| 方法 | 路径 | 权限 | 当前状态 | 说明 |
| --- | --- | --- | --- | --- |
| `GET` | `/api/admin/stats` | 管理员 | 已实现 | 返回统计卡片数据和课程 Top 8 |

响应示例字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `totalUsers` | number | 用户总数 |
| `totalNotes` | number | 笔记总数 |
| `totalComments` | number | 评论总数 |
| `totalViews` | number | 笔记总浏览量 |
| `topCourses` | array | 课程维度统计项 |

未实现接口事实：

- 当前没有 `/api/admin/stats/trends`。
- 当前没有按日期、周、月维度聚合的后台统计接口。
- 当前没有图表筛选参数，例如 `startDate`、`endDate`、`range`。

## 权限

- `GET /api/admin/stats` 属于 `/api/admin/**`。
- 后端由 `JwtTokenAdminInterceptor` 强制要求管理员 JWT。
- 前端 `/admin/dashboard` 使用 `requireAuth` 和 `requireAdmin` 做体验级守卫。
- 匿名用户和学生用户不能访问后台统计接口。

## 运行方式

后端：

```powershell
cd backend
./mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=dev
```

前端：

```powershell
cd frontend
pnpm install
pnpm dev
```

统计接口依赖 MySQL 业务表数据；`AdminStatsServiceImpl` 还使用 Spring Cache，项目已有 Redis 缓存配置时会进入缓存链路。

## 简化时序图

```mermaid
sequenceDiagram
    autonumber
    actor Admin as 管理员
    participant Page as DashboardView
    participant Api as admin.ts
    participant Interceptor as JwtTokenAdminInterceptor
    participant Controller as AdminStatsController
    participant Service as AdminStatsServiceImpl
    participant Mapper as AdminMapper.xml
    participant DB as MySQL
    participant Chart as BaseChart/ECharts

    Admin->>Page: 进入后台首页
    activate Page
    Page->>Api: getAdminStats()
    activate Api
    Api->>Interceptor: GET /api/admin/stats
    activate Interceptor
    alt 未登录或非管理员
        Interceptor-->>Api: 401 或 403
        Api-->>Page: 显示错误或跳转登录
    else 管理员校验通过
        Interceptor->>Controller: 放行请求
        activate Controller
        Controller->>Service: getStats()
        activate Service
        Service->>Mapper: countUsers/countNotes/countComments/sumNoteViews/listTopCourses
        activate Mapper
        Mapper->>DB: 聚合 user/note/comment/course
        activate DB
        DB-->>Mapper: 聚合结果
        deactivate DB
        Mapper-->>Service: 返回统计数据
        deactivate Mapper
        Service-->>Controller: AdminStatsVO
        deactivate Service
        Controller-->>Api: Result.success(stats)
        deactivate Controller
        Api-->>Page: AdminStats
        Page->>Chart: 传入柱状图 option
        activate Chart
        Chart-->>Page: 渲染课程笔记分布
        deactivate Chart
    end
    deactivate Interceptor
    deactivate Api
    Page-->>Admin: 展示统计卡片和课程柱状图
    deactivate Page
```

## 关键依据

- `backend/src/main/java/org/backend/controller/admin/AdminStatsController.java`
- `backend/src/main/java/org/backend/service/impl/AdminStatsServiceImpl.java`
- `backend/src/main/java/org/backend/vo/AdminStatsVO.java`
- `backend/src/main/java/org/backend/vo/AdminCourseStatsItemVO.java`
- `backend/src/main/resources/org/backend/mapper/AdminMapper.xml`
- `frontend/src/views/admin/DashboardView.vue`
- `frontend/src/components/BaseChart.vue`
- `frontend/src/api/admin.ts`
- `frontend/src/types/admin.ts`
- `docs/references/api-contracts.md`

# Story 2.1 课程列表前后端联通技术报告

## 模块概述

Story 2.1 覆盖公开课程列表浏览闭环：前端 `/courses` 页面加载后请求课程列表，后端 `GET /api/course` 从 MySQL `course` 表读取课程基础信息，并通过统一 `Result` 响应返回给前端展示。

当前链路以公开浏览为目标，不要求登录态。课程列表也是后续笔记筛选、发布笔记课程归属和课程维度浏览的基础入口。

## 用户视角实现流程概述

用户进入 `/courses` 后，页面自动拉取课程数据并展示课程卡片。用户不需要登录即可看到课程名称和院系信息。点击某个课程的“查看笔记”按钮后，前端会带着 `courseId` 跳转到 `/notes`，由笔记列表页继续按课程筛选笔记。

## 代码事实

- 后端公开接口为 `GET /api/course`，控制器为 `CourseController.list()`。
- 课程服务接口为 `CourseService.list()`，实现类为 `CourseServiceImpl.list()`。
- `CourseServiceImpl.list()` 已添加 `@Cacheable(cacheNames = "course", key = "'list'")`，课程列表会走 Spring Cache，当前缓存类型配置为 Redis。
- 数据访问入口为 `CourseMapper.findAll()`。
- MyBatis XML SQL 为 `select id, name, department, create_time, update_time from course;`。
- `application.yml` 已开启 `map-underscore-to-camel-case: true`，因此 `create_time`、`update_time` 自动映射为 `Course.createTime`、`Course.updateTime`。
- 前端课程 API 封装为 `frontend/src/api/course.ts` 的 `listCourse()`。
- Axios 实例 `frontend/src/utils/request.ts` 使用 `baseURL: '/api'`，因此 `get<Course[]>('/course')` 实际请求路径为 `/api/course`。
- `/courses` 路由加载 `CourseListView.vue`，首页 `/` 重定向到 `/courses`。

## 后端结构

后端代码按 Controller、Service、Mapper、XML 分层：

- `backend/src/main/java/org/backend/controller/CourseController.java`
  - 类级路径：`@RequestMapping("/api/course")`
  - 方法映射：`@GetMapping`
  - 调用：`courseService.list()`
  - 返回：`Result.success(courseList)`
  - 日志：`log.info("查询全部课程信息：")`

- `backend/src/main/java/org/backend/service/CourseService.java`
  - 定义 `List<Course> list()`，表示查询全部课程列表。

- `backend/src/main/java/org/backend/service/impl/CourseServiceImpl.java`
  - 注入 `CourseMapper`。
  - `list()` 方法调用 `courseMapper.findAll()`。
  - 使用 `@Cacheable(cacheNames = "course", key = "'list'")` 缓存查询结果。

- `backend/src/main/java/org/backend/mapper/CourseMapper.java`
  - 使用 `@Mapper` 声明 MyBatis Mapper。
  - `findAll()` 查询全部课程。
  - `countById(Integer courseId)` 当前也在该 Mapper 中，用于笔记发布、编辑时校验课程存在，但不是 Story 2.1 课程列表主链路。

- `backend/src/main/resources/org/backend/mapper/CourseMapper.xml`
  - `findAll` 返回 `org.backend.entity.Course`。
  - 查询字段为 `id`、`name`、`department`、`create_time`、`update_time`。

## 前端结构

前端课程列表由路由、API 封装、类型定义和页面视图组成：

- `frontend/src/router/index.ts`
  - `/` 重定向到 `/courses`。
  - `/courses` 路由名为 `courses`，组件懒加载 `@/views/courses/CourseListView.vue`。
  - `/courses` 没有 `requireAuth` 元信息，属于公开页面。

- `frontend/src/api/course.ts`
  - 导入 `Course` 类型和统一 `get` 方法。
  - `listCourse = () => get<Course[]>('/course')`。

- `frontend/src/types/course.ts`
  - `Course` 字段为 `id`、`name`、`department`、`createTime`、`updateTime`。

- `frontend/src/views/courses/CourseListView.vue`
  - 使用 `ref<Course[]>([])` 保存课程列表。
  - 使用 `loading` 控制骨架屏。
  - 使用 `errorMessage` 展示错误提示。
  - `onMounted()` 时调用 `loadCourses()`。
  - `loadCourses()` 内部调用 `listCourse()`，成功后写入 `courses.value`，失败后展示错误消息。
  - 页面使用 Element Plus `el-alert`、`el-skeleton`、`el-empty` 和 `el-button`。
  - 课程卡片展示 `course.name` 与 `course.department`。
  - “查看笔记”按钮跳转 `/notes?courseId=<course.id>`，把课程 ID 传递给笔记列表页做筛选。

## 数据库

数据库使用 MySQL，数据源 schema 名为 `notes`。`application.yml` 中 JDBC URL 包含 `useUnicode=true&characterEncoding=utf-8`。

课程表来自 Flyway 初始化脚本 `backend/src/main/resources/db/migration/V1__init_schema.sql`：

```sql
CREATE TABLE `course` (
  `id` int unsigned NOT NULL AUTO_INCREMENT COMMENT '课程ID',
  `name` varchar(100) NOT NULL COMMENT '课程名称',
  `department` varchar(100) NOT NULL COMMENT '院系/学院',
  `create_time` datetime NOT NULL COMMENT '创建时间',
  `update_time` datetime NOT NULL COMMENT '更新时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_course_name_department` (`name`,`department`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='课程表';
```

`Course` 实体字段如下：

| 字段 | Java 类型 | 数据库字段 |
| --- | --- | --- |
| `id` | `Integer` | `id` |
| `name` | `String` | `name` |
| `department` | `String` | `department` |
| `createTime` | `LocalDateTime` | `create_time` |
| `updateTime` | `LocalDateTime` | `update_time` |

初始化脚本已插入演示课程数据，包含计算机科学与技术学院、软件学院、人工智能学院、演示学院等课程记录。

## 接口

### GET /api/course

请求参数：无。

认证要求：无，公开可访问。

后端处理链路：

```text
CourseController.list()
  -> CourseServiceImpl.list()
  -> CourseMapper.findAll()
  -> CourseMapper.xml select findAll
  -> course 表
```

响应结构使用统一 `Result<T>`：

```json
{
  "code": 1,
  "message": "success",
  "data": [
    {
      "id": 1,
      "name": "计算机科学导论",
      "department": "计算机科学与技术学院",
      "createTime": "2026-03-23T19:13:56",
      "updateTime": "2026-03-23T19:13:56"
    }
  ]
}
```

前端 `get<T>()` 会检查 `result.code`：当 `code === 1` 时返回 `result.data`，否则抛出错误并通过 Element Plus 展示提示。

## 权限

- `GET /api/course` 是公开浏览接口，不属于 `/api/user/**` 或 `/api/admin/**`。
- 前端 `/courses` 路由没有 `requireAuth`，匿名用户可访问。
- 请求拦截器会在存在本地登录用户 token 时自动带上 `Authorization: Bearer <token>`，但课程列表接口不依赖该请求头。
- 项目权限规则中 `/api/admin/**` 必须由后端拦截器保护；Story 2.1 不涉及管理端课程接口。

## 运行方式

后端运行前需要准备 MySQL `notes` 数据库，并配置数据库账号密码。项目使用 Flyway，启动后会执行 `backend/src/main/resources/db/migration` 下的迁移脚本。

后端启动：

```powershell
cd D:\Project\Java\springboot-quickstart\SaaS\backend
$env:DB_USER = "你的数据库用户名"
$env:DB_PASSWORD = "你的数据库密码"
mvn spring-boot:run
```

前端使用 pnpm：

```powershell
cd D:\Project\Java\springboot-quickstart\SaaS\frontend
pnpm install
pnpm dev
```

Vite 开发服务器默认打开 `http://localhost:5173`，`frontend/vite.config.ts` 已配置 `/api` 代理到 `http://localhost:8080`。浏览器访问 `http://localhost:5173/courses` 时，前端请求 `/api/course`，由代理转发给后端。

## 时序图

```mermaid
sequenceDiagram
    actor Visitor as 匿名访问者
    participant View as CourseListView.vue
    participant Api as frontend/src/api/course.ts
    participant Request as utils/request.ts
    participant Controller as CourseController
    participant Service as CourseServiceImpl
    participant Cache as Redis Cache
    participant Mapper as CourseMapper
    participant DB as MySQL course 表

    Visitor->>View: 访问 /courses
    activate View
    View->>View: onMounted() 调用 loadCourses()
    View->>Api: listCourse()
    activate Api
    Api->>Request: get<Course[]>('/course')
    activate Request
    Request->>Controller: GET /api/course
    activate Controller
    Controller->>Service: list()
    activate Service
    Service->>Cache: 读取 course::list
    activate Cache
    alt 缓存命中
        Cache-->>Service: List<Course>
    else 缓存未命中
        Cache-->>Service: 未命中
        deactivate Cache
        Service->>Mapper: findAll()
        activate Mapper
        Mapper->>DB: select id, name, department, create_time, update_time from course
        activate DB
        DB-->>Mapper: 课程记录
        deactivate DB
        Mapper-->>Service: List<Course>
        deactivate Mapper
        Service->>Cache: 写入 course::list
        activate Cache
        Cache-->>Service: 写入完成
    end
    deactivate Cache
    Service-->>Controller: List<Course>
    deactivate Service
    Controller-->>Request: Result.success(courseList)
    deactivate Controller
    Request-->>Api: Course[]
    deactivate Request
    Api-->>View: Course[]
    deactivate Api
    View->>View: 渲染课程卡片 / 空态 / 错误态
    deactivate View
```

## 相关文件

- `backend/src/main/java/org/backend/controller/CourseController.java`
- `backend/src/main/java/org/backend/service/CourseService.java`
- `backend/src/main/java/org/backend/service/impl/CourseServiceImpl.java`
- `backend/src/main/java/org/backend/mapper/CourseMapper.java`
- `backend/src/main/resources/org/backend/mapper/CourseMapper.xml`
- `backend/src/main/java/org/backend/entity/Course.java`
- `backend/src/main/java/org/backend/entity/Result.java`
- `backend/src/main/resources/application.yml`
- `backend/src/main/resources/db/migration/V1__init_schema.sql`
- `frontend/src/views/courses/CourseListView.vue`
- `frontend/src/api/course.ts`
- `frontend/src/types/course.ts`
- `frontend/src/utils/request.ts`
- `frontend/src/router/index.ts`
- `frontend/vite.config.ts`

## 当前限制

- `GET /api/course` 当前不支持分页、关键词搜索、院系筛选或排序参数，返回全部课程。
- `CourseMapper.findAll()` SQL 未显式 `order by`，实际顺序依赖数据库返回顺序。
- 课程列表页只展示课程名称和院系，不展示课程下笔记数量。
- 课程列表页点击“查看笔记”只传递 `courseId`，课程名称不会随 query 传递到 `/notes`。
- 课程列表公开接口没有细粒度权限控制，这是当前公开浏览设计，不是缺陷。
- 课程列表缓存依赖 Redis；如果 Redis 未启动或配置不可用，后端启动或接口访问可能受 Spring Cache 配置影响。
- 当前 Story 2.1 只覆盖公开课程列表联通，不覆盖后台课程管理接口 `/api/admin/course`。
- 本报告基于代码扫描整理，未在本次报告编写过程中启动前后端服务进行接口实测。

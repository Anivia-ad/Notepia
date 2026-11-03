# Story 7.1 后台课程 CRUD 技术报告

## 实现状态

已实现。

当前代码已经提供后台课程分页查询、院系列表查询、新增、修改、删除能力。前端 `/admin/courses` 页面已接入真实接口；批量删除是前端逐条调用单课程删除接口，不存在独立批量删除 API。

## 用户视角实现流程概述

管理员登录后台后进入“课程管理”页面，可以按课程名称搜索课程列表，也可以新增课程、修改课程名称和院系。删除课程时前端会弹出确认框，后端会检查该课程下是否仍有关联笔记；如果有关联笔记，删除会被拒绝并返回业务提示。批量删除时，页面会逐门课程调用删除接口，并汇总成功和失败结果。

## 后端结构

- `backend/src/main/java/org/backend/controller/admin/AdminCourseController.java`
  - `GET /api/admin/course`：分页查询课程。
  - `GET /api/admin/course/departments`：查询已有院系列表。
  - `POST /api/admin/course/add`：新增课程。
  - `PUT /api/admin/course/{id}`：修改课程。
  - `DELETE /api/admin/course/{id}`：删除课程。
- `backend/src/main/java/org/backend/service/AdminCourseService.java`
  - 定义课程后台管理服务接口。
- `backend/src/main/java/org/backend/service/impl/AdminCourseServiceImpl.java`
  - 使用 `PageHelper` 做分页。
  - 新增时写入 `createTime`、`updateTime`。
  - 修改时检查同名同院系组合是否被其他课程占用。
  - 删除时先统计该课程关联笔记数量，存在关联笔记时抛出 `BusinessException`。
- `backend/src/main/java/org/backend/mapper/AdminCourseMapper.java`
  - 定义后台课程 Mapper 方法。
- `backend/src/main/resources/org/backend/mapper/AdminCourseMapper.xml`
  - 包含课程分页、院系列表、新增、修改、删除、重复校验和关联笔记数量统计 SQL。
- `backend/src/main/java/org/backend/dto/CourseDTO.java`
  - 使用 `@NotBlank` 和 `@Size(max = 100)` 校验课程名称、院系。
- `backend/src/main/java/org/backend/dto/CoursesPageQueryDTO.java`
  - 承载后台课程分页查询参数：`name`、`page`、`pageSize`。

## 前端结构

- `frontend/src/views/admin/AdminCoursesView.vue`
  - 后台课程管理页面。
  - 支持课程名称筛选、分页、新增、修改、删除、前端批量删除。
  - 新增和编辑弹窗会加载已有院系列表作为下拉选项。
  - 批量删除通过循环调用 `adminDeleteCourse(course.id)` 实现。
- `frontend/src/api/admin.ts`
  - `adminListCourse()` 调用 `GET /admin/course`。
  - `adminListCourseDepartments()` 调用 `GET /admin/course/departments`。
  - `adminAddCourse()` 调用 `POST /admin/course/add`。
  - `adminUpdateCourse()` 调用 `PUT /admin/course/{id}`。
  - `adminDeleteCourse()` 调用 `DELETE /admin/course/{id}`，并设置 `silentError: true` 便于页面自定义删除失败提示。
- `frontend/src/router/index.ts`
  - `/admin/courses` 已注册为后台子路由，并带有 `requireAuth`、`requireAdmin` 元信息。
- `frontend/src/types/course.ts`
  - 复用 `Course` 类型承载课程列表数据。

## 数据库

主要涉及 `course` 和 `note` 表。

- `course`
  - `id`：课程主键。
  - `name`：课程名称。
  - `department`：院系。
  - `create_time`、`update_time`：由应用层写入。
  - 唯一约束：`uk_course_name_department(name, department)`。
- `note`
  - `course_id` 关联 `course.id`。
  - 后台删除课程前通过 `countNotesByCourseId()` 查询是否存在关联笔记。

当前代码没有后台课程软删除字段，也没有独立的课程审计表。

## 接口

| 方法 | 路径 | 权限 | 当前状态 | 说明 |
| --- | --- | --- | --- | --- |
| `GET` | `/api/admin/course` | 管理员 | 已实现 | 分页查询课程，支持 `name` 模糊筛选 |
| `GET` | `/api/admin/course/departments` | 管理员 | 已实现 | 查询已有院系列表 |
| `POST` | `/api/admin/course/add` | 管理员 | 已实现 | 新增课程 |
| `PUT` | `/api/admin/course/{id}` | 管理员 | 已实现 | 修改课程 |
| `DELETE` | `/api/admin/course/{id}` | 管理员 | 已实现 | 删除课程，若有关联笔记则业务失败 |

响应统一使用 `Result` 包装。业务失败由 `GlobalExceptionHandler` 捕获 `BusinessException` 后返回 `Result.error(message)`。

## 权限

- 后端强制边界是 `/api/admin/**`。
- `WebConfig` 将 `/api/admin/**` 纳入 `JwtTokenAdminInterceptor`。
- `JwtTokenAdminInterceptor` 校验管理员 JWT，并要求角色为 `1`。
- 前端 `/admin/courses` 的路由守卫只负责体验层拦截，不能替代后端权限。
- 普通学生或匿名用户不能调用后台课程接口。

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

本地开发时 Vite 通过 `/api` 代理到 `http://localhost:8080`。

## 简化时序图

```mermaid
sequenceDiagram
    autonumber
    actor Admin as 管理员
    participant Page as AdminCoursesView
    participant Api as frontend/src/api/admin.ts
    participant Interceptor as JwtTokenAdminInterceptor
    participant Controller as AdminCourseController
    participant Service as AdminCourseServiceImpl
    participant Mapper as AdminCourseMapper.xml
    participant DB as MySQL

    Admin->>Page: 打开课程管理或提交 CRUD 操作
    activate Page
    Page->>Api: 调用后台课程 API
    activate Api
    Api->>Interceptor: Authorization: Bearer adminToken
    activate Interceptor
    alt 未登录或非管理员
        Interceptor-->>Api: 401 或 403
        Api-->>Page: 显示登录过期或无权限
    else 管理员校验通过
        Interceptor->>Controller: 放行 /api/admin/course/**
        activate Controller
        Controller->>Service: list/add/update/delete
        activate Service
        alt 删除课程
            Service->>Mapper: countNotesByCourseId(id)
            activate Mapper
            Mapper->>DB: 查询关联笔记数量
            activate DB
            DB-->>Mapper: noteCount
            deactivate DB
            Mapper-->>Service: noteCount
            deactivate Mapper
            alt noteCount > 0
                Service-->>Controller: 抛出 BusinessException
            else 无关联笔记
                Service->>Mapper: delete(id)
                activate Mapper
                Mapper->>DB: delete from course
                activate DB
                DB-->>Mapper: 删除结果
                deactivate DB
                Mapper-->>Service: 完成
                deactivate Mapper
                Service-->>Controller: 完成
            end
        else 查询或新增或修改
            Service->>Mapper: 执行对应 SQL
            activate Mapper
            Mapper->>DB: 读写 course
            activate DB
            DB-->>Mapper: 查询或写入结果
            deactivate DB
            Mapper-->>Service: 返回结果
            deactivate Mapper
            Service-->>Controller: 返回业务结果
        end
        deactivate Service
        Controller-->>Api: Result
        deactivate Controller
        Api-->>Page: 返回数据或业务错误
    end
    deactivate Interceptor
    deactivate Api
    Page-->>Admin: 刷新表格或显示提示
    deactivate Page
```

## 关键依据

- `backend/src/main/java/org/backend/controller/admin/AdminCourseController.java`
- `backend/src/main/java/org/backend/service/impl/AdminCourseServiceImpl.java`
- `backend/src/main/resources/org/backend/mapper/AdminCourseMapper.xml`
- `backend/src/main/java/org/backend/dto/CourseDTO.java`
- `backend/src/main/java/org/backend/dto/CoursesPageQueryDTO.java`
- `frontend/src/views/admin/AdminCoursesView.vue`
- `frontend/src/api/admin.ts`
- `frontend/src/router/index.ts`
- `docs/references/api-contracts.md`
- `docs/generated/db-schema.md`

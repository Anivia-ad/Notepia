# Story 7.3 全局异常处理优化 技术报告

## 实现状态

部分实现。

当前后端已经有 `GlobalExceptionHandler` 和 `BusinessException`，能够统一处理业务异常、参数校验异常、数据库唯一约束冲突、Redis 连接异常、邮件异常和兜底异常。前端 `request.ts` 也统一处理 `Result.code !== 1`、`401`、`403` 和普通请求失败。

但“异常处理优化”没有完全体系化：业务异常和参数异常当前仍通过 `Result.error(...)` 返回业务失败结构，不区分 HTTP 业务状态码；后端没有错误码枚举；前端没有按业务错误码做细分处理；也没有请求链路 ID 或统一错误追踪字段。

## 用户视角实现流程概述

当用户或管理员提交非法数据、权限不足或触发业务限制时，页面会收到统一错误提示。例如课程重复、课程有关联笔记无法删除、登录过期、无权限访问等都会显示为前端消息提示。对用户来说，不需要理解后端异常类型，只会看到页面给出的中文错误说明。

## 后端结构

- `backend/src/main/java/org/backend/exception/GlobalExceptionHandler.java`
  - 使用 `@RestControllerAdvice` 全局捕获异常。
  - 捕获 `BusinessException`，返回业务提示。
  - 捕获 `MethodArgumentNotValidException`、`BindException`、`ConstraintViolationException`，返回参数校验提示。
  - 捕获 `DuplicateKeyException`，返回“数据已存在”。
  - 捕获 `RedisConnectionFailureException`，返回验证码服务不可用提示。
  - 捕获 `MailException`，返回邮件服务不可用提示。
  - 捕获通用 `Exception`，记录错误日志并返回“服务器异常”。
- `backend/src/main/java/org/backend/exception/BusinessException.java`
  - 业务异常基础类型，支持 message 和 cause。
- `backend/src/main/java/org/backend/entity/Result.java`
  - 统一响应结构：`code`、`message`、`data`。
  - `Result.success()` 和 `Result.success(data)` 表示成功。
  - `Result.error(message)` 表示失败，`code = 0`。
- 业务侧使用示例
  - `AdminCourseServiceImpl.update()` 在课程名称和院系组合重复时抛出 `BusinessException`。
  - `AdminCourseServiceImpl.delete()` 在课程下仍有关联笔记时抛出 `BusinessException`。

## 前端结构

- `frontend/src/utils/request.ts`
  - Axios 实例统一设置 `baseURL: '/api'` 和 `timeout: 5000`。
  - 请求拦截器根据 URL 是否以 `/admin/` 开头选择管理员 Token 或普通用户 Token。
  - 响应拦截器处理 HTTP `401`：清理登录态并跳转对应登录页。
  - 响应拦截器处理 HTTP `403`：提示无权限。
  - `get/post/put/del` 封装统一解析 `ApiResult<T>`。
  - 当 `result.code !== 1` 时显示后端 `message` 并抛出 `Error`。
  - 支持 `silentError`，允许页面自行处理错误消息。
- 使用示例
  - `AdminCoursesView.vue` 删除课程时调用 `adminDeleteCourse(..., silentError: true)`，并在页面内展示更具体的删除失败提示。

## 数据库

Story 7.3 不新增数据库表，也不修改 schema。

当前异常处理与数据库相关的事实：

- `DuplicateKeyException` 会被统一捕获并返回“数据已存在”。
- 课程表存在 `uk_course_name_department(name, department)` 唯一约束。
- 后台课程修改在 Service 层先主动检查重复，避免直接依赖数据库唯一约束错误。
- 后台课程删除前会检查 `note.course_id` 关联数量，避免删除仍有关联笔记的课程。

## 接口

异常处理不是单独业务接口，而是覆盖所有控制器返回。

统一响应结构：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `code` | number | `1` 成功，`0` 失败 |
| `message` | string | 成功或错误消息 |
| `data` | any | 成功载荷 |

当前错误处理事实：

| 场景 | 后端处理 | 前端处理 |
| --- | --- | --- |
| 业务异常 | `BusinessException` -> `Result.error(message)` | `result.code !== 1` 后提示 message |
| 参数校验异常 | 校验异常 -> `Result.error(message)` | 显示 message |
| 唯一约束冲突 | `DuplicateKeyException` -> `Result.error("数据已存在")` | 显示 message |
| Redis 异常 | `RedisConnectionFailureException` -> 验证码服务不可用 | 显示 message |
| 邮件异常 | `MailException` -> 邮件服务不可用 | 显示 message |
| 未登录 | 拦截器返回 HTTP `401` | 清理登录态并跳转登录页 |
| 无管理员权限 | 拦截器返回 HTTP `403` | 显示无权限 |
| 未预期异常 | `Exception` -> `Result.error("服务器异常")` | 显示 message |

未实现事实：

- 当前没有统一错误码枚举。
- 当前没有每类业务错误的稳定 `errorCode` 字段。
- 当前没有全局异常处理层主动设置不同 HTTP 状态码。
- 当前没有请求链路 ID 返回给前端。

## 权限

- 全局异常处理本身不负责鉴权。
- `/api/user/**` 权限由 `JwtTokenUserInterceptor` 负责。
- `/api/admin/**` 权限由 `JwtTokenAdminInterceptor` 负责。
- 鉴权失败直接返回 HTTP `401` 或 `403`，由前端响应拦截器统一处理。
- Service 层业务权限失败，例如资源归属校验失败，会通过业务异常或业务失败结果返回给前端。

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

异常处理需要通过实际接口触发验证，例如提交空课程名称、删除有关联笔记的课程、使用学生 Token 访问后台接口等。

## 简化时序图

```mermaid
sequenceDiagram
    autonumber
    actor User as 用户/管理员
    participant Page as 前端页面
    participant Request as request.ts
    participant Interceptor as JWT 拦截器
    participant Controller as Controller
    participant Service as Service
    participant Handler as GlobalExceptionHandler

    User->>Page: 提交请求
    activate Page
    Page->>Request: get/post/put/del
    activate Request
    Request->>Interceptor: 携带 Token 访问 API
    activate Interceptor
    alt Token 无效或权限不足
        Interceptor-->>Request: HTTP 401 或 403
        Request-->>Page: 清理登录态/显示无权限
    else 鉴权通过或公开接口
        Interceptor->>Controller: 放行请求
        activate Controller
        Controller->>Service: 执行业务逻辑
        activate Service
        alt 业务或校验异常
            Service--xHandler: 抛出异常
            deactivate Service
            activate Handler
            Handler-->>Request: Result.error(message)
            deactivate Handler
            deactivate Controller
            Request-->>Page: result.code !== 1，抛出 Error
        else 正常完成
            Service-->>Controller: 返回业务数据
            deactivate Service
            Controller-->>Request: Result.success(data)
            deactivate Controller
            Request-->>Page: 返回 data
        end
    end
    deactivate Interceptor
    deactivate Request
    Page-->>User: 展示成功结果或错误提示
    deactivate Page
```

## 关键依据

- `backend/src/main/java/org/backend/exception/GlobalExceptionHandler.java`
- `backend/src/main/java/org/backend/exception/BusinessException.java`
- `backend/src/main/java/org/backend/entity/Result.java`
- `backend/src/main/java/org/backend/service/impl/AdminCourseServiceImpl.java`
- `frontend/src/utils/request.ts`
- `frontend/src/views/admin/AdminCoursesView.vue`
- `docs/references/api-contracts.md`
- `docs/references/permissions-matrix.md`

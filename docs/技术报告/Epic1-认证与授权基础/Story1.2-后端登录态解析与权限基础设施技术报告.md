# Story 1.2 后端登录态解析与权限基础设施技术报告

## 用户视角实现流程概述

用户登录后访问需要登录的页面时，前端请求拦截器会从本地登录态中取出 token 并写入 `Authorization` 请求头。后端拦截器先提取 Bearer token，再用对应的用户端或管理端密钥解析 JWT，校验 `tokenType`、`userId` 和 `role` 后把当前用户写入 `UserContextHolder`。业务处理完成后，拦截器在请求结束阶段清理 ThreadLocal，避免本次请求的登录态影响后续请求。

## 模块概述

Story 1.2 对应的是项目登录态解析与权限基础设施，不负责完整业务登录页面本身，而是负责让后端受保护接口能从请求头解析 JWT、校验 token 类型、把当前用户写入请求上下文，并在请求结束后清理上下文。

当前代码已经形成两条认证链路：

- 用户端链路：`/api/user/**` 由 `JwtTokenUserInterceptor` 保护，使用用户端 JWT 密钥和 `tokenType=user`。
- 管理端链路：`/api/admin/**` 由 `JwtTokenAdminInterceptor` 保护，使用管理端 JWT 密钥和 `tokenType=admin`，并强制 `role = 1`。

前端当前通过 Axios 请求拦截器统一注入 `Authorization: Bearer <token>`。普通前台接口读取 `loginUser`，后台接口读取 `adminUser`。

## 代码事实

- `AuthTokenResolver` 只从 `Authorization` 请求头解析 token，且只接受 `Bearer ` 前缀。
- `JwtUtils` 维护用户端与管理端两套签名密钥、TTL 和 token 解析方法。
- `JwtUtils.generateUserToken()` 会向 claims 写入 `tokenType=user`。
- `JwtUtils.generateAdminToken()` 会向 claims 写入 `tokenType=admin`。
- `JwtUtils.parseUserToken()` 和 `parseAdminToken()` 会校验 `tokenType`，避免用户 token 与后台 token 混用。
- JWT claims 当前至少包含 `userId` 和 `role`。
- `JwtTokenUserInterceptor` 在 `preHandle()` 中解析 token，读取 `userId` 与 `role`，写入 `UserContextHolder`。
- `JwtTokenAdminInterceptor` 在 `preHandle()` 中解析后台 token，读取 `userId` 与 `role`，并要求 `role == 1`。
- 两个拦截器都在 `afterCompletion()` 调用 `UserContextHolder.clear()`，避免 ThreadLocal 泄漏到后续请求。
- 鉴权失败响应由 `AuthResponseWriter` 写出，响应编码为 `UTF-8`，内容类型为 `application/json;charset=UTF-8`。
- 前端 `frontend/src/utils/request.ts` 会按请求 URL 判断 token 来源：`/admin/` 开头使用 `adminUser`，其他接口使用 `loginUser`。

## 后端结构

后端认证基础设施位于 `backend/src/main/java/org/backend` 下：

| 模块 | 文件 | 职责 |
| --- | --- | --- |
| 拦截器注册 | `utils/WebConfig.java` | 注册用户端和管理端拦截器路径 |
| 用户端拦截器 | `interceptor/JwtTokenUserInterceptor.java` | 保护 `/api/user/**`，解析普通用户 JWT |
| 管理端拦截器 | `interceptor/JwtTokenAdminInterceptor.java` | 保护 `/api/admin/**`，解析管理员 JWT 并校验角色 |
| Token 解析 | `utils/AuthTokenResolver.java` | 从 `Authorization: Bearer ...` 请求头提取 token |
| JWT 工具 | `utils/JwtUtils.java` | 生成、解析、校验用户端和管理端 JWT |
| 当前用户上下文 | `utils/UserContextHolder.java` | 通过 `ThreadLocal<CurrentUser>` 保存当前请求用户 |
| 当前用户模型 | `entity/CurrentUser.java` | 承载 `userId` 和 `role` |
| 鉴权响应 | `utils/AuthResponseWriter.java` | 写出 `401` / `403` JSON 响应 |

`WebConfig` 的拦截范围是当前权限边界的核心：

- `/api/admin/**` 命中 `JwtTokenAdminInterceptor`，排除 `/api/admin/login`。
- `/api/user/**` 命中 `JwtTokenUserInterceptor`，排除 `/api/user/login`、`/api/user/register`、`/api/user/reset-password`。

业务层读取当前用户的方式已经落地，例如：

- `UserController` 通过 `UserContextHolder.getUserId()` 获取个人资料、统计、我的笔记、账号安全相关接口的当前用户。
- `NoteServiceImpl` 在发布、编辑、删除、收藏相关用户操作中通过 `UserContextHolder.getUserId()` 获取当前用户。
- `CommentServiceImpl` 在发布评论时通过 `UserContextHolder.getUserId()` 获取评论作者。

## 前端结构

前端认证相关代码位于 `frontend/src`：

| 模块 | 文件 | 职责 |
| --- | --- | --- |
| 请求封装 | `utils/request.ts` | Axios 实例、请求 token 注入、`401` / `403` 响应处理 |
| 登录态存储 | `utils/auth.ts` | `loginUser`、`adminUser` 的 localStorage 读写与角色判断 |
| 路由守卫 | `router/index.ts` | `requireAuth`、`requireAdmin`、`publicOnly`、`adminPublicOnly` 体验级守卫 |
| 普通登录页 | `views/auth/LoginView.vue` | 登录成功后保存 `loginUser` |
| 管理员登录页 | `views/admin/AdminLoginView.vue` | 管理员登录成功后保存 `adminUser` |
| OAuth 回调页 | `views/auth/OAuthCallbackView.vue` | 使用 ticket 交换 `LoginResponse` 后保存 `loginUser` |

请求拦截器事实：

```ts
const requestUrl = config.url || ''
const loginUser = requestUrl.startsWith('/admin/') ? getAdminUser() : getLoginUser()

if (loginUser?.token) {
  config.headers.Authorization = `Bearer ${loginUser.token}`
}
```

由于 Axios `baseURL` 是 `/api`，业务 API 封装一般传入 `/user/profile`、`/admin/stats` 这样的相对路径。因此当前判断 `/admin/` 可以区分后台接口和前台接口。

路由守卫只做用户体验控制：

- 普通受保护页面使用 `meta.requireAuth`，未登录跳转 `/login`。
- 后台页面使用 `meta.requireAuth + meta.requireAdmin`，未管理员登录跳转 `/admin/login`。
- 真正权限强制仍在后端拦截器和 Service 层归属校验中完成。

## 数据库

Story 1.2 登录态解析基础设施本身没有新增会话表或权限表。当前权限判断依赖 `user` 表中的 `role` 字段：

| 字段 | 含义 |
| --- | --- |
| `user.id` | JWT claims 中的 `userId` 来源 |
| `user.role` | JWT claims 中的 `role` 来源，`0 = student`，`1 = admin` |
| `user.password` | BCrypt 哈希，用于登录校验 |

当前 `JwtUtils` 不访问数据库。登录阶段由 `UserServiceImpl` 或 `AdminLoginController` 查询用户、校验密码并签发 JWT；后续受保护请求只解析 JWT，并把 claims 放入 `UserContextHolder`。

## 接口

与 Story 1.2 直接相关的接口和拦截行为如下：

| 方法 | 路径 | 当前鉴权行为 |
| --- | --- | --- |
| `POST` | `/api/user/login` | 排除用户端拦截器，登录成功返回用户 token |
| `POST` | `/api/user/register` | 排除用户端拦截器，注册成功返回用户 token |
| `PUT` | `/api/user/reset-password` | 排除用户端拦截器，用于找回密码 |
| 任意 | `/api/user/**` 其他路径 | 需要有效用户端 Bearer token |
| `POST` | `/api/admin/login` | 排除管理端拦截器，管理员登录成功返回后台 token |
| 任意 | `/api/admin/**` 其他路径 | 需要有效管理端 Bearer token 且 `role = 1` |

登录返回体使用 `LoginResponse`，字段包括：

- `token`
- `userId`
- `username`
- `email`
- `role`
- `avatar`

认证失败响应：

- 未携带 token、token 无效或过期：`401`
- 已登录但非管理员访问后台接口：`403`
- 响应体仍使用项目统一 `Result.error(message)` JSON 结构。

## 权限

当前权限模型保持最小化：

- `role = 0`：学生 / 普通用户。
- `role = 1`：管理员。

用户端拦截器只校验“是否有有效用户端登录态”，不限制角色。学生和管理员只要持有用户端 token，都可以访问 `/api/user/**` 中的用户端业务接口。

管理端拦截器校验更严格：

1. 必须携带 `Authorization: Bearer <token>`。
2. token 必须能通过管理端密钥解析。
3. claims 中 `tokenType` 必须是 `admin`。
4. claims 中 `role` 必须是 `1`。

资源归属不是 Story 1.2 拦截器直接完成的职责。当前笔记编辑 / 删除等归属校验在 `NoteServiceImpl` 中完成，评论发布只从上下文取当前用户作为作者。

## 运行方式

后端运行前需要准备 MySQL、Redis、SMTP 和 JWT 相关配置。`application.yml` 中的关键配置包括：

- MySQL schema：`notes`
- Flyway：`classpath:db/migration`
- 用户端 JWT：`notepia.jwt.user-secret-key`、`notepia.jwt.user-ttl`
- 管理端 JWT：`notepia.jwt.admin-secret-key`、`notepia.jwt.admin-ttl`
- 请求头名称配置项存在：`admin-token-name`、`user-token-name`，但当前代码实际固定从 `Authorization` 读取。

常用启动方式：

```powershell
# 后端
cd backend
.\mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=dev

# 前端
cd frontend
pnpm install
pnpm dev
```

前端开发服务默认由 Vite 提供，后端默认运行在 `http://localhost:8080`。前端请求使用 `/api` 作为 Axios `baseURL`，由 Vite 代理转发到后端。

## 时序图

```mermaid
sequenceDiagram
    autonumber
    participant Browser as 浏览器/前端页面
    participant Axios as Axios请求拦截器
    participant Web as Spring MVC拦截器链
    participant Resolver as AuthTokenResolver
    participant Jwt as JwtUtils
    participant Context as UserContextHolder
    participant Controller as 业务Controller/Service

    Browser->>Axios: 发起 /api/user/** 或 /api/admin/** 请求
    activate Axios
    Axios->>Axios: 从 localStorage 读取 loginUser 或 adminUser
    Axios->>Axios: 写入 Authorization: Bearer token
    Axios->>Web: 发送 HTTP 请求
    deactivate Axios

    activate Web
    Web->>Resolver: resolveToken(request)
    activate Resolver
    Resolver-->>Web: 返回 Bearer token 或 null
    deactivate Resolver

    alt 未携带或格式错误
        Web-->>Browser: 401 Result.error("未登录")
    else 携带 token
        Web->>Jwt: 解析用户端或管理端 JWT
        activate Jwt
        Jwt-->>Web: userId, role
        deactivate Jwt

        alt 管理端接口且 role != 1
            Web-->>Browser: 403 Result.error("无管理员权限")
        else 校验通过
            Web->>Context: set(CurrentUser(userId, role))
            activate Context
            Context-->>Web: 当前请求上下文已保存
            deactivate Context
            Web->>Controller: 放行业务处理
            activate Controller
            Controller->>Context: getUserId()/getRole()
            activate Context
            Context-->>Controller: 当前登录用户信息
            deactivate Context
            Controller-->>Web: Result.success(...)
            deactivate Controller
            Web->>Context: clear()
            activate Context
            Context-->>Web: 清理 ThreadLocal
            deactivate Context
            Web-->>Browser: 业务响应
        end
    end
    deactivate Web
```

## 相关文件

后端：

- `backend/src/main/java/org/backend/utils/WebConfig.java`
- `backend/src/main/java/org/backend/interceptor/JwtTokenUserInterceptor.java`
- `backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java`
- `backend/src/main/java/org/backend/utils/AuthTokenResolver.java`
- `backend/src/main/java/org/backend/utils/JwtUtils.java`
- `backend/src/main/java/org/backend/utils/UserContextHolder.java`
- `backend/src/main/java/org/backend/entity/CurrentUser.java`
- `backend/src/main/java/org/backend/utils/AuthResponseWriter.java`
- `backend/src/main/java/org/backend/service/impl/UserServiceImpl.java`
- `backend/src/main/java/org/backend/controller/admin/AdminLoginController.java`
- `backend/src/main/resources/application.yml`
- `backend/src/test/java/org/backend/interceptor/JwtTokenUserInterceptorTest.java`

前端：

- `frontend/src/utils/request.ts`
- `frontend/src/utils/auth.ts`
- `frontend/src/router/index.ts`
- `frontend/src/views/auth/LoginView.vue`
- `frontend/src/views/admin/AdminLoginView.vue`
- `frontend/src/views/auth/OAuthCallbackView.vue`

文档：

- `docs/architecture/auth-and-rbac.md`
- `docs/references/api-contracts.md`
- `docs/references/permissions-matrix.md`
- `docs/generated/db-schema.md`

## 当前限制

- `AuthTokenResolver` 固定读取 `Authorization` 请求头，虽然 `application.yml` 中存在 `user-token-name` 和 `admin-token-name` 配置项，但当前解析代码没有使用这些配置项。
- 用户端拦截器只验证 token 有效和 claims 完整，不校验用户是否仍存在、是否被禁用或密码是否已重置后强制作废旧 token。
- 当前没有服务端 token 黑名单或 refresh token 机制，JWT 在过期前默认可继续使用。
- `UserContextHolder` 基于 `ThreadLocal`，适用于当前同步 Spring MVC 请求链路；如果后续引入异步执行、消息队列或响应式链路，需要重新设计上下文传递方式。
- 前端登录态保存在 `localStorage`，当前未实现更细粒度的 XSS 防护或 HttpOnly Cookie 会话方案。
- 前端路由守卫是体验层，不能作为安全边界；后端 `/api/user/**` 和 `/api/admin/**` 拦截器才是强制权限入口。
- 普通用户端 token 与管理员 token 分开签发和解析，但同一个账号如果既需要前台能力又需要后台能力，前端当前会分别保存 `loginUser` 与 `adminUser`。
- 当前 Story 1.2 不覆盖学生删除自己评论等更细资源归属能力；这类权限仍需由对应业务 Service 继续补齐。

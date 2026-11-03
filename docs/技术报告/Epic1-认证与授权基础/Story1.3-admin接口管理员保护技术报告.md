# Story 1.3 /api/admin/** 管理员保护技术报告

## 用户视角实现流程概述

管理员先通过 `/admin/login` 输入用户名和密码，后端只允许 `user.role == 1` 的账号登录后台并签发管理端 JWT。管理员进入后台页面后，前端从 `adminUser` 登录态中取出 token，请求 `/api/admin/**` 接口时自动携带 Bearer token。后端管理员拦截器验证这是 `tokenType=admin` 的管理端 token，并确认 `role == 1` 后才放行目标后台接口；未登录、token 无效或角色不足都会直接返回错误。

## 模块概述

Story 1.3 的核心目标是为管理端接口建立统一的后端权限保护链路：所有 `/api/admin/**` 请求默认进入管理员 JWT 拦截器，只有 `/api/admin/login` 作为管理员登录入口被排除。后端通过独立的管理端 JWT 密钥、`tokenType=admin`、`userId` 和 `role` 校验管理员身份；前端通过 `/admin/login`、`adminUser` 本地登录态、`requireAdmin` 与 `adminPublicOnly` 路由元信息提供访问体验控制。

当前代码中，管理员权限的最终边界在后端 `JwtTokenAdminInterceptor`，前端守卫只用于页面跳转和用户体验，不能替代后端校验。

## 代码事实

- 后端存在 `JwtTokenAdminInterceptor`，实现 `HandlerInterceptor`，用于拦截管理员接口。
- `WebConfig` 将 `JwtTokenAdminInterceptor` 注册到 `/api/admin/**`，并排除 `/api/admin/login`。
- `JwtUtils` 区分用户端 token 与管理端 token：用户端写入 `tokenType=user`，管理端写入 `tokenType=admin`，并使用不同签名密钥和 TTL 配置。
- `AdminLoginController` 提供 `POST /api/admin/login`，使用用户名密码查询 `user` 表，校验 BCrypt 密码，并要求 `user.role == 1`。
- 管理员登录成功后返回 `LoginResponse`，其中包含管理端 JWT、用户 ID、用户名、邮箱、角色和头像。
- 管理员接口未携带 Bearer token 时返回 `401`，管理端 token 无效或过期时返回 `401`，token 有效但 `role != 1` 时返回 `403`。
- 拦截器放行后会向 `UserContextHolder` 写入 `CurrentUser(userId, role)`，并在 `afterCompletion` 中清理上下文。
- 前端存在独立的 `adminUser` 本地存储，不与普通用户 `loginUser` 混用。
- 前端请求封装会根据请求 URL 是否以 `/admin/` 开头选择 `adminUser` 或 `loginUser` 的 token。

## 后端结构

### 拦截器注册

`backend/src/main/java/org/backend/utils/WebConfig.java` 负责注册两类 JWT 拦截器：

- `JwtTokenAdminInterceptor`
  - `addPathPatterns("/api/admin/**")`
  - `excludePathPatterns("/api/admin/login")`
- `JwtTokenUserInterceptor`
  - `addPathPatterns("/api/user/**")`
  - 排除 `/api/user/login`、`/api/user/register`、`/api/user/reset-password`

因此，所有新增管理端接口只要放在 `/api/admin/**` 下，就会自动命中管理员保护链路；管理员登录接口不会被管理员拦截器拦截。

### 管理员 JWT 拦截器

`backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java` 的处理流程如下：

1. 从请求中读取 `Authorization: Bearer <token>`。
2. 未读取到 token 时写入 `401`，消息为 `未登录`。
3. 调用 `JwtUtils.getUserIdFromAdminToken(token)` 和 `JwtUtils.getRoleFromAdminToken(token)`。
4. 如果 `userId` 或 `role` 缺失，按无效登录态处理，返回 `401`。
5. 如果 `role != 1`，返回 `403`，消息为 `无管理员权限`。
6. 校验通过后写入 `UserContextHolder.set(new CurrentUser(userId, role))`。
7. 请求完成后执行 `UserContextHolder.clear()`。

### JWT 工具

`backend/src/main/java/org/backend/utils/JwtUtils.java` 使用两套配置：

- `notepia.jwt.user-secret-key`
- `notepia.jwt.user-ttl`
- `notepia.jwt.admin-secret-key`
- `notepia.jwt.admin-ttl`

生成用户端 token 时写入 `tokenType=user`，生成管理端 token 时写入 `tokenType=admin`。解析管理端 token 时会校验 `tokenType`，普通用户 token 即使携带 `role`，也不能作为管理端 token 通过 `parseAdminToken`。

### 管理员登录

`backend/src/main/java/org/backend/controller/admin/AdminLoginController.java` 提供：

- `POST /api/admin/login`

登录逻辑：

1. 按用户名调用 `UserMapper.findByUsername()` 查询用户。
2. 使用 `PasswordEncoder.matches()` 校验 BCrypt 密码。
3. 校验 `user.getRole() == 1`。
4. 写入 JWT claims：`userId`、`role`。
5. 调用 `jwtUtils.generateAdminToken(claims)` 签发管理端 token。
6. 返回 `LoginResponse`。

如果账号不存在、密码错误或角色不是管理员，则抛出业务异常。

### 当前管理端 Controller

当前代码中管理端接口集中在 `backend/src/main/java/org/backend/controller/admin/`：

- `AdminLoginController`
  - `POST /api/admin/login`
- `AdminStatsController`
  - `GET /api/admin/stats`
- `AdminNoteController`
  - `DELETE /api/admin/note/{id}`
- `AdminCommentController`
  - `GET /api/admin/comment`
  - `GET /api/admin/comment/note-titles`
  - `DELETE /api/admin/comment/{id}`
- `AdminCourseController`
  - `GET /api/admin/course`
  - `GET /api/admin/course/departments`
  - `POST /api/admin/course/add`
  - `PUT /api/admin/course/{id}`
  - `DELETE /api/admin/course/{id}`

除 `/api/admin/login` 外，上述接口均位于 `/api/admin/**` 下，会经过 `JwtTokenAdminInterceptor`。

## 前端结构

### 路由守卫

`frontend/src/router/index.ts` 中管理端路由如下：

- `/admin/login`
  - `meta.adminPublicOnly = true`
- `/admin`
  - `meta.requireAuth = true`
  - `meta.requireAdmin = true`
  - 重定向到 `/admin/dashboard`
- `/admin/dashboard`
- `/admin/notes`
- `/admin/comments`
- `/admin/courses`

路由守卫行为：

- 访问需要登录的后台路由且 `isAdminLoggedIn()` 为 false 时，跳转 `/admin/login`，并携带 `redirect`。
- 已经管理员登录时访问 `adminPublicOnly` 页面，会跳转 `/admin/dashboard`。
- 命中 `requireAdmin` 但不是管理员登录态时，跳转 `/admin/login`。
- 普通前台登录态由 `isLoggedIn()` 判断，后台登录态由 `isAdminLoggedIn()` 判断，两者分开。

### 管理员登录页

`frontend/src/views/admin/AdminLoginView.vue` 调用 `adminLogin(form)`：

1. 表单字段为 `username` 和 `password`。
2. 请求 `POST /api/admin/login`。
3. 返回用户信息后，前端再次用 `isAdminUser(adminUser)` 判断 `role === 1`。
4. 管理员登录态写入 `setAdminUser(adminUser)`。
5. 登录成功后跳转到 `redirect` 指向的后台路径，或默认 `/admin/dashboard`。

### 登录态与请求封装

`frontend/src/utils/auth.ts` 中存在两类本地存储：

- `loginUser`：普通前台登录态。
- `adminUser`：后台管理员登录态。

核心函数：

- `getAdminUser()`
- `setAdminUser(adminUser)`
- `removeAdminUser()`
- `isAdminUser(loginUser)`：判断 `role === 1`
- `isAdminLoggedIn()`：要求存在 `adminUser.token` 且 `role === 1`

`frontend/src/utils/request.ts` 中 Axios 请求拦截逻辑：

- `baseURL` 为 `/api`。
- 请求 URL 以 `/admin/` 开头时，读取 `getAdminUser()`。
- 其他请求读取 `getLoginUser()`。
- 有 token 时写入 `Authorization: Bearer <token>`。
- 响应 `401` 时，后台页面清理 `adminUser` 并跳转 `/admin/login`；前台页面清理 `loginUser` 并跳转 `/login`。
- 响应 `403` 时提示 `没有权限访问该资源`。

### 管理端 API 封装

`frontend/src/api/adminAuth.ts`：

- `adminLogin(data)` -> `POST /api/admin/login`

`frontend/src/api/admin.ts`：

- `getAdminStats()` -> `GET /api/admin/stats`
- `adminDeleteNote(id)` -> `DELETE /api/admin/note/{id}`
- `adminListComment(params)` -> `GET /api/admin/comment`
- `adminListCommentNoteTitles()` -> `GET /api/admin/comment/note-titles`
- `adminDeleteComment(id)` -> `DELETE /api/admin/comment/{id}`
- `adminListCourse(params)` -> `GET /api/admin/course`
- `adminListCourseDepartments()` -> `GET /api/admin/course/departments`
- `adminAddCourse(data)` -> `POST /api/admin/course/add`
- `adminUpdateCourse(id, data)` -> `PUT /api/admin/course/{id}`
- `adminDeleteCourse(id)` -> `DELETE /api/admin/course/{id}`

注意：`adminListNote(params)` 当前调用的是 `GET /api/note`，不属于 `/api/admin/**`，因此不经过管理员拦截器。

## 数据库

数据库用户角色字段来自 `user.role`：

- `0`：普通学生 / 普通用户。
- `1`：管理员。

`backend/src/main/resources/db/migration/V1__init_schema.sql` 中 `user` 表定义包含：

- `role tinyint unsigned NOT NULL DEFAULT '0' COMMENT '0=普通用户, 1=管理员'`
- `idx_user_role(role)` 普通索引

初始化数据中存在管理员演示账号，`id=1`、`username='secher'`、`role=1`。新注册用户在 `UserServiceImpl.register()` 中固定写入 `role=0`，不会通过注册流程成为管理员。

管理员登录依赖 `UserMapper.findByUsername()` 查询 `user` 表字段：`id`、`username`、`email`、`password`、`avatar`、`nickname`、`bio`、`role`、`create_time`、`update_time`。

## 接口

| 方法 | 路径 | 控制器 | 是否管理员保护 |
| --- | --- | --- | --- |
| POST | `/api/admin/login` | `AdminLoginController` | 否，显式排除 |
| GET | `/api/admin/stats` | `AdminStatsController` | 是 |
| DELETE | `/api/admin/note/{id}` | `AdminNoteController` | 是 |
| GET | `/api/admin/comment` | `AdminCommentController` | 是 |
| GET | `/api/admin/comment/note-titles` | `AdminCommentController` | 是 |
| DELETE | `/api/admin/comment/{id}` | `AdminCommentController` | 是 |
| GET | `/api/admin/course` | `AdminCourseController` | 是 |
| GET | `/api/admin/course/departments` | `AdminCourseController` | 是 |
| POST | `/api/admin/course/add` | `AdminCourseController` | 是 |
| PUT | `/api/admin/course/{id}` | `AdminCourseController` | 是 |
| DELETE | `/api/admin/course/{id}` | `AdminCourseController` | 是 |

## 权限

权限判断分为两层：

1. 前端体验层
   - `requireAdmin` 控制后台页面进入。
   - `adminPublicOnly` 控制已登录管理员不要停留在后台登录页。
   - `isAdminLoggedIn()` 依赖本地 `adminUser.token` 和 `role === 1`。

2. 后端强制层
   - `/api/admin/**` 统一经过 `JwtTokenAdminInterceptor`。
   - 必须携带 `Authorization: Bearer <admin-token>`。
   - token 必须能用管理端密钥解析。
   - token 的 `tokenType` 必须为 `admin`。
   - claims 必须包含 `userId` 和 `role`。
   - `role` 必须等于 `1`。

典型返回结果：

- 未携带 token：`401`。
- token 过期、签名错误、tokenType 不匹配或 claims 缺失：`401`。
- 管理端 token 有效但 `role != 1`：`403`。
- 管理端 token 有效且 `role == 1`：放行目标接口。

## 运行方式

后端运行前需要准备：

- JDK 21 或更高版本。
- MySQL 数据库 `notes`。
- Redis，默认 `localhost:6379`。
- 环境变量至少包含数据库账号和 JWT 密钥，例如：
  - `DB_USER`
  - `DB_PASSWORD`
  - `JWT_SECRET`，或分别设置 `JWT_USER_SECRET` 与 `JWT_ADMIN_SECRET`

后端配置入口：

- `backend/src/main/resources/application.yml`
- 激活 profile：`dev`
- 数据库 URL：`jdbc:mysql://localhost:3306/notes?serverTimezone=Asia/Shanghai&useUnicode=true&characterEncoding=utf-8`
- Flyway 迁移目录：`classpath:db/migration`

后端启动命令：

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

前端使用 `pnpm`：

```powershell
cd frontend
pnpm install
pnpm dev
```

前端开发环境通过 Vite 启动，Axios 以 `/api` 为基础路径，实际后端代理配置需以 `frontend/vite.config.ts` 为准。

## 管理员访问时序

```mermaid
sequenceDiagram
    participant Admin as 管理员
    participant FE as Vue 前端
    participant Router as Vue Router Guard
    participant API as Axios Request
    participant WebConfig as WebConfig
    participant Interceptor as JwtTokenAdminInterceptor
    participant JwtUtils as JwtUtils
    participant Context as UserContextHolder
    participant Controller as Admin Controller

    Admin->>FE: 访问 /admin/dashboard
    activate FE
    FE->>Router: beforeEach(to)
    activate Router
    Router->>Router: 检查 requireAdmin / isAdminLoggedIn()
    alt 未管理员登录
        Router-->>FE: redirect /admin/login
        FE-->>Admin: 展示管理员登录页
        deactivate Router
        deactivate FE
    else 已管理员登录
        Router-->>FE: 放行后台页面
        deactivate Router
        FE->>API: 请求 /api/admin/stats
        activate API
        API->>API: 读取 adminUser.token
        API->>WebConfig: Authorization: Bearer admin-token
        activate WebConfig
        WebConfig->>Interceptor: 命中 /api/admin/**
        activate Interceptor
        Interceptor->>JwtUtils: parseAdminToken(token)
        activate JwtUtils
        JwtUtils-->>Interceptor: userId + role + tokenType=admin
        deactivate JwtUtils
        alt role != 1 或 token 无效
            Interceptor-->>API: 401 或 403
            deactivate Interceptor
            deactivate WebConfig
            API-->>FE: 清理登录态或提示无权限
            deactivate API
            FE-->>Admin: 留在后台登录页或显示无权限提示
        else role == 1
            Interceptor->>Context: set(CurrentUser)
            activate Context
            Context-->>Interceptor: 上下文已写入
            deactivate Context
            Interceptor->>Controller: preHandle 放行
            activate Controller
            Controller-->>API: Result.success(data)
            deactivate Controller
            Interceptor->>Context: afterCompletion clear()
            activate Context
            Context-->>Interceptor: 上下文已清理
            deactivate Context
            API-->>FE: 返回后台数据
            deactivate Interceptor
            deactivate WebConfig
            deactivate API
            FE-->>Admin: 渲染后台页面
        end
        deactivate FE
    end
```

## 相关文件

后端：

- `backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java`
- `backend/src/main/java/org/backend/utils/WebConfig.java`
- `backend/src/main/java/org/backend/utils/JwtUtils.java`
- `backend/src/main/java/org/backend/controller/admin/AdminLoginController.java`
- `backend/src/main/java/org/backend/controller/admin/AdminStatsController.java`
- `backend/src/main/java/org/backend/controller/admin/AdminNoteController.java`
- `backend/src/main/java/org/backend/controller/admin/AdminCommentController.java`
- `backend/src/main/java/org/backend/controller/admin/AdminCourseController.java`
- `backend/src/main/resources/application.yml`
- `backend/src/main/resources/db/migration/V1__init_schema.sql`
- `backend/src/main/resources/org/backend/mapper/UserMapper.xml`
- `backend/src/main/resources/org/backend/mapper/AdminMapper.xml`

前端：

- `frontend/src/router/index.ts`
- `frontend/src/utils/auth.ts`
- `frontend/src/utils/request.ts`
- `frontend/src/api/adminAuth.ts`
- `frontend/src/api/admin.ts`
- `frontend/src/views/admin/AdminLoginView.vue`
- `frontend/src/views/admin/AdminLayout.vue`
- `frontend/src/views/admin/DashboardView.vue`
- `frontend/src/views/admin/AdminNotesView.vue`
- `frontend/src/views/admin/AdminCommentsView.vue`
- `frontend/src/views/admin/AdminCoursesView.vue`

文档与生成快照：

- `docs/generated/api-paths.md`
- `docs/generated/db-schema.md`
- `docs/architecture/auth-and-rbac.md`
- `docs/references/permissions-matrix.md`

## 当前限制

- 前端 `requireAdmin` 和 `adminPublicOnly` 只控制页面访问体验，不能作为安全边界；安全边界仍是后端 `/api/admin/**` 拦截器。
- 管理员身份只依赖 `user.role == 1`，没有更细粒度的权限点或操作审计。
- `AdminLoginController` 直接查询 `UserMapper` 并签发管理端 token，未抽出独立 `AdminAuthService`。
- 管理端 token 与普通用户 token 分离，但前端仍存储在 `localStorage`，存在 XSS 场景下 token 被读取的风险。
- `adminListNote()` 当前调用公开笔记列表 `GET /api/note`，不属于管理员保护接口；真正管理员删除笔记走 `DELETE /api/admin/note/{id}`。
- 当前代码扫描未发现专门针对 `JwtTokenAdminInterceptor` 的自动化测试类；已有文档记录 Story 1.3 曾通过未登录 `401`、学生 `403`、管理员 `200` 的手工验收。
- 注册和 GitHub 第三方登录创建的用户默认 `role=0`，管理员账号需要通过数据库数据或其他运维方式预置。

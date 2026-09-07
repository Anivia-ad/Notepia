# Story 5.1 后台路由与布局技术报告

## 用户视角实现流程概述

管理员打开 `/admin/login`，输入管理员账号和密码后提交登录。登录成功后，前端把后台登录结果保存到 `localStorage` 的 `adminUser`，再跳转到 `/admin/dashboard` 或原始后台重定向地址。进入后台后，管理员通过左侧菜单在数据概览、笔记管理、评论管理和课程管理之间切换，并可在顶部栏退出后台登录。

## 后端结构

- `backend/src/main/java/org/backend/controller/admin/AdminLoginController.java` 提供 `POST /api/admin/login`，接收 `LoginRequest`。
- `AdminLoginController` 通过 `UserMapper.findByUsername()` 查询用户，再使用 `PasswordEncoder.matches()` 校验 BCrypt 密码。
- 登录成功前会检查 `user.role == 1`；非管理员账号会抛出业务异常 `当前账号无后台访问权限`。
- 登录成功后通过 `JwtUtils.generateAdminToken()` 签发后台 token，JWT claims 包含 `userId` 和 `role`。
- `backend/src/main/java/org/backend/utils/WebConfig.java` 将 `/api/admin/**` 交给 `JwtTokenAdminInterceptor`，并排除 `/api/admin/login`。
- `backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java` 负责后台接口的 Bearer Token 解析、后台 JWT 校验、`role=1` 校验和 `UserContextHolder` 写入。

## 前端结构

- `frontend/src/router/index.ts` 注册 `/admin/login` 和 `/admin` 路由空间。
- `/admin` 挂载 `frontend/src/views/admin/AdminLayout.vue`，并重定向到 `/admin/dashboard`。
- 后台子路由包含 `/admin/dashboard`、`/admin/notes`、`/admin/comments`、`/admin/courses`。
- `frontend/src/views/admin/AdminLoginView.vue` 提供后台登录表单，调用 `adminLogin()`，并在前端再次检查 `role === 1`。
- `frontend/src/views/admin/AdminLayout.vue` 提供后台侧边栏、顶部标题、主内容 `RouterView` 和退出后台登录按钮。
- `frontend/src/api/adminAuth.ts` 封装 `POST /admin/login`。
- `frontend/src/utils/auth.ts` 用 `adminUser` 独立保存后台登录态，提供 `setAdminUser()`、`getAdminUser()`、`removeAdminUser()`、`isAdminLoggedIn()`。
- `frontend/src/utils/request.ts` 对 `/admin/` 开头的接口使用 `adminUser.token`，其他接口使用普通 `loginUser.token`。

## 数据库

- 后台登录依赖 `user` 表。
- `user.username` 用于登录账号查询。
- `user.password` 保存 BCrypt 密码哈希，由 `PasswordEncoder.matches()` 校验。
- `user.role` 使用 `0=学生`、`1=管理员`，后台登录只允许 `role=1`。
- `V1__init_schema.sql` 中初始化了管理员演示账号 `secher`，其 `role=1`。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` | `/api/admin/login` | 后台登录接口，成功返回 `LoginResponse`，包含后台 token、用户 id、用户名、邮箱、角色和头像 |

前端通过 Axios `baseURL = /api` 调用 `adminLogin('/admin/login')`，因此浏览器请求路径为 `/api/admin/login`。

## 权限

- `/api/admin/login` 不经过 `JwtTokenAdminInterceptor`，但业务层强制校验账号密码和 `role=1`。
- `/api/admin/**` 除登录外都由 `JwtTokenAdminInterceptor` 保护。
- 未携带后台 Bearer Token 访问后台接口返回 `401`。
- 携带非管理员角色 token 访问后台接口返回 `403`。
- 前端 `meta.requireAdmin` 和 `isAdminLoggedIn()` 只提供体验级路由保护，真正的后台接口权限由后端拦截器执行。

## 运行方式

- 后端：在 `backend` 目录运行 `.\mvnw.cmd spring-boot:run`，服务默认监听 `8080`。
- 前端：在 `frontend` 目录使用 `pnpm install` 安装依赖，使用 `pnpm dev` 启动 Vite。
- 前端开发环境通过 Vite 代理把 `/api` 转发到后端 `http://localhost:8080`。
- 浏览器访问 `/admin/login` 后登录，成功后进入 `/admin/dashboard`。

## 简化时序图

```mermaid
sequenceDiagram
    actor Admin as 管理员
    participant LoginView as AdminLoginView
    participant AdminAuth as adminAuth.ts
    participant LoginApi as AdminLoginController
    participant UserMapper as UserMapper
    participant JwtUtils as JwtUtils
    participant AuthStore as auth.ts(adminUser)
    participant Router as Vue Router
    participant Layout as AdminLayout

    Admin->>LoginView: 输入账号密码并点击登录
    activate LoginView
    LoginView->>AdminAuth: adminLogin(form)
    activate AdminAuth
    AdminAuth->>LoginApi: POST /api/admin/login
    activate LoginApi
    LoginApi->>UserMapper: findByUsername(username)
    activate UserMapper
    UserMapper-->>LoginApi: User(role,password)
    deactivate UserMapper
    LoginApi->>LoginApi: 校验密码和 role=1
    LoginApi->>JwtUtils: generateAdminToken(userId, role)
    activate JwtUtils
    JwtUtils-->>LoginApi: admin token
    deactivate JwtUtils
    LoginApi-->>AdminAuth: Result<LoginResponse>
    deactivate LoginApi
    AdminAuth-->>LoginView: adminUser
    deactivate AdminAuth
    LoginView->>AuthStore: setAdminUser(adminUser)
    activate AuthStore
    AuthStore-->>LoginView: 保存后台登录态
    deactivate AuthStore
    LoginView->>Router: push(/admin/dashboard 或 redirect)
    activate Router
    Router->>AuthStore: isAdminLoggedIn()
    activate AuthStore
    AuthStore-->>Router: true
    deactivate AuthStore
    Router-->>Layout: 渲染后台布局
    activate Layout
    Layout-->>Admin: 展示后台菜单和内容区
    deactivate Layout
    deactivate Router
    deactivate LoginView
```

## 关键依据

- `backend/src/main/java/org/backend/controller/admin/AdminLoginController.java`
- `backend/src/main/java/org/backend/utils/WebConfig.java`
- `backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java`
- `frontend/src/router/index.ts`
- `frontend/src/views/admin/AdminLoginView.vue`
- `frontend/src/views/admin/AdminLayout.vue`
- `frontend/src/api/adminAuth.ts`
- `frontend/src/utils/auth.ts`
- `frontend/src/utils/request.ts`
- `backend/src/main/resources/db/migration/V1__init_schema.sql`

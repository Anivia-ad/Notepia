# Story 1.1 登录接口与 JWT 签发技术报告

## 用户视角实现流程概述

用户打开登录页后输入用户名和密码，前端把表单提交到后端登录接口。后端按用户名读取 `user` 表中的密码哈希，用 BCrypt 判断密码是否匹配，成功后生成包含 `userId`、`role` 和 `tokenType=user` 的 JWT。前端收到登录响应后把登录态保存到 `localStorage.loginUser`，后续普通用户接口请求由 Axios 自动携带 `Authorization: Bearer <token>`。

## 模块概述

Story 1.1 当前已经在真实代码中落地为本地账号登录链路：前端 `/login` 页面收集用户名和密码，调用后端 `POST /api/user/login`；后端根据用户名查询 `user` 表，使用 BCrypt 校验密码哈希，校验通过后签发用户端 JWT，并把 `token`、`userId`、`username`、`email`、`role`、`avatar` 返回给前端。

该能力是后续登录态、普通用户写接口和前端路由守卫的基础。当前普通用户登录态由前端 `localStorage.loginUser` 保存，后续请求通过 Axios 请求拦截器写入 `Authorization: Bearer <token>`。

## 代码事实

- 登录接口由 `backend/src/main/java/org/backend/controller/LoginController.java` 提供，路径为 `POST /api/user/login`。
- 登录请求体由 `LoginRequest` 承载，字段为 `username` 和 `password`，两者都使用 `@NotBlank` 校验。
- 登录业务由 `UserServiceImpl.login()` 实现：先调用 `UserMapper.findByUsername()` 查询用户，再调用 `passwordEncoder.matches(rawPassword, storedHash)` 校验密码。
- 密码编码器 Bean 在 `PasswordConfig` 中注册，实际类型为 `BCryptPasswordEncoder`。
- 登录失败时，用户名不存在或密码不匹配都会抛出同一业务异常消息：`用户名或密码错误`。
- 登录成功时，`UserServiceImpl.buildLoginResponse()` 把 `userId` 和 `role` 写入 claims，再调用 `jwtUtils.generateUserToken(claims)` 生成用户端 JWT。
- `JwtUtils.generateUserToken()` 会额外写入 `tokenType=user`，并使用 `notepia.jwt.user-secret-key` 与 `notepia.jwt.user-ttl` 配置签名和过期时间。
- `LoginResponse` 返回字段为 `token`、`userId`、`username`、`email`、`role`、`avatar`，不返回密码哈希。
- 前端 `frontend/src/api/user.ts` 的 `login()` 调用的是 `/user/login`，由 Axios `baseURL: '/api'` 拼成后端路径 `/api/user/login`。
- 前端 `LoginView.vue` 登录成功后调用 `setLoginUser(loginUser)`，把完整登录结果保存到 `localStorage` 的 `loginUser` 键。
- 前端 `request.ts` 会在非后台接口请求中读取 `getLoginUser()`，如果存在 token，则添加 `Authorization: Bearer <token>` 请求头。

## 后端结构

后端登录相关代码按 Controller、Service、Mapper、工具类分层：

- Controller：`LoginController` 接收 `/api/user/login` 请求，使用 `@Valid @RequestBody LoginRequest` 获取表单数据，并把 `UserService.login()` 的结果包装为 `Result.success(data)`。
- DTO：`LoginRequest` 定义登录入参，限制用户名和密码不能为空。
- Service：`UserService` 暴露 `login()`，`UserServiceImpl` 负责用户查询、BCrypt 校验、JWT claims 组装和响应对象构造。
- Mapper：`UserMapper.findByUsername()` 通过 MyBatis XML 查询 `user` 表中的 `id`、`username`、`email`、`password`、`avatar`、`nickname`、`bio`、`role`、`create_time`、`update_time`。
- JWT 工具：`JwtUtils` 负责用户端和管理端 token 的生成与解析，用户端 token 使用独立的 user secret。
- 登录拦截：`WebConfig` 将 `JwtTokenUserInterceptor` 应用到 `/api/user/**`，但排除了 `/api/user/login`、`/api/user/register`、`/api/user/reset-password`，因此登录接口本身不需要携带 token。

## 前端结构

前端登录相关代码集中在认证页面、API 封装、登录态工具、请求拦截器和路由守卫：

- 登录页面：`frontend/src/views/auth/LoginView.vue` 使用 Vue 3 `<script setup>`、Element Plus 表单和校验规则收集账号密码。
- API：`frontend/src/api/user.ts` 定义 `login(data)`，向 `/user/login` 发送 POST 请求。
- 类型：`frontend/src/types/user.ts` 定义 `LoginRequest` 和 `LoginUser`，其中 `LoginUser` 与后端 `LoginResponse` 字段对齐。
- 登录态：`frontend/src/utils/auth.ts` 使用 `localStorage` 保存 `loginUser`，并提供 `getLoginUser()`、`setLoginUser()`、`removeLoginUser()`、`isLoggedIn()`。
- 请求头：`frontend/src/utils/request.ts` 在请求拦截器中为普通用户接口添加 `Authorization: Bearer <token>`。
- 路由守卫：`frontend/src/router/index.ts` 对带有 `meta.requireAuth` 的前台页面检查 `isLoggedIn()`，未登录时跳转 `/login?redirect=...`；对 `meta.publicOnly` 的登录页，已登录用户会跳转 `/courses`。

## 数据库

登录接口直接依赖 `user` 表。当前 Flyway 初始化脚本 `backend/src/main/resources/db/migration/V1__init_schema.sql` 创建了基础字段：

| 字段 | 说明 |
| --- | --- |
| `id` | 用户 ID，自增主键 |
| `username` | 用户名，唯一索引 `uk_user_username` |
| `email` | 邮箱，唯一索引 `uk_user_email` |
| `password` | BCrypt 密码哈希，长度 100 |
| `avatar` | 头像 URL |
| `role` | 角色，`0=普通用户/学生`，`1=管理员` |
| `create_time` | 创建时间 |
| `update_time` | 更新时间 |

后续迁移 `V2__add_user_profile_fields.sql` 为 `user` 表增加了 `nickname` 和 `bio`。登录查询当前会读取这些字段，但登录响应只返回基础登录态字段，不返回 `nickname`、`bio`。

初始化演示用户中的 `password` 已经是 BCrypt 哈希字符串，不是明文密码。登录校验不解密密码，而是用候选密码与哈希做匹配。

## 接口

### POST /api/user/login

请求体：

```json
{
  "username": "demo_student_01",
  "password": "用户输入的明文密码"
}
```

成功响应结构：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "token": "JWT字符串",
    "userId": 4,
    "username": "demo_student_01",
    "email": "demo_student_01@example.local",
    "role": 0,
    "avatar": null
  }
}
```

失败情况：

- `username` 为空：参数校验失败，返回统一错误响应。
- `password` 为空：参数校验失败，返回统一错误响应。
- 用户名不存在：业务失败，消息为 `用户名或密码错误`。
- 密码不匹配：业务失败，消息为 `用户名或密码错误`。
- JWT 密钥未配置：`JwtUtils` 初始化会失败，应用无法正常启动。

## 权限

登录接口是公开接口，不要求已登录状态。`WebConfig` 明确把 `/api/user/login` 从普通用户 JWT 拦截器中排除。

登录成功后签发的是用户端 JWT，claims 至少包含：

- `userId`：当前登录用户 ID。
- `role`：当前用户角色，`0` 表示学生/普通用户，`1` 表示管理员。
- `tokenType`：由 `JwtUtils.generateUserToken()` 写入，值为 `user`。

后续访问 `/api/user/**` 的受保护接口时，`JwtTokenUserInterceptor` 会解析 Bearer Token，读取 `userId` 和 `role`，写入 `UserContextHolder`。如果 token 缺失、无效、过期或 claims 不完整，后端返回 `401`。后台 `/api/admin/**` 使用独立的管理员 JWT 拦截器和管理端 token，不与 Story 1.1 的普通登录接口混用。

## 运行方式

后端运行前需要准备 MySQL `notes` 数据库，并配置 dev profile 中的数据库、Redis、邮件和 JWT 密钥。与本 Story 强相关的是 JWT 配置：

```yaml
notepia:
  jwt:
    user-secret-key: your-user-jwt-secret-at-least-32-bytes
    user-ttl: 86400000
```

后端启动：

```powershell
cd backend
.\mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=dev
```

前端使用 pnpm 启动：

```powershell
cd frontend
pnpm install
pnpm dev
```

Vite 开发服务器配置了 `/api` 代理到 `http://localhost:8080`，因此前端调用 `/api/user/login` 会转发到后端。

## 简化时序图

```mermaid
sequenceDiagram
    participant U as 用户
    participant F as 登录页 LoginView.vue
    participant A as user.ts / request.ts
    participant C as LoginController
    participant S as UserServiceImpl
    participant M as UserMapper
    participant B as BCryptPasswordEncoder
    participant J as JwtUtils
    participant L as localStorage

    U->>F: 输入 username/password 并点击登录
    activate F
    F->>A: login(form)
    activate A
    A->>C: POST /api/user/login
    activate C
    C->>S: userService.login(request)
    activate S
    S->>M: findByUsername(username)
    activate M
    M-->>S: User(含 password 哈希、id、role)
    deactivate M
    S->>B: matches(rawPassword, passwordHash)
    activate B
    B-->>S: true/false
    deactivate B
    alt 密码匹配
        S->>J: generateUserToken({userId, role})
        activate J
        J-->>S: JWT
        deactivate J
        S-->>C: LoginResponse
        deactivate S
        C-->>A: Result.success(LoginResponse)
        deactivate C
        A-->>F: loginUser
        deactivate A
        F->>L: setItem("loginUser", JSON.stringify(loginUser))
        activate L
        L-->>F: 保存完成
        deactivate L
        F-->>U: 跳转 redirect 或 /courses
    else 用户名或密码错误
        S-->>C: 抛出 BusinessException
        deactivate S
        C-->>A: Result.error("用户名或密码错误")
        deactivate C
        A-->>F: 抛出请求错误并提示
        deactivate A
        F-->>U: 保持登录页
    end
    deactivate F
```

## 相关文件

- `backend/src/main/java/org/backend/controller/LoginController.java`
- `backend/src/main/java/org/backend/dto/LoginRequest.java`
- `backend/src/main/java/org/backend/vo/LoginResponse.java`
- `backend/src/main/java/org/backend/service/UserService.java`
- `backend/src/main/java/org/backend/service/impl/UserServiceImpl.java`
- `backend/src/main/java/org/backend/mapper/UserMapper.java`
- `backend/src/main/resources/org/backend/mapper/UserMapper.xml`
- `backend/src/main/java/org/backend/entity/User.java`
- `backend/src/main/java/org/backend/utils/PasswordConfig.java`
- `backend/src/main/java/org/backend/utils/JwtUtils.java`
- `backend/src/main/java/org/backend/utils/AuthTokenResolver.java`
- `backend/src/main/java/org/backend/interceptor/JwtTokenUserInterceptor.java`
- `backend/src/main/java/org/backend/utils/WebConfig.java`
- `backend/src/main/resources/application.yml`
- `backend/src/main/resources/db/migration/V1__init_schema.sql`
- `backend/src/main/resources/db/migration/V2__add_user_profile_fields.sql`
- `frontend/src/views/auth/LoginView.vue`
- `frontend/src/api/user.ts`
- `frontend/src/types/user.ts`
- `frontend/src/utils/auth.ts`
- `frontend/src/utils/request.ts`
- `frontend/src/router/index.ts`
- `frontend/vite.config.ts`

## 当前限制

- 登录接口只支持按 `username` 登录，当前代码没有把邮箱登录接入 `POST /api/user/login`。
- 登录失败消息统一为 `用户名或密码错误`，不会区分账号不存在和密码错误，这有利于减少账号枚举风险，但前端也无法展示更细原因。
- JWT 保存在 `localStorage` 中，代码中没有使用 HttpOnly Cookie；如果前端发生 XSS，token 有被读取的风险。
- 用户端 token 只携带 `userId`、`role` 和 `tokenType` 等基础 claims，没有携带 token 版本号、设备 ID 或主动失效标识，当前主要依赖过期时间控制失效。
- 普通用户接口只校验 token 有效性和用户上下文，具体资源归属仍需业务 Service 单独判断。
- 前端登录态是本地持久化状态，页面刷新后可以恢复；但如果后端 token 已过期，只会在下一次接口请求收到 `401` 后清理本地登录态并跳转登录页。
- 当前报告只覆盖 Story 1.1 的本地账号登录与用户端 JWT 签发；GitHub OAuth、管理员登录、注册、找回密码和邮箱验证码不作为本报告主体。

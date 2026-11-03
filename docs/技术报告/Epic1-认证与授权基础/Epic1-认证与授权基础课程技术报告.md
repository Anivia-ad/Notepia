# Epic 1 认证与授权基础课程技术报告

## 摘要

本报告基于当前真实代码整理校园 Markdown 笔记社区中 Epic 1 “认证与授权基础”的实现情况。该 Epic 主要解决“谁在使用系统、能访问哪些接口、是否有权操作某条资源”三个问题，是后续笔记发布、编辑、删除、评论和后台治理的安全基础。

当前代码已经实现普通用户登录与 JWT 签发、后端登录态解析、用户端与管理端双拦截器、`/api/admin/**` 管理员保护，以及笔记编辑 / 删除的作者归属校验。评论发布已经使用当前登录用户作为评论作者；学生侧评论删除接口尚未实现，管理员评论治理归入后续 Epic 5。

## 需求分析

### 功能需求

1. 用户可以使用用户名和密码登录系统。
2. 登录成功后，后端返回包含 `userId`、`role`、`tokenType` 的用户端 JWT。
3. 后端可以从 `Authorization: Bearer <token>` 中解析登录态，并写入当前请求上下文。
4. `/api/user/**` 写操作接口必须要求普通用户登录。
5. `/api/admin/**` 后台接口必须要求管理员登录，并校验 `role = 1`。
6. 笔记编辑和删除必须在后端校验当前用户是否为笔记作者。
7. 前端路由守卫和按钮隐藏只作为体验优化，不能代替后端权限判断。

### 非功能需求

- 密码必须以 BCrypt 哈希存储和校验，接口响应不能返回密码字段。
- 普通用户 token 和管理员 token 需要通过不同 secret 和 `tokenType` 隔离。
- 未登录、token 无效、权限不足时应返回清晰的 UTF-8 JSON 响应。
- 权限判断应集中在拦截器和 Service 层，避免只依赖前端状态。

## 总体设计

系统采用前后端分离设计。前端 Vue 负责登录表单、登录态持久化、路由守卫和请求头注入；后端 Spring Boot 负责账号校验、JWT 签发、JWT 解析、当前用户上下文维护和资源归属校验。

```mermaid
flowchart LR
    A["LoginView / AdminLoginView"] --> B["user.ts / adminAuth.ts"]
    B --> C["LoginController / AdminLoginController"]
    C --> D["UserServiceImpl / UserMapper"]
    D --> E["user 表"]
    D --> F["BCryptPasswordEncoder"]
    D --> G["JwtUtils"]
    G --> H["localStorage loginUser / adminUser"]
    H --> I["request.ts 注入 Authorization"]
    I --> J["JwtTokenUserInterceptor / JwtTokenAdminInterceptor"]
    J --> K["UserContextHolder"]
    K --> L["业务 Service 归属校验"]
```

### 登录与授权时序图

```mermaid
sequenceDiagram
    participant U as 用户
    participant F as 前端登录页
    participant A as API封装
    participant C as LoginController
    participant S as UserServiceImpl
    participant M as UserMapper
    participant B as BCrypt
    participant J as JwtUtils
    participant L as localStorage

    U->>F: 输入用户名和密码
    activate F
    F->>A: login(form)
    activate A
    A->>C: POST /api/user/login
    activate C
    C->>S: login(request)
    activate S
    S->>M: findByUsername(username)
    activate M
    M-->>S: User(含密码哈希和角色)
    deactivate M
    S->>B: matches(rawPassword, passwordHash)
    activate B
    B-->>S: true / false
    deactivate B
    alt 密码正确
        S->>J: generateUserToken({userId, role})
        activate J
        J-->>S: JWT(tokenType=user)
        deactivate J
        S-->>C: LoginResponse
        deactivate S
        C-->>A: Result.success
        deactivate C
        A-->>F: 登录结果
        deactivate A
        F->>L: 保存 loginUser
        activate L
        L-->>F: 保存完成
        deactivate L
        F-->>U: 跳转课程页或 redirect
    else 用户名或密码错误
        S-->>C: BusinessException
        deactivate S
        C-->>A: Result.error
        deactivate C
        A-->>F: 显示错误提示
        deactivate A
        F-->>U: 停留登录页
    end
    deactivate F
```

## 数据库设计

### user 表

`user` 表是认证能力的核心表，初始化脚本为 `backend/src/main/resources/db/migration/V1__init_schema.sql`，用户资料字段由 `V2__add_user_profile_fields.sql` 补充。

| 字段 | 说明 |
| --- | --- |
| `id` | 用户 ID，自增主键 |
| `username` | 用户名，唯一索引 `uk_user_username` |
| `email` | 邮箱，唯一索引 `uk_user_email` |
| `password` | BCrypt 密码哈希 |
| `avatar` | 头像 URL |
| `role` | `0=学生`，`1=管理员` |
| `create_time` | 创建时间 |
| `update_time` | 更新时间 |
| `nickname` | V2 增加，用户昵称 |
| `bio` | V2 增加，个人简介 |

### 权限相关外键

| 表 | 字段 | 权限用途 |
| --- | --- | --- |
| `note` | `user_id` | 判断当前用户是否为笔记作者 |
| `comment` | `user_id` | 评论发布时写入当前登录用户 |

## 详细设计

### Story 1.1 登录接口与 JWT 签发

后端 `LoginController` 提供 `POST /api/user/login`。请求体使用 `LoginRequest`，字段为 `username` 和 `password`，并通过 `@NotBlank` 做基础校验。`UserServiceImpl.login()` 先按用户名查询 `user` 表，再使用 `BCryptPasswordEncoder.matches()` 校验明文密码和数据库哈希。成功后调用 `JwtUtils.generateUserToken()` 签发用户端 JWT，并返回 `LoginResponse`。

前端 `LoginView.vue` 调用 `frontend/src/api/user.ts` 中的 `login()`，登录成功后通过 `setLoginUser()` 保存到 `localStorage.loginUser`。之后普通用户接口由 `request.ts` 自动加入 `Authorization: Bearer <token>`。

### Story 1.2 后端登录态解析与权限基础设施

`WebConfig` 注册两个拦截器：

- `JwtTokenUserInterceptor`：拦截 `/api/user/**`，排除登录、注册、重置密码。
- `JwtTokenAdminInterceptor`：拦截 `/api/admin/**`，排除 `/api/admin/login`。

拦截器通过 `AuthTokenResolver` 读取 Bearer token，通过 `JwtUtils` 解析 claims，并把 `userId`、`role` 写入 `UserContextHolder`。请求结束后在 `afterCompletion()` 中清理线程上下文。

### Story 1.3 管理员接口保护

管理员登录接口为 `POST /api/admin/login`。`AdminLoginController` 使用 `UserMapper.findByUsername()` 查询用户、BCrypt 校验密码，并要求 `user.role == 1`。登录成功后调用 `JwtUtils.generateAdminToken()` 生成管理端 token。

访问 `/api/admin/**` 时，`JwtTokenAdminInterceptor` 使用管理端 secret 解析 token，并校验 `tokenType=admin` 和 `role=1`。未登录或 token 无效返回 `401`，非管理员返回 `403`。

### Story 1.4 笔记与评论归属校验

笔记归属校验落在 `NoteServiceImpl`：

- `editDetail(id)`：查询详情后校验 `currentUserId.equals(noteDetail.getUserId())`。
- `update(id, request)`：先用 `noteMapper.selectUserIdById(id)` 查询作者，再校验当前用户是否为作者。
- `delete(id)`：同样先查作者，再校验当前用户是否为作者。

评论发布通过 `CommentServiceImpl.create()` 获取 `UserContextHolder.getUserId()` 写入 `comment.user_id`，不允许前端指定评论作者。当前学生侧评论删除接口尚未实现。

## 关键代码

### 拦截器注册

```java
registry.addInterceptor(jwtTokenAdminInterceptor)
        .addPathPatterns("/api/admin/**")
        .excludePathPatterns("/api/admin/login");

registry.addInterceptor(jwtTokenUserInterceptor)
        .addPathPatterns("/api/user/**")
        .excludePathPatterns(
                "/api/user/login",
                "/api/user/register",
                "/api/user/reset-password"
        );
```

### JWT 类型隔离

```java
public String generateUserToken(Map<String, Object> claims) {
    claims.put(TOKEN_TYPE, USER_TOKEN);
    return generateJWT(claims, userKey, userTtl);
}

public String generateAdminToken(Map<String, Object> claims) {
    claims.put(TOKEN_TYPE, ADMIN_TOKEN);
    return generateJWT(claims, adminKey, adminTtl);
}
```

### 用户登录校验

```java
User user = userMapper.findByUsername(request.getUsername());
if (ObjectUtil.isNull(user)) {
    throw new BusinessException("用户名或密码错误");
}

boolean matches = passwordEncoder.matches(request.getPassword(), user.getPassword());
if (!matches) {
    throw new BusinessException("用户名或密码错误");
}
```

### 管理员角色校验

```java
if (role != ADMIN_ROLE) {
    AuthResponseWriter.writeForbidden(response, "无管理员权限");
    return false;
}
```

### 笔记作者归属校验

```java
Integer noteAuthorId = noteMapper.selectUserIdById(id);
if (ObjectUtil.isNull(noteAuthorId)) {
    throw new BusinessException("笔记不存在");
}

if (!currentUserId.equals(noteAuthorId)) {
    throw new BusinessException("无权限编辑该笔记");
}
```

## 测试与总结

### 测试建议

| 场景 | 预期结果 |
| --- | --- |
| 正确用户名密码登录 | 返回 `token`、`userId`、`role` |
| 错误密码登录 | 返回 `用户名或密码错误` |
| 无 token 访问 `/api/user/**` | 返回 `401` |
| 普通用户 token 访问 `/api/admin/**` | 返回 `401` 或 `403`，不能进入后台业务 |
| 管理员 token 访问 `/api/admin/stats` | 正常返回统计数据 |
| 非作者编辑 / 删除笔记 | 返回无权限业务错误 |

### 总结

Epic 1 已经建立了项目的基本安全边界：登录接口负责身份识别，JWT 负责请求态传递，拦截器负责接口入口保护，Service 层负责资源归属校验。当前实现足以支撑课程项目的用户端写操作和后台管理能力。后续如果继续增强，可以补充 token 主动失效、刷新 token、学生侧评论删除归属校验和更细粒度的错误码体系。

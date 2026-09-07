# GitHub 第三方登录技术文档

## 结论

当前项目的 GitHub 第三方登录已经落地。实现方式是：前端从登录页跳转后端 OAuth 授权入口，后端使用 JustAuth 生成 GitHub 授权地址并处理回调，随后把 GitHub 用户映射成本地 `user`，签发项目自己的 JWT，再通过 Redis 中的一次性 `ticket` 让前端换取正式登录态。

核心原则是：GitHub 只负责外部身份认证，系统内的登录态、角色和接口鉴权仍由本项目自己的 `LoginResponse`、JWT 和 `user.role` 负责。

## 关键文件

| 层级 | 文件 | 作用 |
| --- | --- | --- |
| 后端 Controller | `backend/src/main/java/org/backend/controller/OAuthController.java` | 暴露 GitHub 授权、回调、ticket 交换接口 |
| 后端 Service | `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java` | 本地用户映射、OAuth 绑定、JWT 生成、ticket 存取 |
| 后端配置 | `backend/src/main/java/org/backend/config/OAuthConfig.java` | 提供 Redis 版 JustAuth `AuthStateCache` |
| 配置属性 | `backend/src/main/java/org/backend/properties/OAuthProperties.java` | 绑定 `notepia.oauth.*` 配置 |
| 数据库迁移 | `backend/src/main/resources/db/migration/V3__add_user_oauth_account_table.sql` | 创建第三方账号绑定表 |
| 数据库迁移 | `backend/src/main/resources/db/migration/V4__simplify_user_oauth_account_table.sql` | 删除暂不保存的第三方 token 字段 |
| MyBatis | `backend/src/main/resources/org/backend/mapper/UserOauthAccountMapper.xml` | 查询和插入 OAuth 绑定记录 |
| 前端登录页 | `frontend/src/views/auth/LoginView.vue` | 展示 GitHub 登录按钮并跳转授权入口 |
| 前端回调页 | `frontend/src/views/auth/OAuthCallbackView.vue` | 读取 ticket，交换 `LoginResponse`，保存登录态 |
| 前端路由 | `frontend/src/router/index.ts` | 注册 `/oauth/callback` 公共回调路由 |

## 依赖与配置

后端依赖 JustAuth：`backend/pom.xml:204` 引入 `me.zhyd.oauth:JustAuth:1.16.7`。项目也引入了 Spring Security 的密码编码能力和 OAuth2 client 依赖，但 GitHub 登录主流程由 JustAuth 控制。

OAuth 配置项位于 `notepia.oauth`：

```yaml
notepia:
  oauth:
    frontend-callback-url: ${OAUTH_FRONTEND_CALLBACK_URL:http://localhost:5173/oauth/callback}
    github:
      client-id: ${GITHUB_CLIENT_ID:}
      client-secret: ${GITHUB_CLIENT_SECRET:}
      redirect-uri: ${GITHUB_REDIRECT_URI:http://localhost:8080/api/oauth/callback/github}
```

证据：`backend/src/main/resources/application.yml:110` 到 `backend/src/main/resources/application.yml:115`。

注意：`backend/src/main/resources/application-dev.yml` 当前含有本地 GitHub OAuth 配置。技术文档不应复制实际 secret；对外共享前应旋转已提交的 secret，并改用环境变量或未提交的本地覆盖文件。

## 数据模型

第三方账号绑定表为 `user_oauth_account`。`V3__add_user_oauth_account_table.sql:1` 创建该表，关键字段包括：

| 字段 | 含义 |
| --- | --- |
| `user_id` | 本地用户 ID |
| `provider` | 第三方来源，当前实现固定使用 `github` |
| `provider_user_id` | GitHub 返回的用户唯一 ID |
| `provider_username` | GitHub 登录名 |
| `email` | GitHub 返回邮箱 |
| `email_verified` | 邮箱验证标记 |
| `avatar` | GitHub 头像 URL |

唯一约束为 `provider + provider_user_id`，证据是 `backend/src/main/resources/db/migration/V3__add_user_oauth_account_table.sql:18`。这保证同一个 GitHub 账号只绑定到一条本地映射。

`V4__simplify_user_oauth_account_table.sql:1` 删除了 `display_name`、`access_token_encrypted`、`refresh_token_encrypted`、`expires_at`，说明当前版本不保存 GitHub access token 或 refresh token。

## 接口设计

| 方法 | 路径 | 作用 | 主要代码 |
| --- | --- | --- | --- |
| `GET` | `/api/oauth/authorize/github` | 生成 GitHub 授权地址并重定向 | `OAuthController.authorizeAuth()` |
| `GET` | `/api/oauth/callback/github` | 接收 GitHub 回调，完成本地登录映射，生成 ticket | `OAuthController.callbackGithub()` |
| `POST` | `/api/oauth/exchange/github` | 前端用 ticket 换取本项目 `LoginResponse` | `OAuthController.exchange()` |

接口契约已记录在 `docs/references/api-contracts.md:47` 到 `docs/references/api-contracts.md:63`。

## 登录流程

```mermaid
sequenceDiagram
    participant Browser as 浏览器
    participant Vue as Vue 前端
    participant Backend as Spring Boot 后端
    participant GitHub as GitHub OAuth
    participant Redis as Redis
    participant DB as MySQL

    Browser->>Vue: 点击 GitHub 登录
    Vue->>Backend: GET /api/oauth/authorize/github
    Backend->>Redis: 写入 OAuth state
    Backend-->>Browser: 302 跳转 GitHub 授权页
    Browser->>GitHub: 授权并登录 GitHub
    GitHub-->>Backend: GET /api/oauth/callback/github?code=...&state=...
    Backend->>Redis: 校验并消费 state
    Backend->>GitHub: JustAuth 换取用户资料
    Backend->>DB: 查询或创建 user / user_oauth_account
    Backend->>Backend: 生成本项目 JWT
    Backend->>Redis: 写入 2 分钟一次性 ticket
    Backend-->>Browser: 302 /oauth/callback?ticket=...
    Vue->>Backend: POST /api/oauth/exchange/github?ticket=...
    Backend->>Redis: getAndDelete ticket
    Backend-->>Vue: LoginResponse
    Vue->>Vue: localStorage 保存 loginUser
```

### 1. 前端发起登录

登录页 `LoginView.vue` 中 `handleGithubLogin()` 直接把浏览器跳到 `/api/oauth/authorize/github`，证据是 `frontend/src/views/auth/LoginView.vue:55` 到 `frontend/src/views/auth/LoginView.vue:57`。开发环境下，Vite 把 `/api` 代理到后端 `http://localhost:8080`，证据是 `frontend/vite.config.ts:67` 到 `frontend/vite.config.ts:74`。

### 2. 后端生成 GitHub 授权地址

`OAuthController` 挂载在 `/api/oauth`，证据是 `backend/src/main/java/org/backend/controller/OAuthController.java:26` 到 `backend/src/main/java/org/backend/controller/OAuthController.java:28`。

`authorizeAuth()` 调用 `getGithubAuthRequest()` 创建 JustAuth 的 `AuthGithubRequest`，然后用 `AuthStateUtils.createState()` 生成 state 并重定向，证据是 `backend/src/main/java/org/backend/controller/OAuthController.java:44` 到 `backend/src/main/java/org/backend/controller/OAuthController.java:49`。

授权 URL 会追加 `prompt=select_account`，证据是 `backend/src/main/java/org/backend/controller/OAuthController.java:82` 到 `backend/src/main/java/org/backend/controller/OAuthController.java:87`。这用于避免 GitHub 浏览器会话静默复用账号。

### 3. Redis 保存并消费 OAuth state

`OAuthConfig` 定义 JustAuth `AuthStateCache`，使用 Redis key 前缀 `oauth:state:`，默认 TTL 为 10 分钟，证据是 `backend/src/main/java/org/backend/config/OAuthConfig.java:15` 到 `backend/src/main/java/org/backend/config/OAuthConfig.java:20`。

`containsKey()` 通过 `getAndDelete()` 校验并消费 state，证据是 `backend/src/main/java/org/backend/config/OAuthConfig.java:37` 到 `backend/src/main/java/org/backend/config/OAuthConfig.java:40`。这意味着同一个 state 只能使用一次。

### 4. GitHub 回调与本地登录映射

GitHub 回调进入 `callbackGithub()`，后端调用 `githubAuthRequest.login(callback)` 让 JustAuth 完成 code 换取与用户资料解析，证据是 `backend/src/main/java/org/backend/controller/OAuthController.java:52` 到 `backend/src/main/java/org/backend/controller/OAuthController.java:55`。

如果 JustAuth 返回失败，后端抛出业务异常，证据是 `backend/src/main/java/org/backend/controller/OAuthController.java:57` 到 `backend/src/main/java/org/backend/controller/OAuthController.java:59`。

成功后进入 `OAuthLoginServiceImpl.loginWithGithub()`：

- 使用 `authUser.getUuid()` 作为 GitHub 用户唯一 ID，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:52` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:58`。
- 如果绑定已存在，加载本地用户并同步 GitHub 用户名、头像、昵称，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:60` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:67`，同步 SQL 在 `backend/src/main/resources/org/backend/mapper/UserMapper.xml:64` 到 `backend/src/main/resources/org/backend/mapper/UserMapper.xml:70`。
- 如果绑定不存在，创建本地用户，默认 `role = 0`，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:70` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:82`。
- 创建 `user_oauth_account` 绑定记录，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:84` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:96`。

用户名策略：

- 优先使用 GitHub 返回的 username。
- username 为空时，使用 `github_` 加 provider user id 哈希。
- username 被其他本地用户占用时，追加短哈希后缀。

证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:157` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:180`。

邮箱策略：

- GitHub 邮箱非空且本地未占用时直接使用。
- 否则生成 `github_<hash>@oauth.local` 占位邮箱。

证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:195` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:201`。

### 5. 后端签发项目 JWT

`buildLoginResponse()` 构造 JWT claims，写入 `userId` 和 `role`，再调用 `jwtUtils.generateUserToken()`，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:214` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:226`。

`JwtUtils.generateUserToken()` 会补充 `tokenType = user` 并按用户端密钥签名，证据是 `backend/src/main/java/org/backend/utils/JwtUtils.java:44` 到 `backend/src/main/java/org/backend/utils/JwtUtils.java:47`。

返回结构为 `LoginResponse(token, userId, username, email, role, avatar)`，证据是 `backend/src/main/java/org/backend/vo/LoginResponse.java:14` 到 `backend/src/main/java/org/backend/vo/LoginResponse.java:20`。

### 6. 一次性 ticket 交换

后端不会把 JWT 直接拼进重定向 URL。回调成功后，`callbackGithub()` 先创建 ticket，再把浏览器重定向到前端回调页，证据是 `backend/src/main/java/org/backend/controller/OAuthController.java:61` 到 `backend/src/main/java/org/backend/controller/OAuthController.java:64`。

ticket 实现细节：

- Redis key 前缀：`oauth:login-ticket:`
- TTL：2 分钟
- 内容：序列化后的 `LoginResponse`
- 兑换方式：`getAndDelete()`，兑换成功即删除

证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:32` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:33`、`backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:101` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:120`。

如果 ticket 为空或已失效，后端抛出业务异常，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:115` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:124`。

### 7. 前端落地登录态

前端路由注册 `/oauth/callback` 为公共页，证据是 `frontend/src/router/index.ts:29` 到 `frontend/src/router/index.ts:34`。

`OAuthCallbackView.vue` 挂载后读取 query 中的 `ticket`。如果 ticket 不存在，提示登录失败并回到 `/login`，证据是 `frontend/src/views/auth/OAuthCallbackView.vue:12` 到 `frontend/src/views/auth/OAuthCallbackView.vue:25`。

ticket 存在时，前端调用 `post<LoginUser>('/oauth/exchange/github', undefined, { params: { ticket } })`，证据是 `frontend/src/views/auth/OAuthCallbackView.vue:28` 到 `frontend/src/views/auth/OAuthCallbackView.vue:33`。由于 Axios baseURL 是 `/api`，实际请求为 `/api/oauth/exchange/github`，证据是 `frontend/src/utils/request.ts:8` 到 `frontend/src/utils/request.ts:10`。

交换成功后，前端调用 `setLoginUser(loginUser)` 存入 `localStorage`，然后跳转 `/courses`，证据是 `frontend/src/views/auth/OAuthCallbackView.vue:35` 到 `frontend/src/views/auth/OAuthCallbackView.vue:37`。`setLoginUser()` 的实现是写入 `localStorage['loginUser']`，证据是 `frontend/src/utils/auth.ts:26` 到 `frontend/src/utils/auth.ts:28`。

## 鉴权边界

后端当前只对 `/api/admin/**` 和 `/api/user/**` 注册 JWT 拦截器，证据是 `backend/src/main/java/org/backend/utils/WebConfig.java:20` 到 `backend/src/main/java/org/backend/utils/WebConfig.java:31`。`/api/oauth/**` 不在这两个拦截范围内，因此 OAuth 授权、回调和 ticket 交换是匿名可访问接口。

OAuth 登录最终返回的是用户端 JWT，所以后续访问 `/api/user/**` 时仍走普通用户 JWT 校验。JWT 中会携带 `userId` 和 `role`，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:214` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:217`。

## 安全设计点

已实现的安全点：

- OAuth state 存 Redis，10 分钟 TTL，并通过 `getAndDelete()` 一次性消费。
- 授权入口追加 `prompt=select_account`，降低 GitHub 会话静默复用账号的概率。
- 回调 URL 不直接暴露 JWT，只暴露短时 ticket。
- ticket 存 Redis，2 分钟 TTL，并通过 `getAndDelete()` 一次性兑换。
- GitHub access token 不落库，当前绑定表只保存身份映射和基础资料。
- 本地接口权限仍依赖项目 JWT，不把 GitHub token 当作业务访问凭证。

需要注意的风险：

- 当前工作区没有 OAuth 专项自动化测试。建议补 `OAuthLoginServiceImpl` 的用户名冲突、首次登录、重复登录、ticket 复用失败测试。
- `application-dev.yml` 中存在本地 GitHub OAuth 凭据。对外提交、展示或部署前应旋转该 secret，并改为环境变量注入。
- Redis 是必需依赖；Redis 不可用会影响 state 校验和 ticket 交换。

## 本地联调步骤

1. 启动 Redis。
2. 设置 GitHub OAuth App 的 callback URL 为后端回调地址，例如 `http://localhost:8080/api/oauth/callback/github`。
3. 配置环境变量：

```powershell
$env:GITHUB_CLIENT_ID = "<your-client-id>"
$env:GITHUB_CLIENT_SECRET = "<your-client-secret>"
$env:GITHUB_REDIRECT_URI = "http://localhost:8080/api/oauth/callback/github"
$env:OAUTH_FRONTEND_CALLBACK_URL = "http://localhost:5173/oauth/callback"
```

4. 启动后端和前端。
5. 打开 `http://localhost:5173/login`，点击 GitHub 登录。
6. GitHub 授权后应回到 `/oauth/callback?ticket=...`。
7. 前端应自动调用 `/api/oauth/exchange/github`，保存 `loginUser`，跳转 `/courses`。
8. 数据库应出现或复用一条 `user_oauth_account(provider='github', provider_user_id=...)`。

## 验证清单

| 场景 | 预期 |
| --- | --- |
| 首次 GitHub 登录 | 创建本地 `user`，默认 `role = 0`，并创建 OAuth 绑定 |
| 再次 GitHub 登录 | 复用已有绑定，必要时同步用户名、头像、昵称 |
| 同一 ticket 使用两次 | 第一次成功，第二次失败并提示凭证失效 |
| ticket 超过 2 分钟 | 兑换失败 |
| GitHub 未返回邮箱或邮箱已占用 | 使用 `github_<hash>@oauth.local` 占位邮箱 |
| 本地用户名冲突 | 追加短哈希后缀或使用兜底 `github_<hash>` |

## 调查产物

BMAD 调查 case file：`_bmad-output/implementation-artifacts/investigations/github-oauth-login-investigation.md`。

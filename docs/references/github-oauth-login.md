# GitHub 第三方登录技术文档

## 结论

当前项目的 GitHub 第三方登录已经落地。实现方式是：前端从登录页跳转后端 OAuth 授权入口，后端使用 JustAuth 生成 GitHub 授权地址并处理回调，随后把 GitHub 用户映射成本地 `user`，签发项目自己的 JWT，再通过 Redis 中的一次性 `ticket` 让前端换取正式登录态。

核心原则是：GitHub 只负责外部身份认证，系统内的登录态、角色和接口鉴权仍由本项目自己的 `LoginResponse`、JWT 和 `user.role` 负责。

## 关键文件

| 层级 | 文件 | 作用 |
| --- | --- | --- |
| 后端 Controller | `backend/src/main/java/org/backend/controller/OAuthController.java` | 暴露多平台授权（`/authorize/{provider}`）、回调（`/callback/{provider}`）、通用 ticket 交换（`/exchange`）接口 |
| 后端策略接口 | `backend/src/main/java/org/backend/service/oauth/OAuthLoginStrategy.java` | 定义第三方平台授权（`authorize`）与登录认证（`login`）策略接口 |
| 后端具体策略 | `backend/src/main/java/org/backend/service/oauth/GithubLoginStrategy.java` | GitHub 登录策略实现，注入 `AuthGithubRequest`，追加 `prompt=select_account` |
| 后端策略注册表 | `backend/src/main/java/org/backend/service/oauth/OAuthLoginStrategyRegistry.java` | 策略注册表，根据 provider 查找策略，防重复注册 |
| 后端 State 缓存 | `backend/src/main/java/org/backend/service/oauth/RedisAuthStateCache.java` | 按平台隔离命名空间（`oauth:state:<provider>:<state>`）的 Redis State 缓存 |
| 后端 Service | `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java` | 平台无关的本地用户映射（`login(provider, identity)`）、OAuth 绑定、JWT 生成、ticket 存取 |
| 后端配置 | `backend/src/main/java/org/backend/config/OAuthConfig.java` | 显式装配 `OAuthLoginStrategyRegistry`，按平台隔离命名空间注入 `RedisAuthStateCache` |
| 配置属性 | `backend/src/main/java/org/backend/properties/OAuthProperties.java` | 绑定 `notepia.oauth.*` 配置 |
| 数据库迁移 | `backend/src/main/resources/db/migration/V3__add_user_oauth_account_table.sql` | 创建第三方账号绑定表 |
| 数据库迁移 | `backend/src/main/resources/db/migration/V4__simplify_user_oauth_account_table.sql` | 删除暂不保存的第三方 token 字段 |
| MyBatis | `backend/src/main/resources/org/backend/mapper/UserOauthAccountMapper.xml` | 查询和插入 OAuth 绑定记录 |
| 前端登录页 | `frontend/src/views/auth/LoginView.vue` | 展示 GitHub 登录按钮并跳转授权入口 |
| 前端回调页 | `frontend/src/views/auth/OAuthCallbackView.vue` | 读取 ticket，调用 `/api/oauth/exchange` 交换 `LoginResponse`，保存登录态 |
| 前端路由 | `frontend/src/router/index.ts` | 注册 `/oauth/callback` 公共回调路由 |
| 设计图表 | `docs/references/oauth-class-diagram.md` | 记录重构后的 UML 类图、接口与实现继承层级及包含依赖关系 |

## 依赖与配置

后端依赖 JustAuth：`backend/pom.xml` 引入 `me.zhyd.oauth:JustAuth:1.16.7`。项目保留了 Spring Security 的密码编码能力（BCrypt），已移除冗余的 `spring-boot-starter-oauth2-client` 依赖；OAuth 多平台登录全流程由 JustAuth 与策略实现控制。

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

证据：`backend/src/main/resources/application.yml:111` 到 `backend/src/main/resources/application.yml:116`。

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
| `GET` | `/api/oauth/authorize/{provider}` | 生成指定平台授权地址并重定向（当前已启用 `github`） | `OAuthController.authorize()` / `GithubLoginStrategy.authorize()` |
| `GET` | `/api/oauth/callback/{provider}` | 接收第三方回调，完成本地登录映射，生成 ticket（当前已启用 `github`） | `OAuthController.callback()` / `GithubLoginStrategy.login()` |
| `POST` | `/api/oauth/exchange` | 前端用 ticket 换取本项目 `LoginResponse`（旧 `/exchange/github` 路径已下线） | `OAuthController.exchange()` |

接口契约已记录在 `docs/references/api-contracts.md:48` 到 `docs/references/api-contracts.md:64`。

## 登录流程

```mermaid
sequenceDiagram
    autonumber
    participant Browser as 浏览器
    participant Vue as Vue 前端 (Login / Callback)
    participant Controller as OAuthController
    participant Registry as OAuthLoginStrategyRegistry
    participant Strategy as OAuthLoginStrategy (如 Github)
    participant StateCache as RedisAuthStateCache (Redis)
    participant Provider as 第三方平台 (GitHub 等)
    participant Service as OAuthLoginServiceImpl
    participant DB as MySQL (user / user_oauth_account)

    Browser->>Vue: 点击第三方平台登录按钮
    Vue->>Controller: GET /api/oauth/authorize/{provider}
    Controller->>Registry: getStrategy(provider) [忽略大小写与空格]
    Registry-->>Controller: 返回已启用的 OAuthLoginStrategy
    Controller->>Strategy: authorize(state)
    Strategy->>StateCache: cache(state, 10分钟 TTL)<br/>key: oauth:state:{provider}:{state}
    Strategy-->>Controller: 授权 URL (GitHub 追加 prompt=select_account)
    Controller-->>Browser: 302 重定向至第三方授权页

    Browser->>Provider: 用户确认授权或取消
    Provider-->>Controller: GET /api/oauth/callback/{provider}?code=...&state=...
    Controller->>Registry: getStrategy(provider)
    Controller->>Strategy: executeLogin(callback)
    Strategy->>StateCache: containsKey(state) -> getAndDelete 原子校验并消费

    alt 平台认证失败 / state 失效或跨平台 / 用户取消
        Strategy-->>Controller: 抛出 BusinessException
        Controller-->>Browser: 302 重定向 /oauth/callback?error=...
        Browser->>Vue: 进入 OAuthCallbackView
        Vue->>Vue: ElMessage.error(error) 并跳转 /login
    else 平台认证成功
        Strategy->>Provider: code 换取令牌并拉取 AuthUser
        Strategy-->>Controller: 返回 AuthUser
        Controller->>Service: login(provider, identity)
        Service->>DB: findByProviderAndProviderUserId(provider, uuid)
        alt 首次登录该平台账号
            Service->>DB: 校验用户名与邮箱冲突，insert user (role=0)
            Service->>DB: insert user_oauth_account (并发冲突时回查恢复)
        else 已绑定过该平台账号
            Service->>DB: 读取本地 user，按需更新 user 与 user_oauth_account 资料
        end
        Service-->>Controller: 生成本站 JWT 并返回 LoginResponse
        Controller->>Service: createLoginTicket(loginResponse)
        Service->>StateCache: 写入 oauth:login-ticket:{ticket} (2分钟 TTL)
        Controller-->>Browser: 302 重定向 /oauth/callback?ticket=...
        Browser->>Vue: 进入 OAuthCallbackView
        Vue->>Controller: POST /api/oauth/exchange?ticket=...
        Controller->>Service: exchangeLoginTicket(ticket)
        Service->>StateCache: getAndDelete 一次性消费 ticket
        Service-->>Vue: Result.success(LoginResponse)
        Vue->>Vue: setLoginUser 保存至 localStorage 并跳转 /courses
    end
```

### 1. 前端发起登录

登录页 `LoginView.vue` 中 `handleGithubLogin()` 直接把浏览器跳到 `/api/oauth/authorize/github`，证据是 `frontend/src/views/auth/LoginView.vue:55` 到 `frontend/src/views/auth/LoginView.vue:57`。开发环境下，Vite 把 `/api` 代理到后端 `http://localhost:8080`，证据是 `frontend/vite.config.ts:70` 到 `frontend/vite.config.ts:76`。

### 2. 后端生成 GitHub 授权地址

`OAuthController` 挂载在 `/api/oauth`，证据是 `backend/src/main/java/org/backend/controller/OAuthController.java:28` 到 `backend/src/main/java/org/backend/controller/OAuthController.java:31`。
`authorize()` 根据路径参数 `provider` 从注册表获取策略并调用 `strategy.authorize(state)` 重定向，证据是 `backend/src/main/java/org/backend/controller/OAuthController.java:46` 到 `backend/src/main/java/org/backend/controller/OAuthController.java:50`。

GitHub 策略实现 `GithubLoginStrategy.authorize()` 在授权 URL 追加 `prompt=select_account`，证据是 `backend/src/main/java/org/backend/service/oauth/GithubLoginStrategy.java:23` 到 `backend/src/main/java/org/backend/service/oauth/GithubLoginStrategy.java:29`。这用于避免 GitHub 浏览器会话静默复用账号。

### 3. Redis 保存并消费 OAuth state

`RedisAuthStateCache` 实现 JustAuth 的 `AuthStateCache`，按平台隔离命名空间，key 为 `oauth:state:<provider>:<state>`，默认 TTL 为 10 分钟，证据是 `backend/src/main/java/org/backend/service/oauth/RedisAuthStateCache.java:15` 到 `backend/src/main/java/org/backend/service/oauth/RedisAuthStateCache.java:24`。

`OAuthConfig` 在装配 `OAuthLoginStrategyRegistry` 时为 GitHub 策略注入专属的 `RedisAuthStateCache`，证据是 `backend/src/main/java/org/backend/config/OAuthConfig.java:28` 到 `backend/src/main/java/org/backend/config/OAuthConfig.java:35`。

`containsKey()` 通过 `stringRedisTemplate.opsForValue().getAndDelete()` 校验并消费 state，证据是 `backend/src/main/java/org/backend/service/oauth/RedisAuthStateCache.java:42` 到 `backend/src/main/java/org/backend/service/oauth/RedisAuthStateCache.java:45`。这意味着同一个 state 只能使用一次，且不同平台之间的 state 无法跨平台串用。

### 4. GitHub 回调与本地登录映射
GitHub 回调进入 `OAuthController.callback()`，调用 `strategy.executeLogin(callback)` 完成平台认证并提取 `AuthUser identity`，证据是 `backend/src/main/java/org/backend/controller/OAuthController.java:52` 到 `backend/src/main/java/org/backend/controller/OAuthController.java:58`。

`OAuthLoginStrategy.executeLogin()` 默认方法调用 `strategy.login(callback)`，若认证失败抛出统一业务异常，证据是 `backend/src/main/java/org/backend/service/oauth/OAuthLoginStrategy.java:34` 到 `backend/src/main/java/org/backend/service/oauth/OAuthLoginStrategy.java:43`。

成功后进入公共登录服务 `OAuthLoginServiceImpl.login(String provider, AuthUser identity)`，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:52` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:103`：

- 使用 `identity.getUuid()` 作为平台用户唯一 ID，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:57` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:60`。
- 如果绑定已存在，加载本地用户并同步第三方平台用户名、头像、昵称，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:64` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:72`，同步 SQL 在 `backend/src/main/resources/org/backend/mapper/UserMapper.xml:64` 到 `backend/src/main/resources/org/backend/mapper/UserMapper.xml:71`。
- 如果绑定不存在，创建本地用户，默认 `role = 0`，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:74` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:86`。
- 创建 `user_oauth_account` 绑定记录，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:88` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:100`。

用户名策略：

- 优先使用第三方平台返回的 username。
- username 为空时，生成 `<provider>_<hash>`（使用 provider 与 providerUserId 的哈希）。
- username 被其他本地用户占用时，追加短哈希后缀。
- 兜底生成 `<provider>_<hash>`。

证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:160` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:183` 与 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:137` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:139`。

邮箱策略：

- 第三方邮箱非空且本地未占用时直接使用。
- 否则生成 `<provider>_<hash>@oauth.local` 占位邮箱（provider 与 providerUserId 联合参与哈希输入，防跨平台冲突）。

证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:200` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:211`。

### 5. 后端签发项目 JWT

`buildLoginResponse()` 构造 JWT claims，写入 `userId` 和 `role`，再调用 `jwtUtils.generateUserToken()`，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:223` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:236`。

`JwtUtils.generateUserToken()` 会补充 `tokenType = user` 并按用户端密钥签名，证据是 `backend/src/main/java/org/backend/utils/JwtUtils.java:44` 到 `backend/src/main/java/org/backend/utils/JwtUtils.java:47`。

返回结构为 `LoginResponse(token, userId, username, email, role, avatar)`，证据是 `backend/src/main/java/org/backend/vo/LoginResponse.java:14` 到 `backend/src/main/java/org/backend/vo/LoginResponse.java:20`。

### 6. 一次性 ticket 交换

后端不会把 JWT 直接拼进重定向 URL。回调成功后，`OAuthController.callback()` 调用 `createLoginTicket()` 创建 ticket，再把浏览器重定向到前端回调页，证据是 `backend/src/main/java/org/backend/controller/OAuthController.java:58` 到 `backend/src/main/java/org/backend/controller/OAuthController.java:61`。前端调用 `POST /api/oauth/exchange` 时由 `OAuthController.exchange()` 兑换票据，证据是 `backend/src/main/java/org/backend/controller/OAuthController.java:63` 到 `backend/src/main/java/org/backend/controller/OAuthController.java:66`。

ticket 实现细节：

- Redis key 前缀：`oauth:login-ticket:`
- TTL：2 分钟
- 内容：序列化后的 `LoginResponse`
- 兑换方式：`getAndDelete()`，兑换成功即删除

证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:33` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:34`、`106` 到 `116` 以及 `119` 到 `135`。

如果 ticket 为空或已失效，后端抛出业务异常，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:120` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:128`。

### 7. 前端落地登录态

前端路由注册 `/oauth/callback` 为公共页，证据是 `frontend/src/router/index.ts:28` 到 `frontend/src/router/index.ts:35`。

`OAuthCallbackView.vue` 挂载后读取 query 中的 `ticket`。如果 ticket 不存在，提示第三方登录失败并回到 `/login`，证据是 `frontend/src/views/auth/OAuthCallbackView.vue:12` 到 `frontend/src/views/auth/OAuthCallbackView.vue:26`。

ticket 存在时，前端调用 `post<LoginUser>('/oauth/exchange', undefined, { params: { ticket } })`，证据是 `frontend/src/views/auth/OAuthCallbackView.vue:29` 到 `frontend/src/views/auth/OAuthCallbackView.vue:33`。由于 Axios baseURL 是 `/api`，实际请求为 `/api/oauth/exchange`，证据是 `frontend/src/utils/request.ts:8` 到 `frontend/src/utils/request.ts:11`。

交换成功后，前端调用 `setLoginUser(loginUser)` 存入 `localStorage`，然后跳转 `/courses`，证据是 `frontend/src/views/auth/OAuthCallbackView.vue:35` 到 `frontend/src/views/auth/OAuthCallbackView.vue:37`。`setLoginUser()` 的实现是写入 `localStorage['loginUser']`，证据是 `frontend/src/utils/auth.ts:26` 到 `frontend/src/utils/auth.ts:28`。

## 鉴权边界

后端当前只对 `/api/admin/**` 和 `/api/user/**` 注册 JWT 拦截器，证据是 `backend/src/main/java/org/backend/utils/WebConfig.java:28` 到 `backend/src/main/java/org/backend/utils/WebConfig.java:39`。`/api/oauth/**` 不在这两个拦截范围内，因此 OAuth 授权、回调和 ticket 交换是匿名可访问接口。

OAuth 登录最终返回的是用户端 JWT，所以后续访问 `/api/user/**` 时仍走普通用户 JWT 校验。JWT 中会携带 `userId` 和 `role`，证据是 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:224` 到 `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java:227`。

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
7. 前端应自动调用 `/api/oauth/exchange`，保存 `loginUser`，跳转 `/courses`。
8. 数据库应出现或复用一条 `user_oauth_account(provider='github', provider_user_id=...)`。

## 验证清单

| 场景 | 预期 |
| --- | --- |
| 首次 GitHub 登录 | 创建本地 `user`，默认 `role = 0`，并创建 OAuth 绑定 |
| 再次 GitHub 登录 | 复用已有绑定，必要时同步用户名、头像、昵称 |
| 同一 ticket 使用两次 | 第一次成功，第二次失败并提示凭证失效 |
| ticket 超过 2 分钟 | 兑换失败 |
| 第三方未返回邮箱或邮箱已占用 | 使用 `<provider>_<hash>@oauth.local`（如 `github_<hash>@oauth.local`）占位邮箱 |
| 本地用户名冲突 | 追加短哈希后缀或使用兜底 `<provider>_<hash>`（如 `github_<hash>`） |

## 调查产物

BMAD 调查 case file：`_bmad-output/implementation-artifacts/investigations/github-oauth-login-investigation.md`。

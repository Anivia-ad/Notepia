# 认证与 RBAC

## 目的

定义项目当前认证实现现实、已有授权基础设施以及目标 RBAC 边界。

## 何时阅读

在实现登录、JWT、路由守卫、拦截器、后端权限校验或资源归属校验前阅读。

## 事实来源

基于当前后端登录控制器、拦截器、JWT 工具、密码配置和权限相关文档整理。

## 最后更新

已根据当前代码实现进度更新到 2026-06-14。

## 当前现实

当前仓库已经不再是“完全没有认证能力”的状态，已具备以下基础：

- 已实现 `POST /api/user/login`
- 已实现 `POST /api/user/register`
- 已实现基于策略模式的多平台第三方登录体系（当前已启用 GitHub 策略）：
  - `GET /api/oauth/authorize/{provider}`
  - `GET /api/oauth/callback/{provider}`
  - `POST /api/oauth/exchange`（凭一次性 ticket 换取本项目 `LoginResponse`）
- 已存在 `JwtTokenUserInterceptor`
- 已存在 `JwtTokenAdminInterceptor`
- 已存在 `JwtUtils`
- 已存在 `AuthTokenResolver`
- 已存在 `UserContextHolder`
- 已存在 `CurrentUser`
- 已存在 `PasswordConfig`
- 已使用 BCrypt 做密码校验

## 当前登录模型

### 登录接口

- 路径：`POST /api/user/login`
- 请求体：`LoginRequest`
- 返回体：`LoginResponse`（包装在 `Result` 中）

### 注册接口

- 路径：`POST /api/user/register`
- 请求体：`RegisterRequest`
- 请求字段：`username`、`email`、`password`、`verificationCode`
- 返回体：`LoginResponse`（包装在 `Result` 中）
- 新注册用户默认 `role = 0`
- 头像由后端写入默认头像，后续通过个人中心修改

### 密码处理

- 请求密码只作为登录输入使用
- 数据库存储密码为 BCrypt 哈希
- 登录时通过 BCrypt 进行匹配
- 响应中不返回密码或哈希值

## 当前 JWT / 登录态基础设施

当前代码已体现出以下机制：

- Token 由 `AuthTokenResolver` 解析
- JWT 中读取 `userId` 与 `role`
- 当前用户信息保存在 `UserContextHolder`
- 请求完成后清理上下文
- 未登录或 Token 无效时返回 `401`
- `POST /api/user/note` 发布笔记业务接口已复用该上下文读取当前用户 ID，并已通过前后端联调验收
- `GET /api/user/note/{id}/edit` 与 `PUT /api/user/note/{id}` 已复用该上下文完成编辑回显和编辑保存的作者归属校验
- `DELETE /api/user/note/{id}` 已复用该上下文完成删除自己的笔记作者归属校验
- `POST /api/user/comments` 已复用该上下文读取当前评论作者 ID；管理员评论删除已通过 `/api/admin/comment/{id}` 走独立后台治理链路
- 注册 / 找回密码验证码继续使用公开接口 `POST /api/verification/send-code`；修改密码 / 邮箱验证码使用登录接口 `POST /api/user/verification/send-code`
- 验证码校验与消费不再额外暴露独立校验接口，而是在 `PUT /api/user/profile`、`PUT /api/user/email`、`PUT /api/user/reset-password` 业务流程内完成
- 邮箱验证码用途当前包含 `REGISTER`、`PASSWORD_CHANGE`、`PASSWORD_RESET`、`EMAIL_CHANGE`

## 当前登录拦截范围

`JwtTokenUserInterceptor` 当前会检查 `/api/user/**` 用户端接口：

- `POST /api/user/note`
- `GET /api/user/note/{id}/edit`
- `PUT /api/user/note/{id}`
- `DELETE /api/user/note/{id}`
- `POST /api/user/comments`
- `/api/user/profile`、`/api/user/stats`、`/api/user/notes`、`/api/user/email`、`/api/user/account`

`JwtTokenAdminInterceptor` 当前会检查 `/api/admin/**` 管理端接口，并排除 `/api/admin/login`。

这说明：

- 用户端和管理端已经通过不同 JWT 密钥和不同拦截器拆分
- 普通 user token 不能访问 `/api/admin/**`
- admin token 仅由 `/api/admin/login` 签发

## 当前角色模型

项目不变约束仍然是：

- `0 = student`
- `1 = admin`

## 当前缺口

虽然登录基础设施已经存在，但仍缺少：

- 学生侧评论删除和评论资源归属校验的完整业务实现
- 后台登录页、后台路由空间和前端管理员路由守卫已完成 `Story 5.1` 集中验收；`Story 5.2` 后台统计接口与仪表盘、`Story 5.3` 管理员删除笔记、`Story 5.4` 管理员删除评论、`Story 6.1` AI 对话、`Story 6.2` 学习总结、`Story 6.3` 思维导图、`Story 7.2` 后台图表增强与 `Story 7.3` 全局异常处理优化均已按代码事实落地并关闭为完成状态
- Google 第三方登录接入

## 目标注册与第三方登录方案

当前本地登录 / 注册闭环已落地；后续认证演进重点转为登录态前端守卫、第三方登录接入和资源归属校验。

### 技术选择

- 不采用 Better Auth。
- Better Auth 是 TypeScript 认证框架；若用于当前项目，需要新增 Node / TypeScript auth sidecar，再与 Java 后端账号和 JWT 打通，复杂度不符合当前最小可运行课程项目目标。
- 第三方登录统一采用 JustAuth 组件。
- JustAuth 负责第三方授权地址生成、回调结果解析和标准化用户信息读取。
- 不把现有 JWT、`JwtTokenUserInterceptor`、`JwtTokenAdminInterceptor` 和极简 RBAC 体系整体迁移成完整 Spring Security 授权体系。

### 本地注册

- `POST /api/user/register` 已作为本地注册接口落地。
- 请求体包含 `username`、`email`、`password`、`verificationCode`。
- 注册前需先向填写邮箱发送注册验证码，校验通过后才允许创建账号。
- 后端必须用 BCrypt 保存密码哈希。
- 新注册用户默认 `role = 0`。
- 注册成功后直接返回 `LoginResponse` 并签发 JWT。
- 注册阶段不接收头像字段，后端写入默认头像，用户后续在个人中心修改。

### JustAuth 第三方登录

- 第三方登录采用策略模式（`OAuthLoginStrategy` 接口、`OAuthLoginStrategyRegistry` 注册表与平台隔离的 `RedisAuthStateCache`），首版已完整落地 GitHub 策略并保留扩展性；新平台（如 Google）待具备真实配置凭证后接入。
- 第三方登录成功后仍签发项目自己的 JWT。
- JWT 继续至少携带 `userId` 与 `role`。
- 当前 Flyway 已新增 `V3__add_user_oauth_account_table.sql` 与 `V4__simplify_user_oauth_account_table.sql` 维护 OAuth 绑定表；多平台 OAuth 登录控制流、实体与 Mapper 已实现。
- `GithubLoginStrategy` 授权入口携带 `prompt=select_account`，避免用户退出本站后再次点击 GitHub 登录时被 GitHub 浏览器会话静默跳过账号选择。
- 第三方登录创建或同步本地用户由公共服务 `OAuthLoginService.login(provider, identity)` 统一处理；`user.username` 优先使用第三方登录名，冲突时追加短哈希后缀（`provider + ":" + providerUserId` 哈希），兜底使用 `<provider>_<hash>`。
- 首次第三方登录时，如果没有绑定记录，后端自动创建 `role = 0` 的本地用户并创建 OAuth 账号绑定。
- 再次第三方登录时，通过 `provider + provider_user_id` 查找绑定记录并复用同一个本地用户。
- 第三方登录创建的普通用户访问 `/api/admin/**` 仍必须按 `role = 0` 返回 `403`。

### 前端登录态

- 前端已新增 `/login`、`/register` 和 `/oauth/callback`；第三方登录成功后重定向到 `/oauth/callback?ticket=...`，前端调用 `POST /api/oauth/exchange` 完成 ticket 交换并保存登录态。
- 前端已新增 `/admin/login` 和 `/admin` 路由空间；后台路由使用 `meta.requireAuth` + `meta.requireAdmin`，后台登录页使用 `meta.adminPublicOnly`。
- `isAdmin()` 当前基于本地 `loginUser.role === 1` 判断，仅用于前端体验；真正管理员权限仍以后端 `/api/admin/**` 拦截为准。
- 登录页提供账号密码登录、注册入口和第三方登录入口；当前展示已启用的 `GitHub`。
- 第三方登录接入时，登录页应在账号密码输入区底部新增一排第三方平台登录按钮，视觉上与账号密码表单分区，交互形态可参考独立图标按钮行。
- 第三方登录按钮区只展示当前后端已启用的 provider；未配置的平台不应提前展示为可点击入口。
- JustAuth 登录成功后由后端统一跳转到 `/oauth/callback`，前端落地 `loginUser`，后续继续由请求拦截器写入 `Authorization: Bearer <token>`。

## 目标授权规则

- 匿名用户可浏览公开内容
- 登录学生可发布笔记和评论
- 学生只能编辑 / 删除自己的资源
- 管理员可访问 `/api/admin/**`
- 管理员可删除任意笔记与评论
- 前端守卫只改善体验，不替代后端安全边界

## 建议演进方向

1. 保持现有登录接口与 JWT 基础设施
2. 稳定前端登录态存储、请求头注入和路由体验
3. 基于策略模式接入 JustAuth 第三方登录（GitHub 已就绪，Google 待具备真实配置后接入）
4. 用 OAuth 账号绑定表把第三方账号映射到本地 `user`
5. 在 Service 层继续补齐学生侧评论删除与评论相关资源归属校验
6. `/api/user/note/{id}/ai/sessions/**` 与 `/api/user/note/{id}/ai/mindmap` 已纳入普通用户 JWT 保护；学习总结当前复用会话接口完成，思维导图通过独立同步接口生成

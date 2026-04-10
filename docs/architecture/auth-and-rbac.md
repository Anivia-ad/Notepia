# 认证与 RBAC

## 目的

定义项目当前认证实现现实、已有授权基础设施以及目标 RBAC 边界。

## 何时阅读

在实现登录、JWT、路由守卫、拦截器、后端权限校验或资源归属校验前阅读。

## 事实来源

基于当前后端登录控制器、拦截器、JWT 工具、密码配置和权限相关文档整理。

## 最后更新

已根据当前代码实现进度更新到 2026-04-10。

## 当前现实

当前仓库已经不再是“完全没有认证能力”的状态，已具备以下基础：

- 已实现 `POST /api/user/login`
- 已存在 `LoginInterceptor`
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

## 当前登录拦截范围

`LoginInterceptor` 当前会检查写操作：

- `POST /api/note**`
- `PUT /api/note**`
- `DELETE /api/note**`
- `POST /api/comment**`
- `PUT /api/comment**`
- `DELETE /api/comment**`

这说明：

- 系统已经开始对“写接口”实施登录保护
- 但目前更像基础登录校验阶段
- 还没有形成完整的管理员专属权限体系

## 当前角色模型

项目不变约束仍然是：

- `0 = student`
- `1 = admin`

## 当前缺口

虽然登录基础设施已经存在，但仍缺少：

- `/api/admin/**` 的专门管理员拦截 / 守卫
- 笔记、评论资源归属校验的完整业务实现
- 前端正式登录页与登录态联动
- 管理后台入口与角色化前端体验

## 目标授权规则

- 匿名用户可浏览公开内容
- 登录学生可发布笔记和评论
- 学生只能编辑 / 删除自己的资源
- 管理员可访问 `/api/admin/**`
- 管理员可删除任意笔记与评论
- 前端守卫只改善体验，不替代后端安全边界

## 建议演进方向

1. 保持现有登录接口与 JWT 基础设施
2. 增加管理员专属鉴权机制
3. 在 Service 层补齐资源归属校验
4. 前端接入登录页、登录态存储和后台入口控制
5. 最终让 `/api/admin/**` 与普通用户写接口形成清晰分层

# 权限矩阵

## 目的

快速查询“谁可以做什么”，并明确该权限当前是否已在代码中落地，以及最终应由哪一层强制生效。

## 何时阅读

在实现修改类操作、审核操作、路由守卫或后台 UI 可见性之前阅读。

## 事实来源

基于项目约束、当前后端登录拦截器实现、登录接口实现以及目标权限设计整理。

## 最后更新

已于 2026-10-26 修正 Story 9.3-B 共享笔记 AI 权限：笔记按阅读权限访问，会话按当前用户与笔记隔离。

## 角色模型

- 匿名访客
- 学生：`role = 0`
- 管理员：`role = 1`

## 权限矩阵

| 能力 | 匿名 | 学生 | 管理员 | 当前代码状态 | 最终强制层 |
| --- | --- | --- | --- | --- | --- |
| 浏览课程列表 | yes | yes | yes | 已落地 | 后端 API |
| 浏览笔记列表 | yes | yes | yes | 已落地，`GET /api/note` 公开可访问 | 后端 API |
| 浏览笔记详情 | yes | yes | yes | 已落地，`GET /api/note/{id}` 公开可访问 | 后端 API |
| 在可阅读笔记上使用 AI、读取自己的会话 | no | yes | yes | C 端 AI 接口要求登录；笔记作者可以是其他用户，会话必须属于当前用户和当前笔记，管理员仅使用相同 C 端入口 | 后端登录校验 + Service 会话归属校验 |
| 查看评论 | yes | yes | yes | 已落地，`GET /api/note/{noteId}/comments` 公开可访问 | 后端 API |
| 登录 | yes | no | no | 已落地 | 后端 API |
| 第三方 OAuth 登录（如 GitHub） | yes | no | no | 已落地，基于策略模式；`GET /api/oauth/authorize/{provider}` 会跳转第三方授权页（GitHub 策略携带 `prompt=select_account`）；前端通过 `POST /api/oauth/exchange` 换取登录态 | 后端 OAuth 入口 |
| 注册 | yes | no | no | 已落地，`POST /api/user/register` 创建学生账号并返回登录结果 | 后端 API |
| 发布笔记 | no | yes | yes | 业务接口已实现并通过前后端联调验收，`POST /api/user/note` 由 `JwtTokenUserInterceptor` 保护并复用当前用户上下文；前端 `/note/publish` 已通过登录守卫保护 | 后端登录校验 + Service |
| 编辑自己的笔记 | no | yes | yes | 已落地，`GET /api/user/note/{id}/edit` 和 `PUT /api/user/note/{id}` 均会校验登录态和作者归属；前端 `/notes/:id/edit` 已通过联调 | 后端登录校验 + Service 归属校验 |
| 删除自己的笔记 | no | yes | yes | 已落地，`DELETE /api/user/note/{id}` 会校验登录态和作者归属；个人中心“我的笔记”列表已接入删除确认、真实删除和成功反馈 | 后端登录校验 + Service 归属校验 |
| 发表评论 | no | yes | yes | 已落地，`POST /api/user/comments` 由 `JwtTokenUserInterceptor` 保护并在 Service 层校验目标笔记存在 | 后端登录校验 + Service |
| 删除自己的评论 | no | yes | yes | 未落地 | Service 归属校验 |
| 进入后台 UI | no | no | yes | 已落地，`/admin/login`、`/admin` 路由空间、后台布局和前端管理员守卫已完成集中验收 | 前端守卫 + 后端 API |
| 访问 `/api/admin/**` | no | no | yes | 已落地，已通过 `/api/admin/test` 验收 | 后端 `JwtTokenAdminInterceptor` |
| 删除任意笔记 | no | no | yes | 已落地，`DELETE /api/admin/note/{id}` 已实现，后台笔记管理页已接入删除确认和真实删除 | 后端 `/api/admin/**` + Service |
| 查看后台评论治理列表 | no | no | yes | 已落地，`GET /api/admin/comment` 支持分页和按笔记标题筛选，`GET /api/admin/comment/note-titles` 提供筛选下拉选项 | 后端 `/api/admin/**` |
| 删除任意评论 | no | no | yes | 已落地，`DELETE /api/admin/comment/{id}` 已实现，后台评论管理页已接入删除确认和真实删除 | 后端 `/api/admin/**` |
| 查看后台统计 | no | no | yes | 已落地，`GET /api/admin/stats` 与后台仪表盘统计卡片 / 图表已接通 | 后端 `/api/admin/**` |
| 重载内容合规配置 | no | no | yes | 已落地，`POST /api/admin/content-compliance/reload` 仅提供运行期重载命令，不提供词库管理页面 | 后端 `/api/admin/**` + Service |
| 在后台管理课程 | no | no | yes | 未落地 | 后端 `/api/admin/**` |
| 浏览器直接调用 Agent 工具 callback | no | no | no | 已落地，用户 JWT 不授权内部 callback | 独立服务令牌拦截器 + capability |

## 内部 Agent callback 权限

`POST /internal/v1/agent/tools/execute` 只接受 Agent 服务的独立 Bearer token；服务身份不替代用户授权。匿名请求、学生或管理员的用户 JWT 均无法直接访问此接口。缺少服务令牌、令牌错误或 Java capability secret 为空时，在解析请求体前返回固定 401。

`read_session_context` 还必须提供本次 Java 请求签发的 capability。Java 在任何业务 Mapper 查询前验证 HMAC 签名、60 秒 TTL、一次性 nonce，以及 requestId、用户/角色、笔记、会话和工具名绑定。随后依次确认用户存在且数据库角色匹配、笔记存在且可阅读、会话属于该用户和笔记，才读取最多 10 条成功消息；任何资源不存在或会话归属不符统一返回 403。当前所有存在的笔记均公开可读，没有私有或可见性字段；不要求当前用户是作者。

该工具只服务现有 C 端 AI 会话。boku 可在 ami 的公开笔记上读取 boku 自己的会话，但不能读取 ami 或其他用户的会话；笔记作者也没有读取其他读者会话的权限。普通用户的 `/api/user/note/**` 编辑与删除操作仍要求作者归属，管理员通过 `/api/admin/note/{id}` 删除任意笔记的既有权限保持不变。管理员后台没有新增 AI 入口，后台角色也不获得绕过 callback 会话归属的权限。

## 当前已落地的权限事实

- `POST /api/user/login` 已实现。
- `POST /api/user/register` 已实现，新用户默认 `role = 0`。
- 基于策略模式的多平台第三方登录体系已落地（当前已启用 GitHub 策略）：`GET /api/oauth/authorize/{provider}`、`GET /api/oauth/callback/{provider}` 与 `POST /api/oauth/exchange`；GitHub 授权入口携带 `prompt=select_account`，退出本站登录后再次点击 GitHub 登录会进入 GitHub 账号选择 / 授权页面。
- `JwtTokenUserInterceptor` 已对 `/api/user/**` 建立普通用户登录拦截基础，并排除 `/api/user/login`、`/api/user/register`、`/api/user/reset-password`。
- 当前学生侧写接口已收敛到 `/api/user/note/**` 与 `/api/user/comments`，由同一条用户端 JWT 链路保护。
- `GET /api/note` 笔记列表查询已落地，匿名、学生和管理员均可访问。
- `GET /api/note/{id}` 笔记详情查询已落地，匿名、学生和管理员均可访问；详情访问会递增 `note.view_count` 并返回最新 `viewCount`。
- `GET /api/note/{noteId}/comments` 评论列表查询已落地，匿名、学生和管理员均可访问，不会触发笔记浏览量递增；前端详情页已接入评论区、加载态、空态和失败态。
- `POST /api/user/note` 发布笔记接口已实现并通过前后端联调验收，匿名请求应由 `JwtTokenUserInterceptor` 返回 `401`，有效登录用户由后端当前用户上下文确定作者。
- `POST /api/user/comments` 评论发布接口已落地，匿名请求应由 `JwtTokenUserInterceptor` 返回 `401`，有效登录用户由后端当前用户上下文确定评论作者；前端详情页已提供评论输入、提交和成功后刷新流程。
- `GET /api/user/note/{id}/edit` 编辑回显接口已实现并通过前后端联调验收，匿名请求应返回 `401`，非作者请求返回无权限业务失败。
- `PUT /api/user/note/{id}` 编辑保存接口已实现并通过前后端联调验收，Service 层校验当前用户是否为笔记作者。
- `DELETE /api/user/note/{id}` 删除自己的笔记接口已落地，匿名请求应返回 `401`，非作者请求返回无权限业务失败，作者删除成功后返回 `Result.success()`。
- 个人中心“我的笔记”列表已接入删除确认弹窗、真实删除请求、成功提示和列表刷新；由于列表只展示当前用户自己的笔记，删除入口默认仅对作者可见。
- 前端 `/note/publish` 发布页已注册 `meta.requireAuth`；该守卫只作为体验保护，后端登录校验仍是强制边界。
- 前端 `/notes/:id/edit` 编辑页和 `/user/personal-center` 个人中心已注册 `meta.requireAuth`。
- 前端 `/admin/login` 和 `/admin` 路由空间已落地；后台路由使用 `meta.requireAdmin` 做体验级拦截，学生登录态访问后台会回到前台，未登录访问后台会跳转后台登录页。
- `GET /api/admin/stats` 已落地，后台仪表盘当前可展示用户数、笔记数、评论数、总浏览量和课程笔记分布图。
- `DELETE /api/admin/note/{id}` 已落地，后台笔记管理页已接入课程筛选、作者筛选、分页和管理员删除操作。
- `GET /api/admin/comment` 与 `GET /api/admin/comment/note-titles` 已落地，后台评论管理页已接入按笔记标题输入或下拉选择筛选、分页和真实评论列表。
- `DELETE /api/admin/comment/{id}` 已落地，后台评论管理页已接入删除确认、真实删除请求、成功提示和列表刷新。
- `POST /api/comment/test` 已用于验收写操作登录校验链路，验收结果为匿名请求 `401`、有效 Token 请求可通过并返回当前用户 ID；正式评论发布接口已在同一鉴权边界下落地。
- `JwtTokenAdminInterceptor` 已将 `/api/admin/**` 纳入管理员登录态解析范围。
- `JwtTokenAdminInterceptor` 已实现 `/api/admin/**` 管理员权限保护。
- `GET /api/admin/test` 已用于验收管理员保护链路，验收结果为：未登录 `401`、学生 `403`、管理员 `200`。
- 当前笔记编辑 / 删除归属校验和管理员评论治理已落地；学生侧评论删除仍待后续评论治理 Story 补齐。

## 重要说明

- 前端路由守卫只能改善体验，不能代替后端安全边界。
- 真正的权限控制必须在后端执行。
- 资源归属校验应放在 Service 层，不应只靠前端隐藏按钮。
- 当前文档中“已具备登录基础设施”和“完整 RBAC 已落地”是两件不同的事情，不能混为一谈。

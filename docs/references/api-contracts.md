# 接口契约

## 目的

以便于查询的方式展示当前后端已实现接口与目标 MVP / P1 接口，明确“当前事实”和“目标规划”的区别。

## 何时阅读

在接入前端请求、实现新控制器或核对某个接口是否已经存在时阅读。

## 事实来源

当前 `backend/src/main/java` 与 `backend/src/main/resources` 中的控制器、拦截器、服务和 Mapper 实现。

## 最后更新

已根据 Story 9.3-B 更新：补充 Java 内部业务工具 callback、capability 与错误分类；前端 AI 契约不变。

## 响应包裹结构

当前后端统一使用 `Result` 作为响应包装：

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `code` | number | `1` 表示成功，`0` 表示失败 |
| `errorCode` | string | 细分错误码；内容合规拒绝当前使用 `BUSINESS_ERROR` |
| `message` | string | 响应消息 |
| `data` | any | 业务载荷 |

5xx 兜底响应仍走 `Result` 结构（`code = 0`），消息会在结尾追加 `（错误编号：xxx）`，其中 `xxx` 为 8 位短 traceId，可在后端日志中按 `traceId=xxx` grep 到完整堆栈，便于截图回报排障。

## 当前已实现接口

### 认证

| 方法 | 路径 | 状态 | 说明 |
| --- | --- | --- | --- |
| `POST` | `/api/user/login` | 已实现 | 通过 `LoginController.login()` 接收用户名密码并返回登录结果 |
| `POST` | `/api/user/register` | 已实现 | 通过 `UserController.register()` 创建本地学生账号并返回登录结果 |
| `GET` | `/api/user/profile` | 已实现 | 返回当前登录用户基础资料 |
| `PUT` | `/api/user/profile` | 已实现 | 更新当前登录用户资料；修改密码时请求体提交 `oldPassword`、`newPassword` 与 `verificationCode` |
| `PUT` | `/api/user/email` | 已实现 | 修改当前登录用户绑定邮箱，请求体提交 `newEmail` 与 `verificationCode` |
| `GET` | `/api/user/stats` | 已实现 | 返回当前登录用户笔记统计 |
| `GET` | `/api/user/notes` | 已实现 | 返回当前登录用户发布的笔记列表 |
| `PUT` | `/api/user/reset-password` | 已实现 | 通过邮箱验证码重置密码，无需登录 |
| `DELETE` | `/api/user/account` | 已实现 | 注销当前登录账号，请求体提交密码，不再通过查询参数传递敏感信息 |
| `POST` | `/api/verification/send-code` | 已实现 | 按业务用途发送邮箱验证码，依赖 Redis 保存验证码与发送频率限制 |
| `GET` | `/api/oauth/authorize/github` | 已实现 | 基于 JustAuth 生成 GitHub 授权地址并重定向，授权请求携带 `prompt=select_account`，避免退出本站后再次点击 GitHub 登录时被 GitHub 会话静默跳回 |
| `GET` | `/api/oauth/callback/github` | 已实现 | GitHub OAuth 回调入口，由 JustAuth 解析授权结果并完成本地登录，随后跳转前端 `/oauth/callback` |
| `POST` | `/api/oauth/exchange/github` | 已实现 | 前端携带后端回调签发的一次性 `ticket` 换取本项目 `LoginResponse` |

认证补充说明：
- 登录请求使用 `LoginRequest` DTO。
- 登录逻辑由 `UserService.login()` / `UserServiceImpl.login()` 执行。
- 注册请求使用 `RegisterRequest` DTO，包含 `username`、`email`、`password`、`verificationCode`。
- 登录 / 注册成功返回 `LoginResponse`，用于承载登录结果，包含 `token`、`userId`、`username`、`email`、`role`、`avatar`。
- 注册新用户默认 `role = 0`，头像由后端写入默认头像。
- 注册时用户名或邮箱重复返回业务失败。
- 密码校验使用 BCrypt。
- JWT 工具类 `JwtUtils` 已存在，认证基础设施已开始落地。
- Better Auth 不作为当前项目认证方案；第三方登录目标方案为 JustAuth + 项目自签 JWT。
- 基于 JustAuth 的 GitHub 第三方登录已实现；当前 GitHub 授权入口会追加 `prompt=select_account`，强制进入 GitHub 账号选择 / 授权页面。
- GitHub 第三方登录创建或同步本地用户时，`username` 优先使用 GitHub 返回的登录名；若该用户名已被其他本地用户占用，则追加短哈希后缀兜底。
- GitHub 回调不直接把 JWT 暴露在重定向 URL 中；后端先生成一次性登录 `ticket`，前端 `/oauth/callback` 再调用 `/api/oauth/exchange/github` 换取 `LoginResponse`。

个人中心接口补充说明：
- `/api/user/profile` 必须登录访问，返回 `UserProfileVO`，字段包含 `userId`、`username`、`email`、`avatar`、`role`。
- `/api/user/profile` 当前返回 `userId`、`username`、`email`、`avatar`、`nickname`、`bio`、`role`。
- `PUT /api/user/profile` 必须登录访问，请求体使用 `UpdateUserRequest`；当前用于更新 `nickname`、`bio`，也可通过 `oldPassword` + `newPassword` + `verificationCode` 修改密码，验证码在密码更新成功后才消费。
- `PUT /api/user/profile` 不支持在同一个请求里同时改邮箱和密码；邮箱修改需走独立接口。
- `PUT /api/user/email` 必须登录访问，请求体使用 `ChangeEmailRequest`，字段为 `newEmail`、`verificationCode`。
- `/api/user/stats` 必须登录访问，返回 `UserStatsVO`，字段包含 `totalNotes`、`totalViews`、`totalCollections`。
- `/api/user/stats` 当前基于 `note` 表聚合当前用户的笔记数量和浏览量；收藏量在收藏能力落地前返回 `0`。
- `/api/user/notes` 必须登录访问，返回 `List<NoteListItemVO>`，用于个人中心展示当前用户发布的笔记。
- `PUT /api/user/reset-password` 请求体使用 `ResetPasswordRequest`，字段为 `email`、`verificationCode`、`newPassword`。
- `DELETE /api/user/account` 必须登录访问，请求体使用 `DeleteAccountRequest`，字段为 `password`。
- `POST /api/verification/send-code` 请求体使用 `SendVerificationCodeRequest`，字段为 `purpose`、`email`；其中 `purpose=REGISTER` 时要求邮箱未注册；`purpose=PASSWORD_CHANGE` 时忽略前端传入邮箱，强制发往当前绑定邮箱；`purpose=PASSWORD_RESET` 时要求邮箱已注册；`purpose=EMAIL_CHANGE` 时要求新邮箱未被占用。
- 邮箱验证码当前只保留 `send-code` 对外接口；验证码校验与消费统一在用户业务接口内部完成，不再额外暴露独立校验接口。
- 验证码接口当前依赖 Redis；本地开发通过 `application-dev.yml` 中的 `spring.data.redis.*` 配置 Redis 连接信息。
- 邮件发送配置当前通过 `application-dev.yml` 中的 `spring.mail.*` 和 `app.mail.from` 覆盖；`app.mail.from` 默认可回退到 `spring.mail.username`。

### 课程

| 方法 | 路径 | 状态 | 说明 |
| --- | --- | --- | --- |
| `GET` | `/api/course` | 已实现 | 通过 `CourseController.list()` 返回课程列表 |

前端接入说明：
- `frontend/src/api/course.ts` 已通过 `listCourse()` 调用该接口。
- `frontend/src/views/courses/CourseListView.vue` 已在 `/courses` 页面展示课程名称与院系。
- Vite 代理保留 `/api` 前缀并转发到后端 `http://localhost:8080`。

### 笔记

| 方法 | 路径 | 状态 | 说明 |
| --- | --- | --- | --- |
| `GET` | `/api/note` | 已实现 | 通过 `NoteController.list()` 返回分页笔记列表，支持 `page`、`pageSize`、`courseId` 查询参数 |
| `GET` | `/api/note/search` | 已实现 | 通过 `NoteController.search()` 返回顶部栏后端分页搜索结果，支持 `keyword`、`page`、`pageSize` 查询参数，不递增浏览量 |
| `GET` | `/api/note/{id}` | 已实现 | 通过 `NoteController.detail()` 返回单篇笔记详情，公开可访问，不要求登录 |
| `POST` | `/api/user/note` | 已实现并通过联调验收 | 通过 `UserNoteController.create()` 发布笔记，仅登录用户可访问；正文写入前执行内容合规检测 |
| `GET` | `/api/user/note/{id}/edit` | 已实现并通过联调验收 | 通过 `UserNoteController.editDetail()` 返回编辑页回显数据，仅登录作者可访问，不递增浏览量 |
| `PUT` | `/api/user/note/{id}` | 已实现并通过联调验收 | 通过 `UserNoteController.update()` 更新当前用户自己的笔记，Service 层校验作者归属并在更新前检测正文合规性 |
| `DELETE` | `/api/user/note/{id}` | 已实现 | 通过 `UserNoteController.delete()` 删除当前用户自己的笔记，Service 层校验作者归属 |

响应数据说明：
- 返回 `Result.success(data)` 包装。
- `data.total` 表示匹配笔记总数。
- `data.rows` 表示当前页笔记列表。
- 列表项包含 `id`、`title`、`courseId`、`courseName`、`userId`、`username`、`viewCount`、`createTime`。
- 列表项不返回 `content` Markdown 正文。
- 顶部栏搜索接口返回 `PageResult<NoteSearchItemVO>`，`data.total` 表示匹配总数，`data.rows` 表示当前页搜索结果。
- 顶部栏搜索结果项包含 `id`、`title`、`content`、`courseId`、`courseName`、`userId`、`username`、`viewCount`、`createTime`；`content` 仅用于前端生成搜索摘要。
- 顶部栏搜索接口按 `keyword` 匹配 `note.title`、`note.content` 和 `user.username`，排序为 `createTime desc, id desc`。
- 顶部栏搜索接口空关键词返回 `total = 0`、`rows = []`，不会调用详情逻辑，也不会递增 `note.view_count`。
- 详情接口返回 `Result.success(data)` 包装。
- 详情 `data` 包含 `id`、`title`、`content`、`courseId`、`courseName`、`userId`、`username`、`viewCount`、`createTime`、`updateTime`。
- 详情查询使用 `note` 关联 `course`、`user`，按主键读取单篇笔记。
- 找不到笔记或路径 id 非法时返回 `Result.error("笔记不存在")`，不返回空成功详情。
- 详情访问会先递增 `note.view_count`，再返回包含最新 `viewCount` 的详情数据。
- 前端详情页当前继续使用 `md-editor-v3` `MdPreview` 渲染正文，并已放开 Mermaid 代码块渲染；`frontend/src/main.ts` 统一配置 Mermaid `securityLevel = strict`、`startOnLoad = false`。
- 发布笔记请求体使用 `NoteCreateRequest`，字段为 `title`、`content`、`courseId`。
- `title`、`content` 不能为空，`title` 最长 200 字符，`courseId` 必须为正数。
- 发布笔记不接收前端传入的作者 ID；后端从 `UserContextHolder` 读取当前登录用户 ID。
- 发布前通过 `CourseMapper.countById()` 校验课程存在，课程不存在时返回 `Result.error("课程不存在")`。
- 发布笔记在课程存在性校验通过后、调用 `NoteMapper.insert()` 前，通过内容合规服务检测标题和 Markdown 正文。
- 发布成功写入 `note.title`、`note.content`、`note.user_id`、`note.course_id`、`view_count = 0`、`create_time`、`update_time`。
- 发布成功响应为 `Result.success(data)`，`data` 使用 `NoteCreateResponse`，当前包含新建笔记 `id`。
- 前端 `/note/publish` 页面已通过 `createNote()` 接入 `POST /api/user/note`，发布成功后跳转到 `/notes/{id}`。
- 编辑回显接口返回 `NoteDetailVO`，字段与详情接口一致，但必须登录且仅作者可访问，不调用 `incrementViewCount(id)`。
- 编辑笔记请求体使用 `NoteUpdateRequest`，字段为 `title`、`content`、`courseId`。
- 编辑保存仅更新 `note.title`、`note.content`、`note.course_id`、`note.update_time`，不修改 `note.user_id`、`note.view_count` 或 `note.create_time`。
- 编辑保存前通过 `selectUserIdById(id)` 校验笔记存在和当前用户作者归属，并通过 `CourseMapper.countById()` 校验课程存在。
- 编辑保存会在作者归属与课程存在性校验通过后、调用 `NoteMapper.update()` 前检测新的标题和 Markdown 正文；命中时原笔记保持不变。
- 前端 `/notes/:id/edit` 页面已通过 `getNoteEditDetail()` 接入 `GET /api/user/note/{id}/edit` 编辑回显，通过 `updateNote()` 接入 `PUT /api/user/note/{id}`，保存成功后跳转回 `/notes/{id}`。
- 删除笔记成功返回 `Result.success()`，当前不返回额外 `data`。
- 删除笔记前通过 `selectUserIdById(id)` 校验笔记存在和当前用户作者归属；匿名请求由 `JwtTokenUserInterceptor` 返回 `401`，非作者请求由 Service 层返回无权限业务失败。
- 前端个人中心已通过 `deleteNote()` 接入 `DELETE /api/user/note/{id}`，删除前弹出确认框，成功后提示并刷新“我的笔记”列表。

### 评论

| 方法 | 路径 | 状态 | 说明 |
| --- | --- | --- | --- |
| `GET` | `/api/note/{noteId}/comments` | 已实现 | 通过 `CommentController.listByNoteId()` 返回指定笔记的评论列表，公开可访问 |
| `POST` | `/api/user/comments` | 已实现 | 通过 `UserCommentController.create()` 发布评论，仅登录用户可访问；评论写入前执行内容合规检测 |

响应数据说明：
- 评论列表接口返回 `Result.success(data)` 包装，`data` 为 `List<CommentItemVO>`。
- 评论列表与评论发布响应中的评论项当前包含 `id`、`noteId`、`userId`、`username`、`content`、`createTime`。
- 评论列表按 `createTime asc, id asc` 稳定返回，便于详情页按讨论顺序渲染。
- 评论列表查询不会递增 `note.view_count`，也不会复用笔记详情查询逻辑。
- `frontend/src/views/notes/NoteDetailView.vue` 当前已挂载 `NoteCommentsSection`，详情页可展示评论列表、加载态、空态和失败态；登录用户可直接提交评论并在成功后刷新列表。
- 评论发布请求体使用 `CommentCreateRequest`，字段为 `noteId`、`content`。
- `noteId` 必须为正数，`content` 不能为空且长度不能超过 500 字符。
- 评论发布不接收前端传入的评论作者 ID；后端从 `UserContextHolder` 读取当前登录用户 ID。
- 发布前通过 `NoteMapper.selectUserIdById(noteId)` 校验笔记存在；目标笔记不存在时返回 `Result.error("笔记不存在")`。
- 评论内容先执行首尾空白清理和非空校验，再在 `CommentMapper.insert()` 前执行内容合规检测。
- 评论发布成功返回 `Result.success(data)`，`data` 为新建评论对应的 `CommentItemVO`，便于前端直接追加或刷新列表。

### 内容合规失败契约

以下写接口当前共享同一套后端内容合规规则：

- `POST /api/user/note`
- `PUT /api/user/note/{id}`
- `POST /api/user/comments`

检测发生在 Service 层数据库写入之前，前端校验不能替代该边界。当前检测范围为笔记标题、Markdown 正文和评论内容。

当前文本会生成两个匹配通道：

- `CANONICAL`：先解码 HTML 字符实体，再执行 Unicode NFKC、繁体转简体、英文小写化、配置型拆字/形近字替换；软噪声会被移除，换行、Tab、句号、问号和分号等保留为强边界，最后通过 AC 自动机匹配。
- `PINYIN`：将规范化文本转换为无声调、无分隔符拼音后，通过独立的 AC 自动机匹配，用于覆盖同音或混合拼音变体。

当前策略中，仅 `CANONICAL/HIGH` 命中会拒绝写入；`PINYIN/MEDIUM` 只记录内部候选，不直接阻断提交。失败统一返回业务错误，不暴露具体命中词、词表内容或用户完整正文：

```json
{
  "code": 0,
  "errorCode": "BUSINESS_ERROR",
  "message": "内容包含敏感词，请修改后再提交",
  "data": null
}
```

内容合规拒绝发生在 Mapper 写入前，因此不会创建或更新笔记/评论；Spring Cache 的写操作失效注解仍保持成功返回后执行。专项 matcher、Markdown 可见文本归一化、严格 UTF-8、Service 拒绝路径、运行期重载和管理员保护测试均已落地。

### 认证测试 / 登录态验证

| 方法 | 路径 | 状态 | 说明 |
| --- | --- | --- | --- |
| `POST` | `/api/comment/test` | 已实现（测试用途，已验收） | 通过 `AuthTestController.test()` 返回当前登录用户 ID，用于验证写操作登录拦截与上下文解析 |

### 管理员权限测试

| 方法 | 路径 | 状态 | 说明 |
| --- | --- | --- | --- |
| `GET` | `/api/admin/test` | 已实现（测试用途） | 通过 `AdminTestController.test()` 验证 `/api/admin/**` 管理员保护链路 |

### 后台治理与统计

| 方法 | 路径 | 状态 | 说明 |
| --- | --- | --- | --- |
| `GET` | `/api/admin/stats` | 已实现 | 通过 `AdminStatsController.overview()` 返回后台统计概览，包含用户数、笔记数、评论数、总浏览量和课程维度分布 |
| `GET` | `/api/admin/stats/timeline` | 已实现 | 通过 `AdminStatsController.timeline(range)` 返回最近 N 天每日新增用户/笔记/评论时间序列；`range` 仅接受 `7`、`14`、`30`，缺省值 `30`，非法值返回业务异常「时间范围不合法」 |
| `GET` | `/api/admin/stats/top-users` | 已实现 | 通过 `AdminStatsController.topUsers(limit)` 返回按 `score = noteCount * 3 + commentCount` 排序的 Top 活跃用户；`limit` 缺省 `5`，上限 `20`，越界自动截断 |
| `GET` | `/api/admin/stats/content-health` | 已实现 | 通过 `AdminStatsController.contentHealth()` 返回平台级 `commentsPerNote / avgViewsPerNote / activeUserRatio`（保留 2 位小数，缺数据回退 0） |
| `DELETE` | `/api/admin/note/{id}` | 已实现 | 通过 `AdminNoteController.delete()` 删除任意笔记，复用 `/api/admin/**` 管理员保护 |
| `GET` | `/api/admin/course` | 已实现 | 通过 `AdminCourseController.list()` 返回后台课程分页列表，支持按课程名称筛选 |
| `GET` | `/api/admin/course/departments` | 已实现 | 通过 `AdminCourseController.departments()` 返回数据库中已有课程院系列表，用于新增/编辑课程院系下拉框 |
| `POST` | `/api/admin/course/add` | 已实现 | 通过 `AdminCourseController.add()` 新增课程，服务端校验 `name`、`department` 非空且长度不超过 100，院系值来自已有院系列表 |
| `PUT` | `/api/admin/course/{id}` | 已实现 | 通过 `AdminCourseController.update()` 修改课程，若 `(name, department)` 与其他课程重复则返回业务提示 |
| `DELETE` | `/api/admin/course/{id}` | 已实现 | 通过 `AdminCourseController.delete()` 删除课程；若课程下仍有关联笔记则返回业务提示 |
| `GET` | `/api/admin/comment` | 已实现 | 通过 `AdminCommentController.list()` 返回后台评论治理列表，支持 `page`、`pageSize`、`noteTitle` 查询参数 |
| `GET` | `/api/admin/comment/note-titles` | 已实现 | 通过 `AdminCommentController.listNoteTitles()` 返回有评论的笔记标题选项，供后台评论筛选下拉框使用 |
| `DELETE` | `/api/admin/comment/{id}` | 已实现 | 通过 `AdminCommentController.delete()` 删除任意评论，复用 `/api/admin/**` 管理员保护 |
| `GET` | `/api/admin/content-compliance/status` | 已实现 | 返回当前内容合规 runtime 的版本、加载时间、原始词条 / canonical / 拼音候选计数，以及重载成功次数、失败次数和最近失败时间；不返回敏感词、字符映射内容或失败配置路径 |
| `POST` | `/api/admin/content-compliance/reload` | 已实现 | 通过 `AdminContentComplianceController.reload()` 重新读取 UTF-8 内容合规配置；新 runtime 完整构建后才替换旧引用，失败返回统一业务提示且保留当前可用 runtime |

## 当前鉴权实现现状

- `JwtTokenUserInterceptor` 已存在，并对 `/api/user/**` 进行普通用户 JWT 校验，排除 `/api/user/login`、`/api/user/register`、`/api/user/reset-password`。
- `JwtTokenAdminInterceptor` 已存在，并对 `/api/admin/**` 进行管理员 JWT 校验，排除 `/api/admin/login`。
- 用户端登录写接口已收敛到 `/api/user/**`，包括 `POST /api/user/note`、`GET /api/user/note/{id}/edit`、`PUT /api/user/note/{id}`、`DELETE /api/user/note/{id}` 和 `POST /api/user/comments`。
- 公开浏览接口继续保留在 `/api/note/**` 和 `/api/course/**`，不要求登录。
- 当前会对 `/api/user/profile`、`/api/user/stats`、`/api/user/notes`、`PUT /api/user/profile`、`PUT /api/user/email` 和 `DELETE /api/user/account` 进行普通用户登录校验。
- 管理员接口使用独立 admin token，不再依赖普通用户 token 进入 `/api/admin/**`。
- Token 通过 `AuthTokenResolver` 解析。
- 当前用户信息通过 `UserContextHolder` 存入上下文。
- 未登录或 Token 无效时返回 `401`，响应内容为 UTF-8 JSON。
- 已登录但非管理员访问 `/api/admin/**` 时返回 `403`，响应内容为 UTF-8 JSON。
- `POST /api/comment/test` 已用于验收写操作登录校验链路，结果为匿名请求 `401`、有效 Token 请求可通过并返回当前用户 ID。

## 当前实现补充说明

- 当前后端不再只是“只有课程接口”，登录接口也已经实现。
- 当前已通过拦截器测试覆盖用户端登录校验基础链路，且 `GET /api/note/{noteId}/comments`、`POST /api/user/comments` 已按正式业务接口落地。
- 当前已具备用户端 / 管理端双 JWT 拦截能力，并已形成 `/api/user/**` 与 `/api/admin/**` 两条独立保护链路。
- 当前除 `/api/admin/test` 外，已进一步落地 `GET /api/admin/stats`、`DELETE /api/admin/note/{id}`、`GET /api/admin/comment` 和 `DELETE /api/admin/comment/{id}` 正式后台业务接口。
- 当前代码中已实现笔记分页列表接口、笔记详情接口、详情访问浏览量递增、发布笔记接口、编辑回显接口、编辑保存接口、删除自己的笔记接口、评论列表接口、评论发布接口、GitHub 第三方登录、后台统计接口、管理员删除笔记接口、后台评论治理接口，以及基于当前笔记的 AI 会话历史和流式问答接口。
- 当前前端已实现 `/note/publish` 发布页、`/notes/:id/edit` 编辑页、`/user/personal-center` 个人中心页面、详情页评论区、`/admin/login` 后台登录页和 `/admin` 后台布局骨架；发布、编辑、删除包含课程选择、Markdown 编辑器、发布提交、编辑回显、编辑保存、删除确认和前端 Markdown 文件导入。
- 当前认证侧还已落地资料更新、密码修改、邮箱修改、邮箱验证码发送、重置密码和账号注销接口；注册 / 密码找回 / 安全设置流程已接入邮箱验证码。
- 当前已存在统一全局异常处理层，业务异常、参数校验异常、数据库唯一约束冲突和兜底异常统一返回 `Result.error(...)`。

## 目标 MVP 接口

### 认证

| 方法 | 路径 | 目标状态 |
| --- | --- | --- |
| `POST` | `/api/user/login` | 已实现，需继续稳定与联调 |
| `POST` | `/api/user/register` | 已实现，创建本地账号并使用 BCrypt 保存密码哈希 |
| `GET` | `/api/oauth/authorize/github` | 已实现，后端基于 JustAuth 发起 GitHub 第三方登录授权 |
| `GET` | `/api/oauth/callback/github` | 已实现，GitHub 第三方登录回调入口，由 JustAuth 解析授权结果并完成本地登录 |
| `POST` | `/api/oauth/exchange/github` | 已实现，前端使用一次性 `ticket` 换取本项目登录结果 |

认证目标补充说明：
- 本地注册请求字段为 `username`、`email`、`password`；新用户默认 `role = 0`，头像由后端写入默认头像。
- 第三方登录成功后不返回 Better Auth 会话；后端签发本项目 JWT，前端通过一次性 `ticket` 交换现有 `LoginResponse` 语义：`token`、`userId`、`username`、`email`、`role`、`avatar`。
- JustAuth 成功处理第三方回调后，目标跳转到前端 `/oauth/callback?ticket=...`，由前端调用 `/api/oauth/exchange/github` 保存 `loginUser`，请求拦截器继续写入 `Authorization: Bearer <token>`。
- 当前已启用 GitHub 第三方登录；授权入口携带 `prompt=select_account`，退出本站后再次点击 GitHub 登录时必须先进入 GitHub 账号选择 / 授权页面。

### 课程

| 方法 | 路径 | 目标状态 |
| --- | --- | --- |
| `GET` | `/api/course` | 已实现并保留 |
| `GET` | `/api/admin/course` | 已实现 |
| `GET` | `/api/admin/course/departments` | 已实现 |
| `POST` | `/api/admin/course/add` | 已实现 |
| `PUT` | `/api/admin/course/{id}` | 已实现 |
| `DELETE` | `/api/admin/course/{id}` | 已实现 |

### 笔记

| 方法 | 路径 | 目标状态 |
| --- | --- | --- |
| `GET` | `/api/note` | 已实现，需继续联调前端列表页 |
| `GET` | `/api/note/{id}` | 已实现并接入前端详情页 |
| `POST` | `/api/user/note` | 已实现并通过联调验收 |
| `GET` | `/api/user/note/{id}/edit` | 已实现并通过联调验收 |
| `PUT` | `/api/user/note/{id}` | 已实现并通过联调验收 |
| `DELETE` | `/api/user/note/{id}` | 已实现 |

### 评论

| 方法 | 路径 | 目标状态 |
| --- | --- | --- |
| `GET` | `/api/note/{noteId}/comments` | 已实现 |
| `POST` | `/api/user/comments` | 已实现 |
| `GET` | `/api/admin/comment` | 已实现 |
| `GET` | `/api/admin/comment/note-titles` | 已实现 |
| `DELETE` | `/api/admin/comment/{id}` | 已实现 |

### 后台治理与统计

| 方法 | 路径 | 目标状态 |
| --- | --- | --- |
| `GET` | `/api/admin/stats` | 已实现 |
| `GET` | `/api/admin/stats/timeline` | 已实现 |
| `GET` | `/api/admin/stats/top-users` | 已实现 |
| `GET` | `/api/admin/stats/content-health` | 已实现 |
| `DELETE` | `/api/admin/note/{id}` | 已实现 |
| `GET` | `/api/admin/comment` | 已实现 |
| `GET` | `/api/admin/comment/note-titles` | 已实现 |
| `DELETE` | `/api/admin/comment/{id}` | 已实现 |

### AI

| 方法 | 路径 | 目标状态 |
| --- | --- | --- |
| `POST` | `/api/user/note/{id}/ai/sessions` | 已实现，创建当前用户在当前笔记下的 AI 会话 |
| `GET` | `/api/user/note/{id}/ai/sessions` | 已实现，返回当前用户在当前笔记下的 AI 会话历史 |
| `GET` | `/api/user/note/{id}/ai/sessions/{sessionId}/messages` | 已实现，返回单个 AI 会话的完整消息历史 |
| `DELETE` | `/api/user/note/{id}/ai/sessions/{sessionId}` | 已实现，删除当前用户自己的 AI 会话及消息 |
| `POST` | `/api/user/note/{id}/ai/sessions/{sessionId}/chat` | 已实现，基于当前笔记和同一会话最近消息进行 SSE 流式问答 |
| `POST` | `/api/user/note/{id}/ai/summary` | 当前不单独实现；学习总结已通过 AI 会话问答完成验收 |
| `POST` | `/api/user/note/{id}/ai/mindmap` | 已实现，基于当前笔记内容生成 Markmap.js 可渲染的层级 Markdown 大纲 |

AI 接口补充说明：
- AI 接口全部位于 `/api/user/**` 下，必须登录访问。
- AI 会话记忆只在单篇笔记内生效，不做用户跨笔记长期画像记忆。
- 流式问答接口请求体使用 `AiChatRequest`，字段为 `question`，不能为空且最长 1000 字符。
- 流式问答响应 `Content-Type` 为 `text/event-stream`，不使用 `Result` 包装；事件包含 `chunk`、`done`、`error`。
- `chunk` 事件 `data` 为 JSON 字符串片段；`done` 事件 `data` 为 `{ "messageId": number }`；`error` 事件 `data` 为 JSON 字符串错误提示。
- 问题为空、问题超过 1000 字符或模型调用失败时返回 `error` 事件；模型失败会保存一条 `status = failed` 的 assistant 历史消息，不会作为后续模型记忆。
- 后端通过 `NoteMapper.selectById()` 读取笔记内容，不调用详情服务，因此 AI 读取笔记不会递增浏览量。
- 每次模型调用会注入当前笔记 Markdown 正文和当前会话最近 10 条成功消息；完整历史保存于 `ai_chat_message`，但不会全部塞入模型上下文。
- `agent.service.enabled`（环境变量 `AGENT_SERVICE_ENABLED`，默认 `false`）控制实现选择：启用且 Agent Client 与请求工厂均已装配时，Java 调用内部 Python Agent；关闭时走 Spring AI。选择不改变公开路径、请求体、鉴权边界或 `chunk` / `done` / `error` SSE 契约。
- `agent.service.fallback-enabled`（环境变量 `AGENT_SERVICE_FALLBACK_ENABLED`，默认 `true`）控制降级。Agent 在发出首个非空白 `chunk` 前遇到连接失败、Java 响应等待超时、HTTP 5xx 或模型/provider 错误时，开启降级后最多切换一次到 Spring AI，并复用本轮已保存的用户消息。
- 首个非空白 `chunk` 发出后、Agent 进入 `done` 终态后均不再切换实现；认证错误（401/403）、422、其他非 2xx 响应（当前包括 HTTP 408/429）、非法 SSE 及客户端取消均不触发降级。HTTP 408/429 当前由 Java 客户端归类为协议错误，这一点与 PRD 对超时降级的要求存在差异，见 Story 9.2 回顾。降级关闭或错误不符合条件时返回 `error` 事件，并将失败助手消息标记为 `failed`，该消息不会进入后续模型记忆。
- Agent 成功时，Java 收到有效 `done` 后先持久化助手消息，再发送一次包含真实 `messageId` 的 `done` 事件。
- chat Agent 请求由 Java 后端派生 `allowedTools = ["summarize", "quiz", "mindmap", "read_session_context"]`，并提供同级 `toolCapabilities` 字符串映射；其中 `read_session_context` 只能在匹配 Java capability 并通过 Java 回调权限校验后执行。不接收前端工具列表、不转发用户 JWT，Python 使用独立服务 token，仍不访问业务库。
- 内部请求允许 `allowedTools=[]`（普通流式问答，不发送模型工具参数）；非空列表按名称去重，非法元素或未知工具返回 HTTP 422。有效工具必须同时位于请求白名单与注册表内。同一模型回复中的全部调用先校验名称、调用 ID、JSON/Pydantic 参数及权限，任一失败整批不执行。
- 三个学习工具参数为严格空对象 `{}`，正文只由服务端 `ToolContext` 注入；`read_session_context` 只接受 `{"limit":10}` 这一字段结构，其中 limit 必须是 1–10 的整数。结果通过版本 `v1` 的 `ToolInvocation` 回填模型，包含 `invocationId`、`toolName`、`arguments`、`status`、`error`、`result`；总结非空、测验恰三题且每题 A-D 四选项及唯一答案、思维导图为非空 Markdown。
- 工具路径使用非流式模型轮次，但对外仍只有最终文本 `chunk` 与既有 `done` / `error`，不暴露 tool-call 或中间结果。默认最多 5 轮编排、每工具 10 秒、完整结果回填最多 8000 字符（可配置范围 256–16000）；不发起第 6 次编排请求。超限、非法结果和原始异常均替换为固定安全摘要。
- `Tool invocation rejected`、`Tool result unavailable`、`Tool execution timed out`、`Tool execution limit reached` 是 Python 内部固定安全错误；Java 将其归类为协议错误，不触发 Spring AI fallback。工具失败后的 provider 异常也不会绕过该边界；原有取消、消息落库及其他降级条件不变。
- 工具路径整体复用 30 秒请求预算，在 Java 默认 60 秒响应等待期限前主动终止；已发生工具失败的续轮或同批后续调用耗尽预算时仍输出工具安全错误。最后允许轮次若继续请求工具，不执行无后续消费机会的调用。不完整的非流式 completion 不作为成功答案落库；provider 推理字段仅在本请求内回放，不进入对外 SSE 或历史协议。
- 契约维护责任：后续修改 AI 接口时同步更新本节。文档验收命令：`rg -n "agent.service.enabled" docs/references/api-contracts.md`。
- `POST /internal/v1/agent/tools/execute` 已提供 Java 内部业务工具回调，仅由现有 C 端用户 AI 会话间接触发，管理员后台没有该入口。请求严格包括 `toolProtocolVersion`、`requestId`、`invocationId`、`toolName`、`capability`、`context`、`arguments`；所有层级禁止未知字段和重复 JSON 键，资源 ID 为正整数，role 为整数 0/1，requestId 为规范小写 UUID，invocationId 为 1–128 个非空 ASCII 字符。
- 回调同时要求独立 `AGENT_SERVICE_TOKEN` 和 Java 生成的 request-scoped capability。capability 使用 Java 独立配置 `AGENT_TOOL_CAPABILITY_SECRET` 的 HMAC-SHA256 签名、canonical UTF-8 JSON claims、60 秒 TTL 和一次性 UUIDv4 nonce，绑定 `requestId`、用户、角色、笔记、会话与 `read_session_context`；Python 只能原样转发，Java 在 Mapper 查询前复核签名和字段，再按用户/数据库角色、笔记存在且可阅读、会话归属、成功消息顺序查询。当前笔记均公开可读，提问者不必是作者；会话必须同时匹配 sessionId、当前 noteId 和当前 userId，不能读取笔记作者或其他读者的会话。空 token/secret fail-closed，所有资源不存在或会话归属不符统一返回 403，不暴露存在性。
- HTTP 200 envelope 严格为 `{"toolProtocolVersion":"v1","requestId":"UUID","invocationId":"call_1","toolName":"read_session_context","status":"succeeded","error":null,"result":{"messages":[{"role":"user","content":"..."}]}}`，最多 10 条 user/assistant 消息。完整紧凑 UTF-8 JSON 上限为 8000 字节，超限不截断，返回 500 `TOOL_RESULT_TOO_LARGE`。Python 校验四个回显字段与本次请求完全一致；结构非法或错配映射为 `Tool result unavailable`。
- callback 错误不使用公开 `Result` 包装，固定返回 `{"code":"<固定错误码>","message":"<固定安全消息>","data":null}`。认证优先，随后按协议/参数 422、capability/资源 403、执行 500 处理：401 `AGENT_AUTHENTICATION_FAILED`；403 `TOOL_FORBIDDEN`；422 `UNSUPPORTED_TOOL_PROTOCOL`、`UNKNOWN_TOOL`、`INVALID_TOOL_ARGUMENT`、`INVALID_CAPABILITY_FORMAT`；500 `TOOL_EXECUTION_FAILED`、`TOOL_RESULT_TOO_LARGE`。Python 将 401/403/422 回填为 `rejected`，其他错误回填固定安全失败；每次 Agent request 只允许尝试一次业务工具，callback 失败不重试。
- Python `JAVA_BACKEND_URL` 默认 `http://localhost:8080`，`JAVA_TOOL_CALLBACK_TIMEOUT_SECONDS` 默认 5 秒且范围 1–10；本地超时映射为 `Tool execution timed out`。callback 必须直达签发 capability 的单 Java 实例，进程重启使未消费 nonce 失效，不支持无粘性负载均衡。完整 schema 和跨实现测试向量以 `_bmad-output/implementation-artifacts/spec-9-3b-java-tool-execution-boundary.md` 为准。
- 学习总结当前复用流式问答接口完成：用户在当前笔记会话中直接要求“总结笔记”，前后端联调测试已通过；后续若需要固定格式或一键总结按钮，再扩展独立 `/summary` 契约。
- 思维导图接口为无状态生成，不依赖 AI 会话上下文，请求体为空；响应使用 `Result<MindmapResponse>` 包装，`MindmapResponse.markdown` 字段为可被 Markmap.js 直接渲染的层级 Markdown 大纲。
- 思维导图接口在模型异常、模型返回空结果或笔记内容不足时返回业务失败，由前端 `el-alert` 在面板内提示，不弹全局 toast；后端会剥掉模型可能输出的 ``` 围栏，并在首行不为 `# ` 时自动补一个根节点。

## Markdown 导入契约

- 默认行为仍为纯前端导入。
- 当前后端代码中不存在服务端 Markdown 导入接口。
- 除非明确需要服务端解析，否则继续保持 `FileReader -> 编辑器回填 -> 正常发布流程`。

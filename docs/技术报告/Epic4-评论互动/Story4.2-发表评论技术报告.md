# Story 4.2 发表评论技术报告

## 用户视角实现流程概述

登录用户进入笔记详情页后，可以在评论区输入评论内容并点击“发布评论”。前端提交成功后会清空输入框、提示发布成功，并重新拉取该笔记的评论列表，让新评论出现在评论区。未登录用户在评论区只看到登录提示；如果直接触发发布流程，会被引导到登录页并带上当前页面作为回跳地址。

## 后端结构

- 控制器：`backend/src/main/java/org/backend/controller/UserCommentController.java`
  - `@RequestMapping("/api/user/comments")`
  - `POST /api/user/comments`
  - 请求体使用 `@Valid @RequestBody CommentCreateRequest`。
  - 调用 `CommentService.create(request)` 并返回 `Result.success(comment)`。
- 请求 DTO：`backend/src/main/java/org/backend/dto/CommentCreateRequest.java`
  - `noteId` 使用 `@NotNull(message = "笔记ID不能为空")`。
  - `content` 使用 `@NotBlank(message = "评论内容不能为空")` 和 `@Size(max = 500, message = "评论内容不能超过500个字符")`。
- 服务接口：`backend/src/main/java/org/backend/service/CommentService.java`
  - 定义 `CommentItemVO create(@Valid CommentCreateRequest request)`。
- 服务实现：`backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java`
  - `create()` 使用 `@Transactional(rollbackFor = Exception.class)`。
  - 通过 `UserContextHolder.getUserId()` 获取当前登录用户 ID，不接收前端传入作者 ID。
  - 校验 `noteId` 为正数，并通过 `NoteMapper.selectUserIdById(noteId)` 校验目标笔记存在。
  - 对 `content` 做 `trim`，空内容抛出 `BusinessException("评论内容不能为空")`。
  - 构造 `Comment`，写入 `noteId`、当前 `userId`、`content`、`createTime`、`updateTime`。
  - 调用 `CommentMapper.insert(comment)` 插入评论并回填主键。
  - 调用 `CommentMapper.selectItemById(comment.getId())` 查询新建评论展示数据。
  - 写入成功后通过缓存注解清理 `note:comments`、`adminStats`、`admin:comment:list`、`admin:comment:noteTitles`。
- Mapper 接口：`backend/src/main/java/org/backend/mapper/CommentMapper.java`
  - `insert(Comment comment)`
  - `selectItemById(Integer id)`
- Mapper XML：`backend/src/main/resources/org/backend/mapper/CommentMapper.xml`
  - `insert` 写入 `comment` 表并通过 `useGeneratedKeys="true"` 回填 `id`。
  - `selectItemById` 联表查询 `comment` 和 `user`，返回 `CommentItemVO`。
- 登录态基础设施：
  - `backend/src/main/java/org/backend/utils/WebConfig.java` 对 `/api/user/**` 注册 `JwtTokenUserInterceptor`。
  - `JwtTokenUserInterceptor` 从 Bearer Token 解析 `userId` 和 `role`，写入 `UserContextHolder`。
  - 请求结束后通过 `afterCompletion()` 清理 `UserContextHolder`。

## 前端结构

- API 封装：`frontend/src/api/comment.ts`
  - `createComment(data)` 请求 `/user/comments`。
  - Axios 基准路径为 `/api`，实际路径为 `/api/user/comments`。
  - 当前 TypeScript 泛型写作 `post<void, CommentCreateRequest>`，前端只关心请求成功，不直接消费后端返回的 `CommentItemVO`。
- 类型定义：`frontend/src/types/comment.ts`
  - `CommentCreateRequest` 包含 `noteId` 和 `content`。
- 评论区组件：`frontend/src/components/notes/NoteCommentsSection.vue`
  - `loggedIn` 基于 `isLoggedIn()` 判断普通前台登录态。
  - 登录用户看到评论输入框、当前用户名和发布按钮。
  - 未登录用户看到“登录后可发表评论”的提示。
  - `handleSubmit()` 会先 `trim` 内容；未登录时跳转 `/login?redirect=<当前详情页>`；空内容时显示 Element Plus 警告。
  - 请求成功后提示“评论发布成功”、清空输入框，并调用 `loadComments()` 刷新评论列表。
- 登录态工具：`frontend/src/utils/auth.ts`
  - 普通用户登录态存储在 `localStorage` 的 `loginUser`。
  - `isLoggedIn()` 判断 `loginUser.token` 是否存在。
- 请求层：`frontend/src/utils/request.ts`
  - 普通用户接口使用 `getLoginUser()` 取得 token。
  - 请求前统一加 `Authorization: Bearer <token>`。
  - 收到 `401` 时清除普通登录态并跳转 `/login`。
- 路由：`frontend/src/router/index.ts`
  - `/notes/:id` 公开访问，评论发布入口由组件内部按登录态显示。
  - `/login` 支持携带 `redirect` 查询参数。

## 数据库

- 表：`comment`
  - `note_id` 写入目标笔记 ID。
  - `user_id` 写入后端当前登录用户 ID。
  - `content` 写入去除首尾空白后的评论内容。
  - `create_time` 和 `update_time` 在服务层使用 `LocalDateTime.now()` 写入。
- 外键：
  - `fk_comment_note` 确保评论关联到存在的笔记，并在笔记删除时级联删除评论。
  - `fk_comment_user` 确保评论作者关联到存在的用户。
- 插入 SQL：
  - `CommentMapper.xml` 的 `insert` 写入 `note_id`、`user_id`、`content`、`create_time`、`update_time`。
  - `useGeneratedKeys` 将数据库生成的评论 ID 回填到 `Comment.id`。

## 接口

| 方法 | 路径 | 登录要求 | 请求体 | 响应 |
| --- | --- | --- | --- | --- |
| `POST` | `/api/user/comments` | 是 | `{ "noteId": number, "content": string }` | `Result.success(CommentItemVO)` |

请求校验事实：

| 字段 | 后端校验 |
| --- | --- |
| `noteId` | 不能为空，服务层要求正数，并校验目标笔记存在 |
| `content` | 不能为空，长度不超过 500，服务层再次 `trim` 后校验非空 |

响应评论项字段：

| 字段 | 说明 |
| --- | --- |
| `id` | 新建评论 ID |
| `noteId` | 所属笔记 ID |
| `userId` | 评论作者 ID，来自后端登录上下文 |
| `username` | 评论作者用户名 |
| `content` | 评论内容 |
| `createTime` | 评论创建时间 |

## 权限

- `POST /api/user/comments` 位于 `/api/user/**`，由 `JwtTokenUserInterceptor` 保护。
- 匿名请求或无效 Token 请求在拦截器层返回 `401`。
- 后端不会信任前端传入作者 ID；评论作者始终来自用户端 JWT 解析后的 `UserContextHolder`。
- `JwtTokenUserInterceptor` 当前要求用户端 JWT 中存在 `userId` 和 `role`，但不在该接口上额外限制 `role` 值。
- 前端评论发布使用普通前台 `loginUser` token；后台 `adminUser` token 不会被 `request.ts` 用于 `/user/comments`。
- 该 Story 不包含学生删除自己的评论，也不包含管理员删除任意评论；管理员评论治理属于后续 Epic5 Story。

## 运行方式

- 后端：
  - 进入 `backend` 目录。
  - 执行 `./mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=dev`。
  - 需要本地 MySQL `notes` 数据库、Flyway 迁移、Redis、JWT 用户密钥等配置可用。
- 前端：
  - 进入 `frontend` 目录。
  - 使用 `pnpm install` 安装依赖。
  - 使用 `pnpm dev` 启动 Vite。
  - 登录普通用户后访问 `/notes/{id}`，在评论区输入内容并发布。
- 自检：
  - 前端类型检查使用 `pnpm type-check`。
  - 后端测试可使用 `./mvnw.cmd test`。

## 简化时序图

```mermaid
sequenceDiagram
    actor User as 登录用户
    participant Section as NoteCommentsSection
    participant Api as frontend/src/api/comment.ts
    participant Request as request.ts
    participant Interceptor as JwtTokenUserInterceptor
    participant Controller as UserCommentController
    participant Service as CommentServiceImpl
    participant NoteMapper as NoteMapper
    participant CommentMapper as CommentMapper.xml
    participant DB as MySQL

    User->>Section: 输入评论并点击发布
    activate Section
    Section->>Section: trim 内容并检查登录态/空内容
    alt 未登录
        Section-->>User: 跳转 /login?redirect=当前详情页
    else 已登录且内容非空
        Section->>Api: createComment({noteId, content})
        activate Api
        Api->>Request: POST /user/comments
        activate Request
        Request->>Request: 附加 Authorization: Bearer token
        Request->>Interceptor: POST /api/user/comments
        activate Interceptor
        Interceptor->>Interceptor: 解析 userId 和 role，写入 UserContextHolder
        alt Token 缺失或无效
            Interceptor-->>Request: 401 未登录/登录状态无效
        else Token 有效
            Interceptor->>Controller: 放行业务请求
            activate Controller
            Controller->>Service: create(request)
            activate Service
            Service->>Service: 读取当前 userId，校验 noteId 和 content
            Service->>NoteMapper: selectUserIdById(noteId)
            activate NoteMapper
            NoteMapper->>DB: 查询笔记是否存在
            activate DB
            DB-->>NoteMapper: user_id 或空
            deactivate DB
            NoteMapper-->>Service: 查询结果
            deactivate NoteMapper
            alt 笔记不存在或内容无效
                Service-->>Controller: BusinessException
            else 校验通过
                Service->>CommentMapper: insert(comment)
                activate CommentMapper
                CommentMapper->>DB: 写入 comment
                activate DB
                DB-->>CommentMapper: 影响行数和新 id
                deactivate DB
                CommentMapper-->>Service: 插入结果
                Service->>CommentMapper: selectItemById(id)
                CommentMapper->>DB: 联表查询新评论展示数据
                activate DB
                DB-->>CommentMapper: CommentItemVO
                deactivate DB
                CommentMapper-->>Service: 新评论
                deactivate CommentMapper
                Service-->>Controller: CommentItemVO
            end
            deactivate Service
            Controller-->>Request: Result.success(data)
            deactivate Controller
        end
        Interceptor-->>Interceptor: afterCompletion 清理 UserContextHolder
        deactivate Interceptor
        Request-->>Api: 请求完成
        deactivate Request
        Api-->>Section: 成功/失败
        deactivate Api
        Section->>Section: 成功后清空输入并重新 loadComments()
        Section-->>User: 展示最新评论列表
    end
    deactivate Section
```

## 关键依据

- `UserCommentController.create()`
- `CommentCreateRequest`
- `CommentServiceImpl.create()`
- `CommentMapper.insert()`
- `CommentMapper.selectItemById()`
- `CommentMapper.xml`
- `JwtTokenUserInterceptor`
- `AuthTokenResolver`
- `UserContextHolder`
- `WebConfig`
- `frontend/src/api/comment.ts`
- `frontend/src/components/notes/NoteCommentsSection.vue`
- `frontend/src/utils/request.ts`
- `frontend/src/utils/auth.ts`
- `frontend/src/router/index.ts`
- `backend/src/main/resources/db/migration/V1__init_schema.sql`
- `docs/references/api-contracts.md`
- `docs/references/permissions-matrix.md`

# Story 4.1 评论列表查询技术报告

## 用户视角实现流程概述

用户进入某篇笔记详情页后，页面先加载笔记正文，然后自动加载该笔记下的评论区。评论区展示已有评论数量、评论作者、评论时间和评论内容；如果还没有评论，页面显示空态提示。评论列表是公开读取能力，匿名用户、普通登录用户和管理员都可以查看。

## 后端结构

- 控制器：`backend/src/main/java/org/backend/controller/CommentController.java`
  - `@RequestMapping("/api")`
  - `GET /api/note/{noteId}/comments`
  - 调用 `CommentService.listByNoteId(noteId)`，使用 `Result.success(comments)` 返回评论列表。
- 服务接口：`backend/src/main/java/org/backend/service/CommentService.java`
  - 定义 `List<CommentItemVO> listByNoteId(Integer noteId)`。
- 服务实现：`backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java`
  - `listByNoteId()` 先校验 `noteId` 为正数。
  - 通过 `NoteMapper.selectUserIdById(noteId)` 判断目标笔记是否存在，不存在时抛出 `BusinessException("笔记不存在")`。
  - 使用 `@Cacheable(cacheNames = "note:comments", key = "'noteId:' + #noteId")` 缓存评论列表。
  - 调用 `CommentMapper.selectByNoteId(noteId)` 查询评论。
- Mapper 接口：`backend/src/main/java/org/backend/mapper/CommentMapper.java`
  - `List<CommentItemVO> selectByNoteId(Integer noteId)`。
- Mapper XML：`backend/src/main/resources/org/backend/mapper/CommentMapper.xml`
  - `selectByNoteId` 联表查询 `comment c` 和 `user u`。
  - 返回 `id`、`note_id`、`user_id`、`username`、`content`、`create_time`。
  - 排序为 `c.create_time asc, c.id asc`。
- 返回对象：`backend/src/main/java/org/backend/vo/CommentItemVO.java`
  - 字段为 `id`、`noteId`、`userId`、`username`、`content`、`createTime`。

## 前端结构

- API 封装：`frontend/src/api/comment.ts`
  - `getNoteComments(noteId)` 请求 `/note/${noteId}/comments`。
  - Axios 实例基准路径在 `frontend/src/utils/request.ts` 中配置为 `/api`，因此实际路径为 `/api/note/{noteId}/comments`。
- 类型定义：`frontend/src/types/comment.ts`
  - `CommentItem` 与后端 `CommentItemVO` 字段对应。
- 详情页：`frontend/src/views/notes/NoteDetailView.vue`
  - 通过 `/notes/:id` 路由读取笔记 ID。
  - 加载笔记详情后挂载 `<NoteCommentsSection :note-id="noteId" />`。
- 评论区组件：`frontend/src/components/notes/NoteCommentsSection.vue`
  - `onMounted()` 和 `watch(noteId)` 调用 `loadComments()`。
  - 展示加载态、错误态、空态和评论列表。
  - 评论内容使用普通文本渲染，保留换行并自动换行。
- 路由：`frontend/src/router/index.ts`
  - `/notes/:id` 没有 `requireAuth`，详情页和评论列表公开可访问。
- 请求层：`frontend/src/utils/request.ts`
  - 如果本地存在普通登录用户 token，会附带 `Authorization: Bearer <token>`；没有 token 也可以访问公开评论列表接口。

## 数据库

- 表：`comment`
  - `id`：评论主键。
  - `note_id`：关联笔记 ID。
  - `user_id`：评论作者 ID。
  - `content`：评论内容。
  - `create_time`、`update_time`：应用层写入时间。
- 索引：
  - `idx_comment_note_time(note_id, create_time)` 支撑按笔记和时间查询评论。
  - `idx_comment_user_time(user_id, create_time)` 支撑按用户和时间查询评论。
- 外键：
  - `fk_comment_note`：`note_id -> note.id`，`ON DELETE CASCADE`。
  - `fk_comment_user`：`user_id -> user.id`，`ON DELETE RESTRICT`。
- 当前查询 SQL 不修改 `note.view_count`，评论列表读取不会触发笔记浏览量递增。

## 接口

| 方法 | 路径 | 登录要求 | 请求参数 | 响应 |
| --- | --- | --- | --- | --- |
| `GET` | `/api/note/{noteId}/comments` | 否 | 路径参数 `noteId` | `Result.success(List<CommentItemVO>)` |

返回评论项字段：

| 字段 | 说明 |
| --- | --- |
| `id` | 评论 ID |
| `noteId` | 所属笔记 ID |
| `userId` | 评论作者 ID |
| `username` | 评论作者用户名 |
| `content` | 评论内容 |
| `createTime` | 评论创建时间 |

## 权限

- 后端 `WebConfig` 只拦截 `/api/user/**` 和 `/api/admin/**`。
- `GET /api/note/{noteId}/comments` 位于公开 `/api/note/**` 路径下，不经过用户端或管理员端 JWT 拦截器。
- `docs/references/permissions-matrix.md` 中“查看评论”为匿名、学生、管理员均允许。
- 该 Story 不包含学生侧删除评论能力。

## 运行方式

- 后端：
  - 进入 `backend` 目录。
  - 执行 `./mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=dev`。
  - 需要本地 MySQL `notes` 数据库、Flyway 迁移、Redis 和 JWT 配置满足当前 `application.yml` / `application-dev.yml` 要求。
- 前端：
  - 进入 `frontend` 目录。
  - 使用 `pnpm install` 安装依赖。
  - 使用 `pnpm dev` 启动 Vite。
  - 浏览器访问 `/notes/{id}`，评论区会随详情页加载。
- 自检：
  - 前端类型检查使用 `pnpm type-check`。
  - 后端测试可使用 `./mvnw.cmd test`。

## 简化时序图

```mermaid
sequenceDiagram
    actor User as 用户
    participant Detail as NoteDetailView
    participant Section as NoteCommentsSection
    participant Api as frontend/src/api/comment.ts
    participant Request as request.ts
    participant Controller as CommentController
    participant Service as CommentServiceImpl
    participant NoteMapper as NoteMapper
    participant CommentMapper as CommentMapper.xml
    participant DB as MySQL

    User->>Detail: 打开 /notes/{id}
    activate Detail
    Detail->>Section: 挂载评论区 noteId
    activate Section
    Section->>Api: getNoteComments(noteId)
    activate Api
    Api->>Request: GET /note/{noteId}/comments
    activate Request
    Request->>Controller: GET /api/note/{noteId}/comments
    activate Controller
    Controller->>Service: listByNoteId(noteId)
    activate Service
    Service->>Service: 校验 noteId 为正数
    Service->>NoteMapper: selectUserIdById(noteId)
    activate NoteMapper
    NoteMapper->>DB: 查询笔记是否存在
    activate DB
    DB-->>NoteMapper: user_id 或空
    deactivate DB
    NoteMapper-->>Service: 查询结果
    deactivate NoteMapper
    alt 笔记不存在
        Service-->>Controller: BusinessException("笔记不存在")
    else 笔记存在
        Service->>CommentMapper: selectByNoteId(noteId)
        activate CommentMapper
        CommentMapper->>DB: 联表查询 comment + user，按时间正序
        activate DB
        DB-->>CommentMapper: 评论列表
        deactivate DB
        CommentMapper-->>Service: List<CommentItemVO>
        deactivate CommentMapper
        Service-->>Controller: 评论列表
    end
    deactivate Service
    Controller-->>Request: Result.success(data)
    deactivate Controller
    Request-->>Api: data
    deactivate Request
    Api-->>Section: CommentItem[]
    deactivate Api
    Section-->>Detail: 渲染加载态/空态/错误态/列表
    deactivate Section
    deactivate Detail
```

## 关键依据

- `CommentController.listByNoteId()`
- `CommentServiceImpl.listByNoteId()`
- `CommentMapper.selectByNoteId()`
- `CommentMapper.xml`
- `CommentItemVO`
- `frontend/src/api/comment.ts`
- `frontend/src/components/notes/NoteCommentsSection.vue`
- `frontend/src/views/notes/NoteDetailView.vue`
- `frontend/src/utils/request.ts`
- `frontend/src/router/index.ts`
- `backend/src/main/resources/db/migration/V1__init_schema.sql`
- `docs/references/api-contracts.md`
- `docs/references/permissions-matrix.md`

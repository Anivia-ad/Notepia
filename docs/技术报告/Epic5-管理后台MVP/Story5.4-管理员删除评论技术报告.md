# Story 5.4 管理员删除评论技术报告

## 用户视角实现流程概述

管理员进入 `/admin/comments` 后，页面加载评论列表和可筛选的笔记标题选项。管理员可以输入或选择笔记标题过滤评论，列表展示评论 ID、笔记 ID、笔记标题、评论作者、评论内容和评论时间。确认某条评论违规后，管理员点击删除并确认，系统删除评论、刷新列表和标题筛选项。

## 后端结构

- `backend/src/main/java/org/backend/controller/admin/AdminCommentController.java` 提供后台评论治理接口。
- `GET /api/admin/comment` 调用 `CommentService.adminCommentList(page, pageSize, noteTitle)` 返回分页评论列表。
- `GET /api/admin/comment/note-titles` 调用 `CommentService.listAdminCommentNoteTitles()` 返回有评论的笔记标题选项。
- `DELETE /api/admin/comment/{id}` 调用 `CommentService.adminDelete(id)` 删除任意评论。
- `backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java` 负责分页参数归一化、标题筛选、删除前存在性校验和缓存清理。
- `CommentServiceImpl.adminDelete()` 先读取评论所属 `noteId`，再校验评论存在，最后调用 `CommentMapper.deleteById(id)` 删除。
- 删除后会清理后台统计、后台评论列表、标题选项缓存，并通过 `CacheManager` 清理该笔记的评论列表缓存。
- `backend/src/main/resources/org/backend/mapper/CommentMapper.xml` 提供后台评论联表查询、标题列表、存在性查询、评论所属笔记查询和删除 SQL。

## 前端结构

- `frontend/src/views/admin/AdminCommentsView.vue` 是后台评论管理页。
- 页面挂载时并行调用 `loadComments()` 和 `loadNoteTitleOptions()`。
- `frontend/src/api/admin.ts` 中 `adminListComment()` 调用 `GET /admin/comment`。
- `frontend/src/api/admin.ts` 中 `adminListCommentNoteTitles()` 调用 `GET /admin/comment/note-titles`。
- `frontend/src/api/admin.ts` 中 `adminDeleteComment(id)` 调用 `DELETE /admin/comment/{id}`。
- `AdminCommentsView.vue` 使用可输入可筛选的 `el-select` 作为笔记标题筛选控件。
- 评论表格展示真实后端数据，并包含加载态、空态、失败提示、分页和删除确认。

## 数据库

- 评论数据存储在 `comment` 表。
- 后台评论列表通过 `CommentMapper.selectAdminPage` 联表查询 `comment`、`note`、`user`。
- 查询结果包含 `comment.id`、`comment.note_id`、`note.title`、`comment.user_id`、`user.username`、`comment.content`、`comment.create_time`。
- 标题筛选项通过 `select distinct n.title` 从有评论的笔记中生成。
- 删除评论执行 `delete from comment where id = #{id}`。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/admin/comment` | 后台评论治理列表，支持 `page`、`pageSize`、`noteTitle` |
| `GET` | `/api/admin/comment/note-titles` | 返回有评论的笔记标题选项 |
| `DELETE` | `/api/admin/comment/{id}` | 管理员删除任意评论 |

`GET /api/admin/comment` 返回 `PageResult<AdminCommentItemVO>`，分页数据包含 `total` 和 `rows`。

## 权限

- 三个接口都位于 `/api/admin/**`，由 `JwtTokenAdminInterceptor` 强制保护。
- 匿名请求返回 `401`。
- 非管理员角色访问返回 `403`。
- 管理员删除评论不校验评论作者归属，权限边界是后台管理员角色。
- 学生侧删除自己的评论当前未在本 Story 中实现，不能把它写成已落地能力。

## 运行方式

- 后端启动后，确保 `comment`、`note`、`user` 表存在并有评论数据。
- 前端启动后，用管理员账号进入 `/admin/comments`。
- 页面会请求 `/api/admin/comment` 和 `/api/admin/comment/note-titles`。
- 删除成功后，前端同时刷新评论分页列表和笔记标题选项。

## 简化时序图

```mermaid
sequenceDiagram
    actor Admin as 管理员
    participant CommentsView as AdminCommentsView
    participant AdminApi as admin.ts
    participant Request as request.ts
    participant Interceptor as JwtTokenAdminInterceptor
    participant Controller as AdminCommentController
    participant Service as CommentServiceImpl
    participant Mapper as CommentMapper.xml
    participant DB as MySQL
    participant Cache as CacheManager

    Admin->>CommentsView: 在 /admin/comments 点击删除评论
    activate CommentsView
    CommentsView->>CommentsView: 弹出删除确认框
    CommentsView->>AdminApi: adminDeleteComment(commentId)
    activate AdminApi
    AdminApi->>Request: DELETE /admin/comment/{id}
    activate Request
    Request->>Request: 写入 adminUser Bearer Token
    Request->>Interceptor: DELETE /api/admin/comment/{id}
    activate Interceptor
    Interceptor->>Interceptor: 校验后台 JWT 和 role=1
    Interceptor->>Controller: 放行请求
    activate Controller
    Controller->>Service: adminDelete(id)
    activate Service
    Service->>Mapper: selectNoteIdById(id)
    activate Mapper
    Mapper->>DB: 查询评论所属 note_id
    activate DB
    DB-->>Mapper: note_id
    deactivate DB
    Mapper-->>Service: noteId
    Service->>Mapper: countById(id)
    Mapper->>DB: 查询评论是否存在
    activate DB
    DB-->>Mapper: count
    deactivate DB
    Service->>Mapper: deleteById(id)
    Mapper->>DB: delete from comment where id = ?
    activate DB
    DB-->>Mapper: affectedRows
    deactivate DB
    deactivate Mapper
    Service->>Cache: evict note:comments(noteId)
    activate Cache
    Cache-->>Service: 缓存清理完成
    deactivate Cache
    Service-->>Controller: 删除完成
    deactivate Service
    Controller-->>Request: Result.success()
    deactivate Controller
    Interceptor-->>Request: 响应完成
    deactivate Interceptor
    Request-->>AdminApi: void
    deactivate Request
    AdminApi-->>CommentsView: 删除成功
    deactivate AdminApi
    CommentsView->>AdminApi: 并行刷新评论列表和标题选项
    activate AdminApi
    AdminApi-->>CommentsView: 最新治理数据
    deactivate AdminApi
    CommentsView-->>Admin: 展示成功提示和新列表
    deactivate CommentsView
```

## 关键依据

- `backend/src/main/java/org/backend/controller/admin/AdminCommentController.java`
- `backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java`
- `backend/src/main/resources/org/backend/mapper/CommentMapper.xml`
- `frontend/src/views/admin/AdminCommentsView.vue`
- `frontend/src/api/admin.ts`
- `frontend/src/types/admin.ts`
- `frontend/src/utils/request.ts`
- `docs/references/api-contracts.md`
- `docs/references/permissions-matrix.md`

# Story 1.4 笔记与评论归属校验技术报告

## 用户视角实现流程概述

普通用户发布笔记或评论时，前端只提交内容和业务字段，作者身份由后端从 JWT 解析出的 `UserContextHolder` 中取得。用户编辑或删除笔记时，后端先查询数据库中的 `note.user_id`，只有当前登录 `userId` 与作者一致才继续更新或删除。管理员后台删除笔记和评论走 `/api/admin/**`，由管理员 JWT 拦截器确认 `role == 1` 后作为治理操作执行，不再按内容作者做归属限制。

## 模块概述

Story 1.4 关注登录用户对自己内容的操作边界：普通用户只能编辑、删除自己发布的笔记；评论当前只实现了登录用户发布和公开查询，普通用户删除自己评论的链路尚未实现；管理员后台提供笔记与评论治理删除能力，作为不受作者归属限制的管理例外。

本报告基于当前工作区真实代码扫描，覆盖后端、前端、数据库、接口与权限实现现状。

## 代码事实

- 笔记创建通过 `POST /api/user/note` 写入当前登录用户 ID，用户 ID 来自 `UserContextHolder.getUserId()`。
- 笔记编辑回显通过 `GET /api/user/note/{id}/edit`，`NoteServiceImpl.editDetail()` 会查询笔记详情并校验 `currentUserId.equals(noteDetail.getUserId())`。
- 笔记更新通过 `PUT /api/user/note/{id}`，`NoteServiceImpl.update()` 会先用 `noteMapper.selectUserIdById(id)` 查询作者，再校验当前登录用户是否等于作者。
- 笔记删除通过 `DELETE /api/user/note/{id}`，`NoteServiceImpl.delete()` 同样先查询作者并校验当前登录用户是否等于作者。
- 评论创建通过 `POST /api/user/comments`，`CommentServiceImpl.create()` 将当前登录用户 ID 写入 `comment.user_id`。
- 评论列表通过 `GET /api/note/{noteId}/comments` 公开查询，不要求登录。
- 普通用户“删除自己的评论”当前未实现：`UserCommentController` 只有 `POST` 发布接口；`CommentService` 只有 `adminDelete(Integer id)`，没有面向普通用户的 `deleteOwn` / `delete` 方法；`frontend/src/api/comment.ts` 也没有评论删除请求。
- 管理员删除笔记通过 `DELETE /api/admin/note/{id}`，`NoteServiceImpl.adminDelete()` 只校验笔记存在，不校验作者。
- 管理员删除评论通过 `DELETE /api/admin/comment/{id}`，`CommentServiceImpl.adminDelete()` 只校验评论存在并删除，不校验评论作者。
- `/api/admin/**` 由 `JwtTokenAdminInterceptor` 强制校验 JWT 中 `role == 1`，这是管理员治理例外的权限边界。

## 后端结构

普通用户笔记归属校验链路：

- `backend/src/main/java/org/backend/controller/UserNoteController.java`
  - `POST /api/user/note` 发布笔记。
  - `GET /api/user/note/{id}/edit` 获取编辑回显。
  - `PUT /api/user/note/{id}` 保存编辑。
  - `DELETE /api/user/note/{id}` 删除自己的笔记。
- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
  - `create()` 使用当前用户作为作者。
  - `editDetail()` 校验当前用户是否为笔记作者。
  - `update()` 校验当前用户是否为笔记作者。
  - `delete()` 校验当前用户是否为笔记作者。
  - `adminDelete()` 作为管理员治理删除，不做作者校验。
- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
  - `selectUserIdById` 查询 `note.user_id`。
  - `update` 按 `id` 更新标题、正文、课程、更新时间。
  - `deleteById` 按 `id` 删除笔记。

评论链路：

- `backend/src/main/java/org/backend/controller/CommentController.java`
  - `GET /api/note/{noteId}/comments` 公开查询笔记评论。
- `backend/src/main/java/org/backend/controller/UserCommentController.java`
  - `POST /api/user/comments` 登录后发表评论。
- `backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java`
  - `create()` 写入当前登录用户 ID。
  - `adminCommentList()` 后台分页查询评论。
  - `adminDelete()` 后台删除评论，无作者校验。
- `backend/src/main/resources/org/backend/mapper/CommentMapper.xml`
  - `insert` 写入 `note_id`、`user_id`、`content`。
  - `selectByNoteId` 查询笔记评论列表。
  - `deleteById` 按评论 ID 删除。

权限与上下文：

- `backend/src/main/java/org/backend/utils/WebConfig.java`
  - `/api/user/**` 走 `JwtTokenUserInterceptor`。
  - `/api/admin/**` 走 `JwtTokenAdminInterceptor`，排除 `/api/admin/login`。
- `backend/src/main/java/org/backend/interceptor/JwtTokenUserInterceptor.java`
  - 校验 Bearer Token，解析 `userId` 和 `role`，写入 `UserContextHolder`。
- `backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java`
  - 校验 Bearer Token，解析 `userId` 和 `role`，要求 `role == 1`。

## 前端结构

- `frontend/src/api/note.ts`
  - `getNoteEditDetail(id)` 调用 `/user/note/{id}/edit`。
  - `updateNote(id, data)` 调用 `/user/note/{id}`。
  - `deleteNote(id)` 调用 `/user/note/{id}`。
- `frontend/src/views/notes/NoteEditView.vue`
  - 加载编辑回显后再做一层前端校验：`loginUser.userId !== detail.userId` 时提示“只能编辑自己发布的笔记”。
  - 保存时调用 `updateNote()`，成功后回到详情页。
- `frontend/src/views/user/PersonalCenter.vue`
  - 我的笔记列表中触发编辑和删除。
  - 删除前使用 Element Plus 确认框，确认后调用普通用户 `deleteNoteApi(id)` 并刷新个人笔记列表。
- `frontend/src/components/personal/UserNotesPanel.vue`
  - 我的笔记卡片提供“编辑”“删除”按钮。
- `frontend/src/api/comment.ts`
  - 当前只有 `getNoteComments(noteId)` 和 `createComment(data)`，没有普通用户评论删除 API。
- `frontend/src/views/admin/AdminNotesView.vue`
  - 后台笔记列表调用 `adminDeleteNote(row.id)`，删除任意笔记。
- `frontend/src/views/admin/AdminCommentsView.vue`
  - 后台评论列表调用 `adminDeleteComment(row.id)`，删除任意评论。
- `frontend/src/router/index.ts`
  - `/notes/:id/edit` 标记 `requireAuth: true`。
  - `/admin/**` 路由标记 `requireAuth: true` 和 `requireAdmin: true`，属于前端体验守卫，真实权限以后端为准。

## 数据库

当前 Flyway 基线脚本位于 `backend/src/main/resources/db/migration/V1__init_schema.sql`：

- `user.role` 为 `tinyint unsigned`，注释为 `0=普通用户, 1=管理员`。
- `note.user_id` 是笔记作者 ID，外键引用 `user.id`，并有 `idx_note_user_time(user_id, create_time)`。
- `comment.user_id` 是评论用户 ID，外键引用 `user.id`，并有 `idx_comment_user_time(user_id, create_time)`。
- `comment.note_id` 外键引用 `note.id`，`ON DELETE CASCADE`。因此管理员或作者删除笔记时，数据库会级联删除该笔记下的评论。

## 接口

| 场景 | 方法与路径 | 登录要求 | 归属校验 | 当前状态 |
| --- | --- | --- | --- | --- |
| 编辑回显自己的笔记 | `GET /api/user/note/{id}/edit` | 普通登录 | 后端校验当前用户等于笔记作者 | 已实现 |
| 更新自己的笔记 | `PUT /api/user/note/{id}` | 普通登录 | 后端校验当前用户等于笔记作者 | 已实现 |
| 删除自己的笔记 | `DELETE /api/user/note/{id}` | 普通登录 | 后端校验当前用户等于笔记作者 | 已实现 |
| 发表评论 | `POST /api/user/comments` | 普通登录 | 写入当前用户为评论作者 | 已实现 |
| 删除自己的评论 | 未发现对应 `/api/user/**` DELETE 接口 | 不适用 | 不适用 | 未实现 |
| 后台删除笔记 | `DELETE /api/admin/note/{id}` | 管理员登录 | 不校验作者，校验管理员角色 | 已实现 |
| 后台评论列表 | `GET /api/admin/comment` | 管理员登录 | 不涉及作者归属 | 已实现 |
| 后台删除评论 | `DELETE /api/admin/comment/{id}` | 管理员登录 | 不校验评论作者，校验管理员角色 | 已实现 |

## 权限

普通用户权限边界分两层：

1. `/api/user/**` 必须携带有效普通登录 JWT，`JwtTokenUserInterceptor` 解析 `userId` 和 `role` 并写入当前线程上下文。
2. 对笔记编辑、更新、删除这类对象级操作，`NoteServiceImpl` 读取数据库中的 `note.user_id`，与当前登录 `userId` 做相等比较。

管理员治理例外：

1. `/api/admin/**` 必须携带有效后台 JWT。
2. `JwtTokenAdminInterceptor` 要求 JWT 中 `role == 1`。
3. 管理员删除笔记和评论不再比较内容作者，因此可以治理任意用户内容。

前端路由守卫和页面校验只用于减少误操作，不作为安全边界。真实安全边界在后端拦截器和 Service 层归属校验。

## 运行方式

后端：

```powershell
cd D:\Project\Java\springboot-quickstart\SaaS\backend
.\mvnw.cmd spring-boot:run
```

前端：

```powershell
cd D:\Project\Java\springboot-quickstart\SaaS\frontend
pnpm install
pnpm dev
```

常用校验命令：

```powershell
cd D:\Project\Java\springboot-quickstart\SaaS\backend
.\mvnw.cmd test

cd D:\Project\Java\springboot-quickstart\SaaS\frontend
pnpm type-check
```

## 归属校验时序

```mermaid
sequenceDiagram
    autonumber
    actor Student as 普通用户
    participant FE as Vue 前端
    participant UserApi as /api/user/note
    participant UserJwt as JwtTokenUserInterceptor
    participant NoteSvc as NoteServiceImpl
    participant NoteMapper as NoteMapper
    participant DB as MySQL

    Student->>FE: 点击编辑或删除自己的笔记
    activate FE
    FE->>UserApi: GET /{id}/edit 或 PUT/DELETE /{id}
    activate UserApi
    UserApi->>UserJwt: 校验 Bearer Token
    activate UserJwt
    UserJwt-->>UserApi: 写入 UserContextHolder(userId, role)
    deactivate UserJwt
    UserApi->>NoteSvc: editDetail/update/delete(id)
    activate NoteSvc
    NoteSvc->>NoteMapper: selectUserIdById(id)
    activate NoteMapper
    NoteMapper->>DB: SELECT user_id FROM note WHERE id = ?
    activate DB
    DB-->>NoteMapper: noteAuthorId
    deactivate DB
    NoteMapper-->>NoteSvc: noteAuthorId
    deactivate NoteMapper
    alt 当前用户是作者
        NoteSvc->>NoteMapper: selectById/update/deleteById
        activate NoteMapper
        NoteMapper->>DB: 查询或写入笔记数据
        activate DB
        DB-->>NoteMapper: 执行结果
        deactivate DB
        NoteMapper-->>NoteSvc: 成功
        deactivate NoteMapper
        NoteSvc-->>UserApi: 返回成功
    else 当前用户不是作者
        NoteSvc-->>UserApi: 抛出 BusinessException(无权限编辑/删除该笔记)
    end
    deactivate NoteSvc
    UserApi-->>FE: Result
    deactivate UserApi
    FE-->>Student: 展示成功或错误提示
    deactivate FE
```

## 管理员治理时序

```mermaid
sequenceDiagram
    autonumber
    actor Admin as 管理员
    participant FE as 后台 Vue 页面
    participant AdminApi as /api/admin/**
    participant AdminJwt as JwtTokenAdminInterceptor
    participant Svc as NoteServiceImpl / CommentServiceImpl
    participant Mapper as NoteMapper / CommentMapper
    participant DB as MySQL

    Admin->>FE: 点击删除笔记或评论
    activate FE
    FE->>AdminApi: DELETE /admin/note/{id} 或 /admin/comment/{id}
    activate AdminApi
    AdminApi->>AdminJwt: 校验后台 Bearer Token
    activate AdminJwt
    alt role == 1
        AdminJwt-->>AdminApi: 放行并写入 UserContextHolder
        deactivate AdminJwt
        AdminApi->>Svc: adminDelete(id)
        activate Svc
        Svc->>Mapper: 校验存在并 deleteById(id)
        activate Mapper
        Mapper->>DB: DELETE FROM note/comment WHERE id = ?
        activate DB
        DB-->>Mapper: affectedRows
        deactivate DB
        Mapper-->>Svc: 删除结果
        deactivate Mapper
        Svc-->>AdminApi: 返回成功
        deactivate Svc
        AdminApi-->>FE: Result.success()
        deactivate AdminApi
        FE-->>Admin: 刷新列表并提示删除成功
    else role != 1 或 Token 无效
        AdminJwt-->>FE: 401/403
        deactivate AdminJwt
        deactivate AdminApi
        FE-->>Admin: 清理登录态或提示无权限
    end
    deactivate FE
```

## 相关文件

- `backend/src/main/java/org/backend/controller/UserNoteController.java`
- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
- `backend/src/main/java/org/backend/mapper/NoteMapper.java`
- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
- `backend/src/main/java/org/backend/controller/CommentController.java`
- `backend/src/main/java/org/backend/controller/UserCommentController.java`
- `backend/src/main/java/org/backend/service/CommentService.java`
- `backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java`
- `backend/src/main/java/org/backend/mapper/CommentMapper.java`
- `backend/src/main/resources/org/backend/mapper/CommentMapper.xml`
- `backend/src/main/java/org/backend/controller/admin/AdminNoteController.java`
- `backend/src/main/java/org/backend/controller/admin/AdminCommentController.java`
- `backend/src/main/java/org/backend/interceptor/JwtTokenUserInterceptor.java`
- `backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java`
- `backend/src/main/java/org/backend/utils/WebConfig.java`
- `backend/src/main/resources/db/migration/V1__init_schema.sql`
- `frontend/src/api/note.ts`
- `frontend/src/api/comment.ts`
- `frontend/src/api/admin.ts`
- `frontend/src/views/notes/NoteEditView.vue`
- `frontend/src/views/user/PersonalCenter.vue`
- `frontend/src/components/personal/UserNotesPanel.vue`
- `frontend/src/views/admin/AdminNotesView.vue`
- `frontend/src/views/admin/AdminCommentsView.vue`
- `frontend/src/router/index.ts`

## 当前限制

- 普通用户评论作者删除未实现。当前只有管理员后台评论删除能力。
- 后台删除笔记和评论没有二次审计字段，也没有软删除，删除后依赖数据库物理删除和级联规则。
- 管理员删除笔记时，`comment.note_id` 的 `ON DELETE CASCADE` 会级联删除评论；业务层没有逐条评论删除记录。
- 普通用户笔记编辑页有前端作者提示校验，但这只是 UX 辅助；越权请求的最终拒绝依赖后端 Service 层。
- `NoteMapper.update` 和 `deleteById` SQL 本身只按 `id` 更新或删除，作者归属条件不在 SQL 中，而是在 Service 层先查作者再判断。
- 当前未扫描到针对“非作者编辑/删除笔记”“普通用户删除评论”的自动化测试用例。

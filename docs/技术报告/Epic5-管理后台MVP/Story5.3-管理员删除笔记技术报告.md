# Story 5.3 管理员删除笔记技术报告

## 用户视角实现流程概述

管理员进入 `/admin/notes` 后，页面加载课程筛选项和笔记列表。管理员可以按课程或作者用户名筛选笔记，列表展示标题、课程、作者、浏览量和发布时间。确认某条笔记违规后，管理员点击删除并通过确认弹窗，系统调用后台删除接口，成功后提示并刷新列表。

## 后端结构

- `backend/src/main/java/org/backend/controller/admin/AdminNoteController.java` 提供 `DELETE /api/admin/note/{id}`。
- `AdminNoteController.delete()` 调用 `NoteService.adminDelete(id)`，不在 Controller 中直接写删除 SQL。
- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java` 中 `adminDelete()` 校验笔记 id 为正数，再通过 `NoteMapper.selectUserIdById(id)` 判断笔记存在。
- 笔记存在时，`NoteServiceImpl.adminDelete()` 调用 `NoteMapper.deleteById(id)` 删除笔记。
- 删除笔记方法使用事务，并通过 `@Caching` 清理笔记列表、搜索、评论、后台统计、个人中心统计和后台评论相关缓存。
- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml` 提供 `selectUserIdById` 和 `deleteById`。

## 前端结构

- `frontend/src/views/admin/AdminNotesView.vue` 是后台笔记管理页。
- 页面挂载时先调用 `listCourse()` 加载课程下拉项，再调用 `adminListNote()` 加载笔记列表。
- `frontend/src/api/admin.ts` 中 `adminListNote()` 当前复用公开笔记列表接口 `GET /note`，支持 `page`、`pageSize`、`courseId`、`username`。
- `frontend/src/api/admin.ts` 中 `adminDeleteNote(id)` 调用 `DELETE /admin/note/{id}`。
- `AdminNotesView.vue` 使用 Element Plus 表格展示笔记数据，使用分页组件切换页码和页大小。
- 删除前使用 `ElMessageBox.confirm()` 二次确认，删除成功后使用 `ElMessage.success()` 提示并重新加载列表。

## 数据库

- 笔记数据存储在 `note` 表。
- 后台列表查询复用 `NoteMapper.list`，联表读取 `note`、`course`、`user`，返回课程名和作者用户名。
- 管理员删除执行 `delete from note where id = #{id}`。
- `comment` 表通过外键 `fk_comment_note` 设置 `ON DELETE CASCADE`，删除笔记时关联评论由数据库级联删除。
- `note.user_id` 在管理员删除中只用于判断笔记存在，不做作者归属限制。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/note` | 后台笔记列表页复用的公开分页列表接口，支持课程和作者筛选 |
| `DELETE` | `/api/admin/note/{id}` | 管理员删除任意笔记 |
| `GET` | `/api/course` | 后台笔记列表页复用的公开课程列表接口，用于课程筛选下拉 |

`DELETE /api/admin/note/{id}` 成功返回 `Result.success()`，当前不返回额外业务数据。

## 权限

- 笔记列表 `GET /api/note` 是公开接口，匿名、学生和管理员都可访问。
- 课程列表 `GET /api/course` 是公开接口，匿名、学生和管理员都可访问。
- 删除笔记 `DELETE /api/admin/note/{id}` 位于 `/api/admin/**`，由 `JwtTokenAdminInterceptor` 强制保护。
- 管理员删除笔记不校验作者归属，权限边界是后台管理员角色。
- 前端 `/admin/notes` 通过后台路由守卫限制进入，但安全边界仍以后端 `DELETE /api/admin/note/{id}` 为准。

## 运行方式

- 后端启动并连接 MySQL 后，确保 `note`、`course`、`user`、`comment` 表存在。
- 前端启动后，用管理员账号登录 `/admin/login`，进入 `/admin/notes`。
- 筛选列表会请求 `/api/course` 和 `/api/note`，删除操作会请求 `/api/admin/note/{id}`。
- 删除接口成功后，前端重新调用列表接口刷新表格。

## 简化时序图

```mermaid
sequenceDiagram
    actor Admin as 管理员
    participant NotesView as AdminNotesView
    participant AdminApi as admin.ts
    participant Request as request.ts
    participant Interceptor as JwtTokenAdminInterceptor
    participant Controller as AdminNoteController
    participant Service as NoteServiceImpl
    participant Mapper as NoteMapper.xml
    participant DB as MySQL

    Admin->>NotesView: 在 /admin/notes 点击删除
    activate NotesView
    NotesView->>NotesView: 弹出确认框
    NotesView->>AdminApi: adminDeleteNote(noteId)
    activate AdminApi
    AdminApi->>Request: DELETE /admin/note/{id}
    activate Request
    Request->>Request: 写入 adminUser Bearer Token
    Request->>Interceptor: DELETE /api/admin/note/{id}
    activate Interceptor
    Interceptor->>Interceptor: 校验后台 JWT 和 role=1
    Interceptor->>Controller: 放行请求
    activate Controller
    Controller->>Service: adminDelete(id)
    activate Service
    Service->>Mapper: selectUserIdById(id)
    activate Mapper
    Mapper->>DB: 查询 note.user_id
    activate DB
    DB-->>Mapper: user_id 或空
    deactivate DB
    Mapper-->>Service: 查询结果
    Service->>Mapper: deleteById(id)
    Mapper->>DB: delete from note where id = ?
    activate DB
    DB-->>Mapper: affectedRows
    deactivate DB
    deactivate Mapper
    Service->>Service: 清理相关缓存
    Service-->>Controller: 删除完成
    deactivate Service
    Controller-->>Request: Result.success()
    deactivate Controller
    Interceptor-->>Request: 响应完成
    deactivate Interceptor
    Request-->>AdminApi: void
    deactivate Request
    AdminApi-->>NotesView: 删除成功
    deactivate AdminApi
    NotesView->>AdminApi: adminListNote(query)
    activate AdminApi
    AdminApi-->>NotesView: 刷新后的分页列表
    deactivate AdminApi
    NotesView-->>Admin: 展示成功提示和新列表
    deactivate NotesView
```

## 关键依据

- `backend/src/main/java/org/backend/controller/admin/AdminNoteController.java`
- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
- `frontend/src/views/admin/AdminNotesView.vue`
- `frontend/src/api/admin.ts`
- `frontend/src/api/course.ts`
- `frontend/src/utils/request.ts`
- `docs/references/api-contracts.md`
- `docs/references/permissions-matrix.md`

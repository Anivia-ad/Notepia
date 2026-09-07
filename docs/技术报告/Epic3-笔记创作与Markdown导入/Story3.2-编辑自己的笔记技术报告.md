# Story 3.2 编辑自己的笔记技术报告

## 用户视角实现流程概述

用户在个人中心点击自己笔记卡片上的“编辑”，进入 `/notes/{id}/edit`。编辑页先读取后端编辑回显接口，把标题、课程和 Markdown 正文填回表单。用户修改后点击保存，后端再次校验当前登录用户是否为作者，成功后更新笔记并跳回详情页。

## 后端结构

- 控制器：`backend/src/main/java/org/backend/controller/UserNoteController.java`
  - `GET /api/user/note/{id}/edit` 对应 `editDetail()`，用于编辑回显。
  - `PUT /api/user/note/{id}` 对应 `update()`，用于保存修改。
- 请求 DTO：`backend/src/main/java/org/backend/dto/NoteUpdateRequest.java`
  - 字段与发布一致：`title`、`content`、`courseId`。
  - 标题最长 200 字符，正文不能为空，课程 ID 必须为正数。
- 服务层：`backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
  - `editDetail(id)` 校验 id，读取当前用户，调用 `noteMapper.selectById(id)`，然后比较 `noteDetail.userId`。
  - `update(id, request)` 校验 id，读取当前用户，调用 `noteMapper.selectUserIdById(id)` 校验笔记存在和作者归属。
  - 更新前通过 `courseMapper.countById(courseId)` 校验课程存在。
  - 保存时只更新标题、正文、课程和 `updateTime`，不修改作者、浏览量和创建时间。
  - `update()` 使用事务并清理笔记列表、搜索、后台统计、个人统计、个人笔记、合集和后台评论相关缓存。
- Mapper：`NoteMapper.update()` 在 XML 中执行 `update note set title, content, course_id, update_time where id = #{id}`。

## 前端结构

- 页面：`frontend/src/views/notes/NoteEditView.vue`
  - 路由参数解析为笔记 ID，非法 ID 显示“笔记不存在”。
  - `loadCourses()` 调用课程接口加载课程下拉框。
  - `loadNote()` 调用 `getNoteEditDetail(id)` 获取编辑回显。
  - 页面还用 `getLoginUser()` 做一次作者体验校验；后端 Service 仍是强制校验层。
  - `handleSubmit()` 调用 `updateNote(id, data)`，成功后跳转 `/notes/{id}`。
- API：`frontend/src/api/note.ts`
  - `getNoteEditDetail(id)` 调用 `GET /user/note/{id}/edit`。
  - `updateNote(id, data)` 调用 `PUT /user/note/{id}`。
- 入口：`frontend/src/views/user/PersonalCenter.vue` 与 `frontend/src/components/personal/UserNotesPanel.vue`
  - 我的笔记卡片发出 `edit-note` 事件。
  - `PersonalCenter.editNote(id)` 跳转 `/notes/{id}/edit`。
- 路由：`frontend/src/router/index.ts`
  - `/notes/:id/edit` 指向 `NoteEditView.vue`，并设置 `meta.requireAuth = true`。

## 数据库

- 更新目标表：`note`。
- 更新字段：`title`、`content`、`course_id`、`update_time`。
- 不更新字段：`user_id`、`view_count`、`create_time`。
- 作者归属查询使用 `select user_id from note where id = #{id}`。
- 详情回显使用 `note` 联表 `course` 和 `user`，返回课程名、作者名、正文和时间字段。

## 接口

- `GET /api/user/note/{id}/edit`
  - 成功响应：`Result.success(NoteDetailVO)`。
  - 不递增浏览量。
  - 笔记不存在返回“笔记不存在”；非作者返回“无权限编辑该笔记”。
- `PUT /api/user/note/{id}`
  - 请求体：`{ "title": string, "content": string, "courseId": number }`
  - 成功响应：`Result.success()`。
  - 笔记不存在返回“笔记不存在”；非作者返回“无权限编辑该笔记”；课程不存在返回“课程不存在”。

## 权限

- 两个接口均位于 `/api/user/note/**`，由 `JwtTokenUserInterceptor` 要求登录。
- 编辑回显和编辑保存都在 Service 层校验作者归属。
- 前端编辑页的作者判断只用于提前展示错误，不能替代后端校验。

## 运行方式

- 后端启动后访问 `GET /api/user/note/{id}/edit` 和 `PUT /api/user/note/{id}` 需要携带有效学生或管理员 JWT。
- 前端通过 `/user/personal-center` 进入“我的笔记”，点击“编辑”进入 `/notes/{id}/edit`。
- Vite 开发模式仍通过 `/api` 代理访问后端 `8080`。

## 简化时序图

```mermaid
sequenceDiagram
    actor User as 登录用户
    participant Center as PersonalCenter/UserNotesPanel
    participant Page as NoteEditView
    participant Api as frontend/src/api/note.ts
    participant Controller as UserNoteController
    participant Service as NoteServiceImpl
    participant NoteMapper as NoteMapper.xml
    participant CourseMapper as CourseMapper
    participant DB as MySQL

    User->>Center: 点击我的笔记「编辑」
    activate Center
    Center->>Page: router.push(/notes/:id/edit)
    deactivate Center
    activate Page
    Page->>Api: getNoteEditDetail(id)
    activate Api
    Api->>Controller: GET /api/user/note/{id}/edit
    activate Controller
    Controller->>Service: editDetail(id)
    activate Service
    Service->>NoteMapper: selectById(id)
    activate NoteMapper
    NoteMapper->>DB: 查询笔记详情联表数据
    activate DB
    DB-->>NoteMapper: NoteDetailVO
    deactivate DB
    NoteMapper-->>Service: detail
    deactivate NoteMapper
    Service->>Service: 比较当前 userId 与 note.userId
    Service-->>Controller: NoteDetailVO
    deactivate Service
    Controller-->>Api: Result.success(detail)
    deactivate Controller
    Api-->>Page: 回显数据
    deactivate Api
    User->>Page: 修改并点击保存
    Page->>Api: updateNote(id, data)
    activate Api
    Api->>Controller: PUT /api/user/note/{id}
    activate Controller
    Controller->>Service: update(id, request)
    activate Service
    Service->>NoteMapper: selectUserIdById(id)
    activate NoteMapper
    NoteMapper->>DB: select user_id from note where id = ?
    activate DB
    DB-->>NoteMapper: authorId
    deactivate DB
    NoteMapper-->>Service: authorId
    deactivate NoteMapper
    Service->>CourseMapper: countById(courseId)
    activate CourseMapper
    CourseMapper->>DB: 查询课程是否存在
    activate DB
    DB-->>CourseMapper: count
    deactivate DB
    CourseMapper-->>Service: count
    deactivate CourseMapper
    Service->>NoteMapper: update(note)
    activate NoteMapper
    NoteMapper->>DB: update note set ...
    activate DB
    DB-->>NoteMapper: affectedRows
    deactivate DB
    NoteMapper-->>Service: affectedRows
    deactivate NoteMapper
    Service-->>Controller: void
    deactivate Service
    Controller-->>Api: Result.success()
    deactivate Controller
    Api-->>Page: 保存成功
    deactivate Api
    Page->>Page: 跳转 /notes/{id}
    deactivate Page
```

## 关键依据

- `UserNoteController.editDetail()`、`UserNoteController.update()`
- `NoteServiceImpl.editDetail()`、`NoteServiceImpl.update()`
- `NoteUpdateRequest`
- `NoteMapper.selectById()`、`selectUserIdById()`、`update()`
- `NoteEditView.vue`
- `PersonalCenter.vue`
- `frontend/src/api/note.ts`
- `frontend/src/router/index.ts`

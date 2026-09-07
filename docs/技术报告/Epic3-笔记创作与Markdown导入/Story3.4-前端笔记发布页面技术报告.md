# Story 3.4 前端笔记发布页面技术报告

## 用户视角实现流程概述

用户登录后可以进入 `/note/publish`。页面提供标题输入、课程选择、Markdown 编辑器、Markdown 文件导入区、草稿暂存和取消按钮。用户完成内容后点击“发布笔记”，页面调用发布接口，成功后跳转到新笔记详情页。

## 后端结构

- 本 Story 的重点是前端发布页面，但页面已接入真实后端发布接口。
- 控制器：`UserNoteController.create()` 提供 `POST /api/user/note`。
- 服务层：`NoteServiceImpl.create()` 负责读取当前用户、校验课程、写入 `note` 表并返回新笔记 ID。
- Mapper：`NoteMapper.insert()` 负责插入 Markdown 正文和元数据。

## 前端结构

- 页面：`frontend/src/views/notes/NotePublishView.vue`
  - 使用 `el-form` 承载标题、课程和正文。
  - 使用 `listCourse()` 加载课程选择项。
  - 支持从路由 query 读取 `courseId`，当课程存在时预选。
  - 使用 `MdEditor` 作为 Markdown 编辑器。
  - 使用 `@on-save="saveDraft"` 将草稿保存到本机。
  - `loadDraft()` 在挂载时恢复本机草稿。
  - `handleCancel()` 清理草稿、重置页面状态并 `router.back()`。
  - `handleSubmit()` 做表单校验，调用 `createNote()`，成功后清理草稿并跳转详情。
- 草稿工具：`frontend/src/utils/noteDraft.ts`
  - 发布页调用 `loadNotePublishDraft()`、`saveNotePublishDraft()`、`clearNotePublishDraft()` 等方法。
- Markdown 导入工具：`frontend/src/utils/markdownImport.ts`
  - 发布页复用该工具校验文件名、大小并从文件名生成默认标题。
- API：`frontend/src/api/course.ts` 和 `frontend/src/api/note.ts`
  - 课程下拉框使用 `listCourse()`。
  - 发布提交使用 `createNote()`。
- 路由：`frontend/src/router/index.ts`
  - `/note/publish` 注册到 `NotePublishView.vue`，并设置 `meta.requireAuth = true`。

## 数据库

- 发布页本身不直接访问数据库。
- 提交成功后后端写入 `note` 表。
- 课程下拉框来自 `course` 表的公开课程列表接口。
- 新笔记初始 `view_count = 0`，`create_time` 和 `update_time` 由后端写入。

## 接口

- 页面初始化：
  - `GET /api/course` 获取课程列表。
- 发布提交：
  - `POST /api/user/note` 创建笔记。
- 当前没有独立的“保存草稿到服务器”接口；草稿暂存发生在浏览器本机。

## 权限

- 前端路由 `/note/publish` 设置 `meta.requireAuth = true`，未登录用户会跳转 `/login?redirect=/note/publish`。
- 真实发布接口仍由后端 `/api/user/**` 登录拦截器保护。
- 发布请求不允许前端指定作者，后端从 JWT 上下文读取当前用户。

## 运行方式

- 前端在 `frontend` 目录运行 `pnpm dev`。
- 后端在 `backend` 目录启动 Spring Boot。
- 登录后访问 `/note/publish`，填写并提交即可验证发布页到后端接口的闭环。
- 如果通过课程列表带 `courseId` 进入发布页，发布页会在课程加载后自动预选有效课程。

## 简化时序图

```mermaid
sequenceDiagram
    actor User as 登录用户
    participant Router as Vue Router
    participant Page as NotePublishView
    participant CourseApi as frontend/src/api/course.ts
    participant NoteApi as frontend/src/api/note.ts
    participant Backend as Spring Boot API
    participant DB as MySQL

    User->>Router: 访问 /note/publish
    activate Router
    Router->>Router: 检查 meta.requireAuth
    Router-->>Page: 允许进入发布页
    deactivate Router
    activate Page
    Page->>Page: loadDraft()
    Page->>CourseApi: listCourse()
    activate CourseApi
    CourseApi->>Backend: GET /api/course
    activate Backend
    Backend->>DB: 查询 course
    activate DB
    DB-->>Backend: courses
    deactivate DB
    Backend-->>CourseApi: Result.success(courses)
    deactivate Backend
    CourseApi-->>Page: 课程列表
    deactivate CourseApi
    User->>Page: 输入标题、课程、Markdown 正文
    User->>Page: 点击发布笔记
    Page->>Page: Element Plus 表单校验
    Page->>NoteApi: createNote(data)
    activate NoteApi
    NoteApi->>Backend: POST /api/user/note
    activate Backend
    Backend->>DB: insert note
    activate DB
    DB-->>Backend: new id
    deactivate DB
    Backend-->>NoteApi: Result.success({id})
    deactivate Backend
    NoteApi-->>Page: 新笔记 id
    deactivate NoteApi
    Page->>Page: clearDraft()
    Page-->>Router: push(/notes/{id})
    deactivate Page
```

## 关键依据

- `NotePublishView.vue`
- `frontend/src/router/index.ts`
- `frontend/src/api/course.ts`
- `frontend/src/api/note.ts`
- `frontend/src/utils/noteDraft.ts`
- `frontend/src/utils/markdownImport.ts`
- `UserNoteController.create()`
- `NoteServiceImpl.create()`

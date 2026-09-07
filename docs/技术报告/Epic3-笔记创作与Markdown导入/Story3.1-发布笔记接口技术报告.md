# Story 3.1 发布笔记接口技术报告

## 用户视角实现流程概述

用户登录后进入发布页，填写标题、选择课程并输入 Markdown 正文。点击“发布笔记”后，前端把标题、正文和课程 ID 提交到后端，后端使用当前登录用户作为作者写入 `note` 表。发布成功后页面跳转到新笔记详情页，其他用户可以通过公开详情接口阅读。

## 后端结构

- 控制器：`backend/src/main/java/org/backend/controller/UserNoteController.java`
  - `POST /api/user/note` 对应 `create(@Valid @RequestBody NoteCreateRequest request)`。
  - 控制器只接收请求和返回 `Result<NoteCreateResponse>`，作者身份不从请求体读取。
- 请求 DTO：`backend/src/main/java/org/backend/dto/NoteCreateRequest.java`
  - `title` 使用 `@NotBlank` 和 `@Size(max = 200)`。
  - `content` 使用 `@NotBlank`。
  - `courseId` 使用 `@NotNull` 和 `@Positive`。
- 服务层：`backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
  - `create()` 通过 `UserContextHolder.getUserId()` 读取当前用户。
  - 通过 `CourseMapper.countById(courseId)` 校验课程存在。
  - 构造 `Note`，写入 `title`、`content`、`userId`、`courseId`、`viewCount = 0`、`createTime`、`updateTime`。
  - 使用 `@Transactional` 包裹写入，并通过 `@Caching/@CacheEvict` 清理笔记列表、搜索、后台统计、个人统计、个人笔记和合集缓存。
- Mapper：`backend/src/main/java/org/backend/mapper/NoteMapper.java` 与 `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
  - `insert(Note note)` 使用 `useGeneratedKeys="true"` 回填自增主键。

## 前端结构

- 页面：`frontend/src/views/notes/NotePublishView.vue`
  - 使用 Element Plus 表单校验标题、课程、正文。
  - 使用 `listCourse()` 加载课程下拉框。
  - 使用 `MdEditor` 编辑 Markdown 正文。
  - `handleSubmit()` 调用 `createNote()`，成功后清理草稿并跳转 `/notes/{id}`。
- API：`frontend/src/api/note.ts`
  - `createNote(data)` 调用 `post<NoteCreateResponse, NoteCreateRequest>('/user/note', data)`。
- 类型：`frontend/src/types/note.ts`
  - `NoteCreateRequest` 包含 `title`、`content`、`courseId`。
  - `NoteCreateResponse` 包含新建笔记 `id`。
- 路由：`frontend/src/router/index.ts`
  - `/note/publish` 指向 `NotePublishView.vue`，并设置 `meta.requireAuth = true`。

## 数据库

- 表：`note`
  - `title varchar(200) not null`
  - `content longtext not null`
  - `user_id int unsigned not null`
  - `course_id int unsigned not null`
  - `view_count int unsigned not null default 0`
  - `create_time datetime not null`
  - `update_time datetime not null`
- 外键：
  - `fk_note_user` 指向 `user(id)`，`ON DELETE RESTRICT`。
  - `fk_note_course` 指向 `course(id)`，`ON DELETE RESTRICT`。
- 索引：
  - `idx_note_course_time(course_id, create_time)`
  - `idx_note_user_time(user_id, create_time)`
  - `idx_note_create_time(create_time)`

## 接口

- `POST /api/user/note`
  - 请求体：`{ "title": string, "content": string, "courseId": number }`
  - 成功响应：`Result.success({ "id": number })`
  - 失败场景：未登录返回 `401`；标题、正文、课程 ID 校验失败由全局异常处理返回业务失败；课程不存在返回 `Result.error("课程不存在")`；插入失败返回 `Result.error("发布笔记失败")`。

## 权限

- `/api/user/**` 由 `JwtTokenUserInterceptor` 进行普通用户 JWT 校验，`POST /api/user/note` 必须登录。
- 作者 ID 由后端 `UserContextHolder` 提供，不信任前端传入作者。
- 前端 `/note/publish` 的 `meta.requireAuth` 只提供体验级拦截，真正边界在后端。

## 运行方式

- 后端：在 `backend` 目录运行 Maven Spring Boot 应用，默认接口服务为 `http://localhost:8080`。
- 前端：在 `frontend` 目录使用 `pnpm install` 后运行 `pnpm dev`，Vite 代理把 `/api` 转发到后端。
- 发布链路需要先登录，让前端请求拦截器携带 `Authorization: Bearer <token>`。

## 简化时序图

```mermaid
sequenceDiagram
    actor User as 登录用户
    participant Page as NotePublishView
    participant Api as frontend/src/api/note.ts
    participant Controller as UserNoteController
    participant Service as NoteServiceImpl
    participant CourseMapper as CourseMapper
    participant NoteMapper as NoteMapper.xml
    participant DB as MySQL

    User->>Page: 填写标题、课程、Markdown 正文并点击发布
    activate Page
    Page->>Page: 表单校验 title/content/courseId
    Page->>Api: createNote(data)
    activate Api
    Api->>Controller: POST /api/user/note
    activate Controller
    Controller->>Service: create(request)
    activate Service
    Service->>Service: 从 UserContextHolder 读取 userId
    Service->>CourseMapper: countById(courseId)
    activate CourseMapper
    CourseMapper->>DB: select count(*) from course where id = ?
    activate DB
    DB-->>CourseMapper: 课程数量
    deactivate DB
    CourseMapper-->>Service: count
    deactivate CourseMapper
    Service->>NoteMapper: insert(note)
    activate NoteMapper
    NoteMapper->>DB: insert into note(...)
    activate DB
    DB-->>NoteMapper: generated id
    deactivate DB
    NoteMapper-->>Service: affectedRows + id
    deactivate NoteMapper
    Service-->>Controller: NoteCreateResponse(id)
    deactivate Service
    Controller-->>Api: Result.success(data)
    deactivate Controller
    Api-->>Page: 新笔记 id
    deactivate Api
    Page->>Page: 清理草稿并跳转详情页
    deactivate Page
```

## 关键依据

- `UserNoteController.create()`
- `NoteServiceImpl.create()`
- `NoteCreateRequest`
- `NoteMapper.insert()` 与 `NoteMapper.xml`
- `NotePublishView.vue`
- `frontend/src/api/note.ts`
- `frontend/src/router/index.ts`

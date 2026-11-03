# Story 2.3 笔记详情页与详情接口技术报告

## 模块概述

Story 2.3 覆盖公开笔记详情浏览闭环：前端 `/notes/:id` 页面根据路由参数读取笔记 ID，调用 `GET /api/note/{id}`，后端从 MySQL 联表读取笔记正文、课程和作者信息，并通过统一 `Result<NoteDetailVO>` 返回给前端。前端使用 `md-editor-v3` 的 `MdPreview` 渲染 Markdown 正文，同时展示课程、作者、发布时间和浏览量。

该接口是公开浏览接口，不要求登录。当前详情页还挂载了评论区组件，但评论列表和发布属于 Epic4，不作为本 Story 已实现内容展开。

## 用户视角实现流程概述

用户在笔记列表页点击“查看详情”后进入 `/notes/{id}`。页面先校验路由里的 ID 是否为正整数，然后请求后端详情接口。接口返回标题、正文、课程、作者、时间和浏览量后，页面把 Markdown 正文交给预览组件渲染；如果 ID 非法或笔记不存在，页面展示错误提示。

## 后端结构

- `backend/src/main/java/org/backend/controller/NoteController.java`
  - 类级路径为 `@RequestMapping("/api/note")`。
  - `detail(@PathVariable Integer id)` 处理 `GET /api/note/{id}`。
  - 方法调用 `noteService.detail(id)`，成功时返回 `Result.success(noteDetail)`。

- `backend/src/main/java/org/backend/service/NoteService.java`
  - 定义 `NoteDetailVO detail(Integer id)`。

- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
  - `detail(Integer id)` 使用 `@Transactional(rollbackFor = Exception.class)`。
  - 先通过 `validatePositiveId(id, "笔记不存在")` 校验 ID。
  - 再调用 `noteMapper.incrementViewCount(id)`，影响行数为 0 时抛出 `BusinessException("笔记不存在")`。
  - 最后调用 `noteMapper.selectById(id)` 读取详情，返回 `NoteDetailVO`。

- `backend/src/main/java/org/backend/mapper/NoteMapper.java`
  - `NoteDetailVO selectById(Integer id)`。
  - `int incrementViewCount(Integer id)`。

- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
  - `selectById` 联表查询 `note n`、`course c`、`user u`。
  - 返回字段包含 `id`、`title`、`content`、`course_id`、`course_name`、`user_id`、`username`、`view_count`、`create_time`、`update_time`。

## 前端结构

- `frontend/src/router/index.ts`
  - 注册 `/notes/:id` 路由，组件为 `@/views/notes/NoteDetailView.vue`。
  - 该路由没有 `meta.requireAuth`，属于公开页面。

- `frontend/src/api/note.ts`
  - `getNoteDetail(id: number)` 调用 `get<NoteDetail>`，请求路径模板为 `/note/${id}`。
  - Axios 统一实例 `baseURL` 为 `/api`，因此实际请求路径为 `/api/note/{id}`。

- `frontend/src/types/note.ts`
  - `NoteDetail` 继承 `NoteListItem`，额外包含 `content` 和 `updateTime`。

- `frontend/src/views/notes/NoteDetailView.vue`
  - 通过 `route.params.id` 解析 `noteId`。
  - `onMounted()` 调用 `loadNote()`。
  - `loadNote()` 调用 `getNoteDetail(noteId.value)`。
  - 使用 `loading` 控制骨架屏，使用 `errorMessage` 展示错误态。
  - 使用 `MdPreview` 渲染 `normalizedContent`。
  - 展示 `note.courseName`、`note.title`、`note.username`、`note.createTime` 和 `note.viewCount`。
  - `normalizeMarkdownContent()` 会统一换行并处理演示数据中较深的共享缩进。

## 数据库

详情接口主要读取 `note` 表，并关联 `course` 和 `user`：

| 表 | 字段 | 用途 |
| --- | --- | --- |
| `note` | `id` | 路径参数查询主键 |
| `note` | `title` | 详情页标题 |
| `note` | `content` | Markdown 正文 |
| `note` | `user_id` | 关联作者 |
| `note` | `course_id` | 关联课程 |
| `note` | `view_count` | 浏览量展示 |
| `note` | `create_time`、`update_time` | 创建和更新时间 |
| `course` | `name` | `courseName` |
| `user` | `username` | 作者名 |

`note` 表在 `V1__init_schema.sql` 中定义，`content` 类型为 `longtext`，`view_count` 类型为 `int unsigned not null default '0'`。`note.course_id` 外键指向 `course.id`，`note.user_id` 外键指向 `user.id`。

## 接口

### GET /api/note/{id}

访问级别：公开访问。

请求参数：

| 参数 | 位置 | 类型 | 说明 |
| --- | --- | --- | --- |
| `id` | path | number | 笔记 ID，后端要求为正整数 |

成功响应：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "id": 41,
    "title": "Markdown 渲染能力完整演示",
    "content": "# Markdown 渲染能力完整演示",
    "courseId": 23,
    "courseName": "Web 前端开发",
    "userId": 4,
    "username": "demo_student_01",
    "viewCount": 53,
    "createTime": "2026-04-02T20:10:00",
    "updateTime": "2026-04-02T20:10:00"
  }
}
```

失败事实：

- `id` 为 `null` 或小于 1 时，Service 抛出 `BusinessException("笔记不存在")`。
- `incrementViewCount(id)` 影响行数为 0 时，说明笔记不存在，抛出 `BusinessException("笔记不存在")`。
- 全局异常处理会把业务异常转换为统一失败响应。

## 权限

- 后端 `WebConfig` 只拦截 `/api/user/**` 和 `/api/admin/**`。
- `GET /api/note/{id}` 位于 `/api/note/**`，不经过用户或管理员 JWT 拦截器。
- 前端 `/notes/:id` 路由没有 `requireAuth` 或 `requireAdmin`。
- 请求拦截器在本地存在 token 时可能附带 `Authorization`，但该接口不依赖登录态。

## 运行方式

后端：

```powershell
cd D:\Project\Java\springboot-quickstart\SaaS\backend
$env:DB_USER = "你的数据库用户名"
$env:DB_PASSWORD = "你的数据库密码"
.\mvnw.cmd spring-boot:run
```

前端：

```powershell
cd D:\Project\Java\springboot-quickstart\SaaS\frontend
pnpm install
pnpm dev
```

Vite 默认运行在 `http://localhost:5173`，`frontend/vite.config.ts` 将 `/api` 代理到 `http://localhost:8080`。浏览器访问 `http://localhost:5173/notes/41` 时，前端会请求 `/api/note/41`。

## Mermaid SequenceDiagram

```mermaid
sequenceDiagram
    autonumber
    actor Visitor as 访客/学生/管理员
    participant View as NoteDetailView.vue
    participant Api as frontend/src/api/note.ts
    participant Axios as utils/request.ts
    participant Controller as NoteController
    participant Service as NoteServiceImpl
    participant Mapper as NoteMapper
    participant DB as MySQL note/course/user

    Visitor->>View: 打开 /notes/{id}
    activate View
    View->>View: 解析 route.params.id
    alt id 非正整数
        View->>View: 设置 errorMessage = 笔记不存在
    else id 合法
        View->>Api: getNoteDetail(id)
        activate Api
        Api->>Axios: get<NoteDetail>('/note/{id}')
        activate Axios
        Axios->>Controller: GET /api/note/{id}
        activate Controller
        Controller->>Service: detail(id)
        activate Service
        Service->>Service: validatePositiveId(id)
        Service->>Mapper: incrementViewCount(id)
        activate Mapper
        Mapper->>DB: update note set view_count = view_count + 1 where id = ?
        activate DB
        DB-->>Mapper: affectedRows
        deactivate DB
        Mapper-->>Service: affectedRows
        deactivate Mapper
        alt affectedRows == 0
            Service-->>Controller: 抛出 BusinessException
        else affectedRows == 1
            Service->>Mapper: selectById(id)
            activate Mapper
            Mapper->>DB: join note/course/user 查询详情
            activate DB
            DB-->>Mapper: NoteDetailVO 字段
            deactivate DB
            Mapper-->>Service: NoteDetailVO
            deactivate Mapper
            Service-->>Controller: NoteDetailVO
        end
        deactivate Service
        Controller-->>Axios: Result.success 或失败响应
        deactivate Controller
        Axios-->>Api: NoteDetail
        deactivate Axios
        Api-->>View: NoteDetail
        deactivate Api
        View->>View: MdPreview 渲染 Markdown 正文
    end
    deactivate View
```

## 相关文件

- `backend/src/main/java/org/backend/controller/NoteController.java`
- `backend/src/main/java/org/backend/service/NoteService.java`
- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
- `backend/src/main/java/org/backend/mapper/NoteMapper.java`
- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
- `backend/src/main/java/org/backend/vo/NoteDetailVO.java`
- `backend/src/main/java/org/backend/entity/Result.java`
- `backend/src/main/java/org/backend/exception/BusinessException.java`
- `backend/src/main/java/org/backend/utils/WebConfig.java`
- `backend/src/main/resources/db/migration/V1__init_schema.sql`
- `frontend/src/views/notes/NoteDetailView.vue`
- `frontend/src/api/note.ts`
- `frontend/src/types/note.ts`
- `frontend/src/utils/request.ts`
- `frontend/src/router/index.ts`
- `frontend/vite.config.ts`

## 当前限制

- 详情接口没有独立缓存，因为读取详情会递增浏览量。
- 当前浏览量递增发生在详情读取前，重复刷新详情页会重复增加浏览量。
- 不存在笔记时返回业务失败，不返回空成功详情。
- `NoteDetailView.vue` 展示 `createTime`，未单独展示 `updateTime`。
- 本报告只记录已实现的详情接口和详情页事实，不把 AI 问答、总结或思维导图写作已实现能力。

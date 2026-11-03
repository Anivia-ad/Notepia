# Story 2.2 笔记列表接口与分页技术报告

## 模块概述

Story 2.2 的代码目标是打通公开笔记列表浏览闭环：匿名访客、学生和管理员都可以通过前端 `/notes` 页面访问笔记广场，前端调用 `GET /api/note` 获取分页后的笔记列表，后端按课程和作者用户名等条件从 MySQL 联表查询 `note`、`course`、`user`，并返回统一 `Result<PageResult<NoteListItemVO>>`。

当前实现已经覆盖：

- 后端公开接口：`GET /api/note`
- 后端分页：PageHelper + MyBatis XML
- 后端缓存：Spring Cache + Redis，缓存名为 `note:list`
- 前端页面：`frontend/src/views/notes/NoteListView.vue`
- 前端请求封装：`frontend/src/api/note.ts`
- 前端路由：`/notes`
- 课程入口跳转：课程页可携带 `courseId` 进入 `/notes?courseId=...`

该列表接口只返回列表展示字段，不返回 Markdown 正文 `content`。完整正文由后续详情接口 `GET /api/note/{id}` 承担。

## 用户视角实现流程概述

用户进入 `/notes` 后，页面从 URL query 读取页码、每页数量和课程筛选条件，然后请求后端分页列表。后端按条件查询笔记、课程和作者信息，返回总数和当前页数据。用户可以切换分页，也可以从课程页带着 `courseId` 进入列表，点击“查看详情”后跳转到对应笔记详情页。

## 代码事实

### 后端事实

- `NoteController` 使用 `@RequestMapping("/api/note")` 暴露笔记公开接口。
- `NoteController.list(NotePageQueryParam queryParam)` 处理 `GET /api/note`。
- `NotePageQueryParam` 默认 `page = 1`、`pageSize = 10`，并支持 `courseId`、`username`。
- `NoteServiceImpl.list()` 会先规范化分页参数：
  - `page == null || page < 1` 时归一为 `1`
  - `pageSize == null || pageSize < 1` 时归一为 `10`
  - `pageSize` 最大限制为 `50`
  - `username` 使用 `StrUtil.trim()` 去除首尾空白
- `NoteServiceImpl.list()` 不直接执行 Mapper，而是委托 `NoteCacheService.list()`，避免同类自调用导致 `@Cacheable` 不经过 Spring AOP 代理。
- `NoteCacheService.list()` 使用 `PageHelper.startPage(page, pageSize)` 开启分页。
- `NoteMapper.list(courseId, username)` 在 XML 中联表查询 `note`、`course`、`user`。
- 返回对象为 `PageResult<NoteListItemVO>`，字段为 `total` 和 `rows`。
- `NoteListItemVO` 包含 `id`、`title`、`courseId`、`courseName`、`userId`、`username`、`viewCount`、`createTime`，不包含 `content`。

### 前端事实

- `frontend/src/router/index.ts` 注册 `/notes` 路由，组件为 `NoteListView.vue`，没有 `meta.requireAuth`，因此前端也按公开浏览页处理。
- `frontend/src/api/note.ts` 中 `listNote(params)` 调用 `get<PageResult<NoteListItem>>('/note', { params })`。
- `frontend/src/utils/request.ts` 的 Axios `baseURL` 是 `/api`，所以前端实际请求路径为 `/api/note`。
- `NoteListView.vue` 从路由 query 中读取：
  - `page`
  - `pageSize`
  - `courseId`
- `NoteListView.vue` 对分页 query 做正整数解析，非法页码回退到默认值。
- 页面加载和 `route.fullPath` 变化都会触发 `loadNotes()` 重新请求列表。
- Element Plus `el-pagination` 负责页码和每页条数切换，页大小选项为 `[5, 10, 20, 50]`。
- 点击列表项的“查看详情”按钮会跳转到 `/notes/{note.id}`。

## 后端结构

### Controller

文件：`backend/src/main/java/org/backend/controller/NoteController.java`

核心方法：

```java
@GetMapping
public Result list(NotePageQueryParam queryParam) {
    log.info("分页查询笔记列表：{}", queryParam);

    PageResult<NoteListItemVO> pageResult = noteService.list(queryParam);
    return Result.success(pageResult);
}
```

职责：

- 接收 HTTP 查询参数。
- 交给 `NoteService` 查询。
- 使用统一 `Result.success(pageResult)` 返回。

### DTO

文件：`backend/src/main/java/org/backend/dto/NotePageQueryParam.java`

字段：

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `page` | `Integer` | `1` | 当前页码 |
| `pageSize` | `Integer` | `10` | 每页条数 |
| `courseId` | `Integer` | `null` | 可选课程筛选 |
| `username` | `String` | `null` | 可选作者用户名模糊筛选 |

### Service

文件：`backend/src/main/java/org/backend/service/NoteService.java`

```java
PageResult<NoteListItemVO> list(NotePageQueryParam queryParam);
```

文件：`backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`

职责：

- 规范化分页参数。
- 限制 `pageSize <= 50`。
- 规范化 `username`。
- 委托 `NoteCacheService` 执行带缓存查询。

### Cache Service

文件：`backend/src/main/java/org/backend/service/impl/NoteCacheService.java`

`NoteCacheService.list()` 是实际分页查询入口：

```java
@Cacheable(
        cacheNames = "note:list",
        key = "'page:' + #page + ':pageSize:' + #pageSize + ':courseId:' + (#courseId == null ? 'all' : #courseId) + ':username:' + (#username == null ? '' : #username)"
)
public PageResult<NoteListItemVO> list(Integer courseId, String username, int page, int pageSize) {
    PageHelper.startPage(page, pageSize);

    List<NoteListItemVO> noteList = noteMapper.list(courseId, username);

    Page<NoteListItemVO> p = (Page<NoteListItemVO>) noteList;
    return new PageResult<>(p.getTotal(), p.getResult());
}
```

缓存键由规范化后的 `page`、`pageSize`、`courseId`、`username` 组成，避免等价请求生成不同缓存键。

### Mapper

文件：`backend/src/main/java/org/backend/mapper/NoteMapper.java`

```java
List<NoteListItemVO> list(@Param("courseId") Integer courseId,
                          @Param("username") String username);
```

文件：`backend/src/main/resources/org/backend/mapper/NoteMapper.xml`

SQL 事实：

- 主表：`note n`
- 关联课程：`join course c on n.course_id = c.id`
- 关联作者：`join user u on n.user_id = u.id`
- 可选筛选：
  - `n.course_id = #{courseId}`
  - `u.username like concat('%', #{username}, '%')`
- 排序：`order by n.create_time desc, n.id desc`
- 不查询 `n.content`

## 前端结构

### 路由

文件：`frontend/src/router/index.ts`

```ts
{
  path: '/notes',
  name: 'notes',
  component: () => import('@/views/notes/NoteListView.vue'),
}
```

该路由没有登录守卫，符合公开浏览边界。

### API 封装

文件：`frontend/src/api/note.ts`

```ts
export interface ListNoteParams {
  page?: number
  pageSize?: number
  courseId?: number
}

export const listNote = (params: ListNoteParams) =>
  get<PageResult<NoteListItem>>('/note', { params })
```

注意：后端 `NotePageQueryParam` 支持 `username`，但当前前端列表页 `ListNoteParams` 尚未暴露 `username` 参数。

### 页面组件

文件：`frontend/src/views/notes/NoteListView.vue`

页面状态：

- `notes`
- `loading`
- `errorMessage`
- `total`
- `page`
- `pageSize`
- `courseId`

关键流程：

1. `syncStateFromRoute()` 从 query 读取分页和课程筛选。
2. `loadNotes()` 调用 `listNote({ page, pageSize, courseId })`。
3. 成功时写入 `notes` 和 `total`。
4. 失败时清空列表并显示错误提示。
5. `el-pagination` 切换页码或页大小时调用 `router.push()` 更新 query。
6. `watch(route.fullPath)` 监听 URL 变化并重新加载数据。

## 数据库

当前数据库使用 MySQL，schema 名为 `notes`。

`note` 表与本 Story 相关字段：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | `INT UNSIGNED` | 笔记主键 |
| `title` | `VARCHAR(200)` | 笔记标题 |
| `content` | `LONGTEXT` | Markdown 正文，列表接口不返回 |
| `user_id` | `INT UNSIGNED` | 作者 ID |
| `course_id` | `INT UNSIGNED` | 课程 ID |
| `view_count` | `INT UNSIGNED` | 浏览量 |
| `create_time` | `DATETIME` | 创建时间 |
| `update_time` | `DATETIME` | 更新时间 |

相关索引：

- `idx_note_course_time(course_id, create_time)`
- `idx_note_user_time(user_id, create_time)`
- `idx_note_create_time(create_time)`

相关外键：

- `fk_note_course`：`note.course_id -> course.id`
- `fk_note_user`：`note.user_id -> user.id`

列表 SQL 使用 `note`、`course`、`user` 三表联查，返回列表展示所需字段。

## 接口

### GET /api/note

访问级别：公开访问。

请求参数：

| 参数 | 类型 | 必填 | 默认/处理 | 说明 |
| --- | --- | --- | --- | --- |
| `page` | number | 否 | 后端默认并规范化为 `1` | 页码，小于 1 时按 1 处理 |
| `pageSize` | number | 否 | 后端默认并规范化为 `10` | 每页条数，小于 1 时按 10，最大 50 |
| `courseId` | number | 否 | `null` | 按课程筛选 |
| `username` | string | 否 | trim 后使用 | 按作者用户名模糊筛选，当前前端列表页未接入 |

响应结构：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "total": 41,
    "rows": [
      {
        "id": 41,
        "title": "Markdown 渲染能力完整演示",
        "courseId": 23,
        "courseName": "Web 前端开发",
        "userId": 4,
        "username": "demo_student_01",
        "viewCount": 52,
        "createTime": "2026-04-02T20:10:00"
      }
    ]
  }
}
```

失败响应仍使用统一 `Result` 包装；该接口本身目前没有显式业务校验异常，主要失败来源是数据库、Redis、运行环境或全局异常处理。

## 权限

`GET /api/note` 是公开浏览接口。

后端 `WebConfig` 只注册了两类拦截器：

- `/api/admin/**` 命中 `JwtTokenAdminInterceptor`
- `/api/user/**` 命中 `JwtTokenUserInterceptor`

`/api/note/**` 不在登录拦截范围内，因此匿名访客、学生和管理员都可以访问笔记列表。

前端 `/notes` 路由没有 `meta.requireAuth`，只承担公开浏览体验，不负责强制鉴权。

## 缓存

当前后端已启用 Spring Cache + Redis。

配置事实：

- `RedisCacheConfig` 使用 `@EnableCaching`。
- `CacheManager` 基于 `RedisCacheManager`。
- 缓存 TTL 为 5 分钟。
- key 使用字符串序列化。
- value 使用 JSON 序列化。
- 禁止缓存 null。
- `application.yml` 中 `spring.cache.type = redis`，并配置了 `notepia:cache:` 前缀。

笔记列表缓存：

- 缓存名：`note:list`
- 缓存 key：

```text
page:{page}:pageSize:{pageSize}:courseId:{courseId|all}:username:{username}
```

失效路径：

- 创建笔记：`NoteServiceImpl.create()` 清理 `note:list`
- 编辑笔记：`NoteServiceImpl.update()` 清理 `note:list`
- 用户删除自己的笔记：`NoteServiceImpl.delete()` 清理 `note:list`
- 管理员删除笔记：`NoteServiceImpl.adminDelete()` 清理 `note:list`
- 注销用户：`UserServiceImpl` 清理 `note:list`

缓存设计重点是：读路径先规范化参数，再进入独立 Bean 的 `@Cacheable` 方法；写路径按全量失效保证列表结果一致性。

## 运行方式

### 后端

后端要求 JDK 21 或更高版本，数据库为 MySQL，Redis 用于缓存。

常用启动方式：

```powershell
cd D:\Project\Java\springboot-quickstart\SaaS\backend
.\mvnw.cmd spring-boot:run
```

必要环境变量：

- `DB_USER`
- `DB_PASSWORD`
- `JWT_SECRET` 或分别配置 `JWT_USER_SECRET`、`JWT_ADMIN_SECRET`
- Redis 默认连接 `localhost:6379`，可通过 `REDIS_HOST`、`REDIS_PORT` 等覆盖。

### 前端

前端使用 pnpm。

```powershell
cd D:\Project\Java\springboot-quickstart\SaaS\frontend
pnpm dev
```

Vite 默认地址为 `http://localhost:5173`。`frontend/vite.config.ts` 将 `/api` 代理到 `http://localhost:8080`，因此页面请求 `/api/note` 会转发到后端。

## Mermaid SequenceDiagram

```mermaid
sequenceDiagram
    autonumber
    actor Visitor as 访客/学生/管理员
    participant View as NoteListView.vue
    participant Api as frontend/src/api/note.ts
    participant Axios as utils/request.ts
    participant Controller as NoteController
    participant Service as NoteServiceImpl
    participant Cache as NoteCacheService\nSpring Cache
    participant Redis as Redis
    participant Mapper as NoteMapper
    participant DB as MySQL

    Visitor->>View: 打开 /notes?page=1&pageSize=10
    activate View
    View->>View: syncStateFromRoute()
    View->>Api: listNote({ page, pageSize, courseId })
    activate Api
    Api->>Axios: GET /note
    activate Axios
    Axios->>Controller: GET /api/note
    activate Controller
    Controller->>Service: list(NotePageQueryParam)
    activate Service
    Service->>Service: normalize page/pageSize/username
    Service->>Cache: list(courseId, username, page, pageSize)
    activate Cache
    Cache->>Redis: 查询 note:list 缓存
    activate Redis
    alt 缓存命中
        Redis-->>Cache: PageResult<NoteListItemVO>
    else 缓存未命中
        Redis-->>Cache: miss
        Cache->>Mapper: PageHelper.startPage + list(courseId, username)
        activate Mapper
        Mapper->>DB: join note/course/user order by create_time desc, id desc
        activate DB
        DB-->>Mapper: 当前页 rows + count
        deactivate DB
        Mapper-->>Cache: List<NoteListItemVO>
        deactivate Mapper
        Cache->>Redis: 写入 note:list，TTL 5分钟
    end
    deactivate Redis
    Cache-->>Service: PageResult(total, rows)
    deactivate Cache
    Service-->>Controller: PageResult<NoteListItemVO>
    deactivate Service
    Controller-->>Axios: Result.success(PageResult)
    deactivate Controller
    Axios-->>Api: data
    deactivate Axios
    Api-->>View: PageResult<NoteListItem>
    deactivate Api
    View->>View: 渲染列表、总数、分页器
    deactivate View
```

## 相关文件

后端：

- `backend/src/main/java/org/backend/controller/NoteController.java`
- `backend/src/main/java/org/backend/dto/NotePageQueryParam.java`
- `backend/src/main/java/org/backend/service/NoteService.java`
- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
- `backend/src/main/java/org/backend/service/impl/NoteCacheService.java`
- `backend/src/main/java/org/backend/mapper/NoteMapper.java`
- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
- `backend/src/main/java/org/backend/vo/NoteListItemVO.java`
- `backend/src/main/java/org/backend/vo/PageResult.java`
- `backend/src/main/java/org/backend/entity/Result.java`
- `backend/src/main/java/org/backend/config/RedisCacheConfig.java`
- `backend/src/main/java/org/backend/utils/WebConfig.java`
- `backend/src/main/resources/application.yml`
- `backend/src/main/resources/db/migration/V1__init_schema.sql`

前端：

- `frontend/src/views/notes/NoteListView.vue`
- `frontend/src/api/note.ts`
- `frontend/src/types/note.ts`
- `frontend/src/types/pageResult.ts`
- `frontend/src/utils/request.ts`
- `frontend/src/router/index.ts`
- `frontend/vite.config.ts`
- `frontend/package.json`

文档参考：

- `docs/README.md`
- `docs/architecture/backend.md`
- `docs/architecture/frontend.md`
- `docs/architecture/data-model.md`
- `docs/generated/db-schema.md`
- `docs/references/api-contracts.md`
- `docs/references/permissions-matrix.md`
- `docs/exec-plans/active/README.md`

## 当前限制

- 前端 `ListNoteParams` 当前只暴露 `page`、`pageSize`、`courseId`，后端虽然支持 `username`，但列表页没有作者搜索输入框。
- 列表接口不返回 Markdown 正文 `content`，无法在列表页直接展示摘要；这是当前设计选择，正文由详情接口读取。
- `GET /api/note` 只支持课程和作者用户名筛选，不支持标题关键词筛选；标题/正文/作者搜索由 `GET /api/note/search` 承担。
- 后端分页依赖 PageHelper 对 MyBatis 查询结果的代理转换，`NoteCacheService.list()` 中存在 `(Page<NoteListItemVO>) noteList` 类型转换，需保持 `PageHelper.startPage()` 紧贴 Mapper 查询。
- Redis 不可用时，当前缓存型查询链路可能影响接口可用性；代码中没有为 `note:list` 提供显式降级查询。
- 缓存失效采用 `allEntries = true` 全量清理，简单可靠，但写入频繁时会降低缓存命中率。
- 列表排序固定为 `create_time desc, id desc`，前端暂不支持按浏览量、课程名或作者排序。
- 前端分页状态依赖 URL query，手动输入非法 query 会被前端回退默认值，同时后端也会再次规范化。
- 本报告未修改接口、路由、权限或 schema，只记录当前代码事实。

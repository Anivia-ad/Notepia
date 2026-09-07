# Story 2.4 笔记浏览量支持技术报告

## 模块概述

Story 2.4 覆盖笔记详情访问时的浏览量递增能力。当前代码把浏览量更新放在 `GET /api/note/{id}` 的后端详情 Service 中：每次成功读取有效笔记详情前，先执行 `update note set view_count = view_count + 1 where id = #{id}`；如果更新影响行数为 0，则认为笔记不存在并返回业务失败。

该能力复用 `note.view_count` 字段，列表页和详情页展示的浏览量都来自同一字段。当前没有单独的浏览记录表、去重策略或按用户/IP 限频逻辑。

## 用户视角实现流程概述

用户打开某篇笔记详情页时，前端照常请求 `/api/note/{id}`。后端确认 ID 合法后先给这篇笔记的 `view_count` 加 1，再查询详情数据并把最新浏览量返回页面。用户在详情页看到的“浏览 N”就是递增后的值；如果笔记不存在，浏览量不会更新。

## 后端结构

- `backend/src/main/java/org/backend/controller/NoteController.java`
  - `detail(@PathVariable Integer id)` 是浏览量递增的 HTTP 入口。
  - Controller 本身不直接操作浏览量，只委托 `noteService.detail(id)`。

- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
  - `detail(Integer id)` 是浏览量控制点。
  - 使用 `@Transactional(rollbackFor = Exception.class)` 保证递增和详情读取在同一事务方法中执行。
  - 调用顺序为：
    1. `validatePositiveId(id, "笔记不存在")`
    2. `noteMapper.incrementViewCount(id)`
    3. 影响行数为 0 时抛出 `BusinessException("笔记不存在")`
    4. `noteMapper.selectById(id)` 查询详情
    5. 返回包含最新 `viewCount` 的 `NoteDetailVO`

- `backend/src/main/java/org/backend/mapper/NoteMapper.java`
  - `int incrementViewCount(Integer id)` 定义浏览量递增操作。
  - `NoteDetailVO selectById(Integer id)` 读取递增后的详情。

- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
  - `incrementViewCount` SQL：

```xml
<update id="incrementViewCount">
    update note
    set view_count = view_count + 1
    where id = #{id}
</update>
```

## 前端结构

- `frontend/src/views/notes/NoteDetailView.vue`
  - 页面加载时调用 `loadNote()`。
  - `loadNote()` 只调用 `getNoteDetail(noteId.value)`，没有单独的浏览量接口。
  - 返回详情后，页面使用 `note.viewCount` 渲染 `浏览 {{ note.viewCount }}`。

- `frontend/src/api/note.ts`
  - `getNoteDetail(id: number)` 请求 `/note/${id}`。

- `frontend/src/views/notes/NoteListView.vue`
  - 笔记列表项同样展示 `note.viewCount`。
  - 列表接口本身不递增浏览量，只展示数据库当前值。

- `frontend/src/types/note.ts`
  - `NoteListItem` 和继承它的 `NoteDetail` 均包含 `viewCount: number`。

## 数据库

浏览量字段位于 `note` 表：

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `view_count` | `INT UNSIGNED` | `0` | 笔记累计浏览量 |

`V1__init_schema.sql` 中 `note.view_count` 定义为 `int unsigned NOT NULL DEFAULT '0'`。发布笔记时，`NoteServiceImpl.create()` 构造 `Note` 并设置 `viewCount(0)`，插入 SQL 也显式写入 `view_count`。

当前浏览量没有独立明细表，因此无法从数据库层区分匿名访客、登录用户、刷新次数或唯一访客数。

## 接口

### GET /api/note/{id}

访问级别：公开访问。

浏览量行为：

- `id` 非法：`validatePositiveId()` 抛出业务异常，不执行更新。
- `id` 合法但数据库无记录：`incrementViewCount()` 影响行数为 0，抛出业务异常。
- `id` 合法且记录存在：`view_count = view_count + 1`，随后查询详情并返回最新 `viewCount`。

成功响应中的 `data.viewCount` 为递增后的数据库值：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "id": 41,
    "title": "Markdown 渲染能力完整演示",
    "viewCount": 53
  }
}
```

### GET /api/note

访问级别：公开访问。

该接口只读取列表，不递增浏览量。列表项中的 `viewCount` 来自 `NoteMapper.list()` 查询字段 `n.view_count`。

### GET /api/note/search

访问级别：公开访问。

该接口用于顶部搜索，SQL 查询 `n.view_count`，但不调用详情逻辑，也不递增浏览量。

## 权限

- 浏览量递增绑定在公开详情接口 `/api/note/{id}` 上。
- 后端 `WebConfig` 没有拦截 `/api/note/**`，匿名用户也能触发浏览量递增。
- 前端 `/notes/:id` 路由没有登录守卫。
- 管理员和学生访问同一公开详情接口时，也会按同一规则递增浏览量。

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

浏览器访问 `http://localhost:5173/notes/{id}`，前端通过 Vite 代理请求后端 `GET /api/note/{id}`，成功后页面展示递增后的浏览量。

## Mermaid SequenceDiagram

```mermaid
sequenceDiagram
    autonumber
    actor Visitor as 访客/学生/管理员
    participant View as NoteDetailView.vue
    participant Api as frontend/src/api/note.ts
    participant Controller as NoteController
    participant Service as NoteServiceImpl
    participant Mapper as NoteMapper
    participant DB as MySQL note 表

    Visitor->>View: 打开 /notes/{id}
    activate View
    View->>Api: getNoteDetail(id)
    activate Api
    Api->>Controller: GET /api/note/{id}
    activate Controller
    Controller->>Service: detail(id)
    activate Service
    Service->>Service: validatePositiveId(id)
    alt id 非法
        Service-->>Controller: BusinessException("笔记不存在")
    else id 合法
        Service->>Mapper: incrementViewCount(id)
        activate Mapper
        Mapper->>DB: update note set view_count = view_count + 1 where id = ?
        activate DB
        DB-->>Mapper: affectedRows
        deactivate DB
        Mapper-->>Service: affectedRows
        deactivate Mapper
        alt affectedRows == 0
            Service-->>Controller: BusinessException("笔记不存在")
        else affectedRows == 1
            Service->>Mapper: selectById(id)
            activate Mapper
            Mapper->>DB: select view_count and detail fields
            activate DB
            DB-->>Mapper: NoteDetailVO
            deactivate DB
            Mapper-->>Service: NoteDetailVO
            deactivate Mapper
            Service-->>Controller: NoteDetailVO
        end
    end
    deactivate Service
    Controller-->>Api: Result.success 或失败响应
    deactivate Controller
    Api-->>View: NoteDetail
    deactivate Api
    View->>View: 展示 浏览 note.viewCount
    deactivate View
```

## 相关文件

- `backend/src/main/java/org/backend/controller/NoteController.java`
- `backend/src/main/java/org/backend/service/NoteService.java`
- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
- `backend/src/main/java/org/backend/mapper/NoteMapper.java`
- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
- `backend/src/main/java/org/backend/vo/NoteDetailVO.java`
- `backend/src/main/java/org/backend/vo/NoteListItemVO.java`
- `backend/src/main/resources/db/migration/V1__init_schema.sql`
- `frontend/src/views/notes/NoteDetailView.vue`
- `frontend/src/views/notes/NoteListView.vue`
- `frontend/src/api/note.ts`
- `frontend/src/types/note.ts`
- `frontend/src/router/index.ts`

## 当前限制

- 每次成功请求详情都会递增浏览量，包括刷新页面和同一用户重复访问。
- 当前没有去重浏览、UV、IP 限频或浏览记录审计。
- 浏览量递增没有清理 `note:list` 缓存；因此列表页缓存命中时可能短时间内显示旧浏览量，缓存 TTL 配置为 5 分钟。
- 详情接口没有单独缓存，这是因为详情读取包含写操作。
- 本报告只记录当前浏览量实现事实，不把后台热门排序或统计图表写作本 Story 已实现内容。

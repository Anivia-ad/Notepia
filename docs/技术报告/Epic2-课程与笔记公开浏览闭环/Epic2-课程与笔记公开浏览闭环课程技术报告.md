# Epic 2 课程与笔记公开浏览闭环课程技术报告

## 摘要

本报告基于当前真实代码整理校园 Markdown 笔记社区中 Epic 2 “课程与笔记公开浏览闭环”的实现情况。该 Epic 负责让未登录访客也能完成从课程发现、笔记列表浏览到笔记详情阅读的主流程，并在详情访问时记录浏览量。

当前代码已经实现 `GET /api/course` 课程列表、`GET /api/note` 笔记分页列表、`GET /api/note/{id}` 笔记详情、详情访问浏览量递增，以及前端 `/courses`、`/notes`、`/notes/:id` 页面。详情页使用 `md-editor-v3` 的 `MdPreview` 渲染 Markdown 正文，并在页面中展示课程、作者、发布时间和浏览量。

## 需求分析

### 功能需求

1. 访客可以访问课程列表。
2. 访客可以从课程卡片进入对应课程的笔记列表。
3. 笔记列表支持分页，并可按 `courseId` 筛选。
4. 笔记列表展示标题、课程、作者、创建时间和浏览量，不返回完整正文。
5. 访客可以打开笔记详情，查看完整 Markdown 正文。
6. 成功访问有效笔记详情时，系统递增 `note.view_count`。
7. 搜索和列表浏览不递增浏览量，浏览量口径只绑定详情接口。

### 非功能需求

- 公开浏览接口不要求登录态。
- 分页参数必须有默认值和上限，避免过大查询。
- Markdown 正文渲染由前端组件承担，后端只返回原始 Markdown 内容。
- 浏览量更新和详情读取需要在同一业务方法中完成，避免不存在的笔记产生浏览量。

## 总体设计

Epic 2 采用公开浏览链路。前端通过 Vue Router 建立 `/courses`、`/notes`、`/notes/:id` 三个页面；API 层通过 Axios 访问 `/api` 代理；后端由 Controller 暴露公开接口，Service 负责参数规范化、缓存调用和浏览量递增，Mapper XML 负责 SQL 查询。

```mermaid
flowchart LR
    A["/courses 课程列表页"] --> B["GET /api/course"]
    B --> C["course 表"]
    A --> D["/notes?courseId=..."]
    D --> E["GET /api/note"]
    E --> F["note + course + user 联表分页"]
    D --> G["/notes/:id 详情页"]
    G --> H["GET /api/note/{id}"]
    H --> I["update note.view_count + 1"]
    I --> J["select NoteDetailVO"]
    J --> K["MdPreview 渲染 Markdown"]
```

### 公开浏览时序图

```mermaid
sequenceDiagram
    participant U as 用户
    participant Courses as CourseListView
    participant Notes as NoteListView
    participant Detail as NoteDetailView
    participant Api as 前端API
    participant C as Controller
    participant S as Service
    participant M as Mapper
    participant DB as MySQL

    U->>Courses: 打开 /courses
    activate Courses
    Courses->>Api: listCourse()
    activate Api
    Api->>C: GET /api/course
    activate C
    C->>S: courseService.list()
    activate S
    S->>M: findAll()
    activate M
    M->>DB: select course
    activate DB
    DB-->>M: 课程列表
    deactivate DB
    M-->>S: List<Course>
    deactivate M
    S-->>C: List<Course>
    deactivate S
    C-->>Api: Result.success
    deactivate C
    Api-->>Courses: courses
    deactivate Api
    Courses-->>U: 展示课程卡片
    deactivate Courses

    U->>Notes: 点击查看笔记
    activate Notes
    Notes->>Api: listNote({courseId,page,pageSize})
    activate Api
    Api->>C: GET /api/note
    activate C
    C->>S: noteService.list(query)
    activate S
    S->>M: note/course/user 联表分页
    activate M
    M->>DB: select note list
    activate DB
    DB-->>M: 当前页笔记
    deactivate DB
    M-->>S: PageResult
    deactivate M
    S-->>C: PageResult
    deactivate S
    C-->>Api: Result.success
    deactivate C
    Api-->>Notes: 笔记列表
    deactivate Api
    Notes-->>U: 展示列表和分页
    deactivate Notes

    U->>Detail: 打开笔记详情
    activate Detail
    Detail->>Api: getNoteDetail(id)
    activate Api
    Api->>C: GET /api/note/{id}
    activate C
    C->>S: noteService.detail(id)
    activate S
    S->>M: incrementViewCount(id)
    activate M
    M->>DB: update view_count = view_count + 1
    activate DB
    DB-->>M: affectedRows
    deactivate DB
    M-->>S: 更新结果
    deactivate M
    S->>M: selectById(id)
    activate M
    M->>DB: 查询详情
    activate DB
    DB-->>M: NoteDetailVO
    deactivate DB
    M-->>S: 详情数据
    deactivate M
    S-->>C: NoteDetailVO
    deactivate S
    C-->>Api: Result.success
    deactivate C
    Api-->>Detail: note detail
    deactivate Api
    Detail-->>U: 渲染 Markdown 正文和浏览量
    deactivate Detail
```

## 数据库设计

### course 表

| 字段 | 说明 |
| --- | --- |
| `id` | 课程 ID |
| `name` | 课程名称 |
| `department` | 院系 |
| `create_time` | 创建时间 |
| `update_time` | 更新时间 |

课程列表接口直接查询该表。`course.id` 也是笔记归属课程的外键。

### note 表

| 字段 | 说明 |
| --- | --- |
| `id` | 笔记 ID |
| `title` | 笔记标题 |
| `content` | Markdown 正文 |
| `user_id` | 作者 ID |
| `course_id` | 课程 ID |
| `view_count` | 浏览量 |
| `create_time` | 创建时间 |
| `update_time` | 更新时间 |

`idx_note_course_time(course_id, create_time)` 支撑按课程筛选和时间排序；`view_count` 是详情访问递增和列表展示共用的浏览量字段。

### user 表

笔记列表和详情需要展示作者用户名，因此 `note` 会与 `user` 联表查询 `username`。

## 详细设计

### Story 2.1 课程列表前后端联通

后端 `CourseController` 暴露 `GET /api/course`，调用 `CourseServiceImpl.list()`，最终由 `CourseMapper.findAll()` 查询 `course` 表。当前 `CourseServiceImpl.list()` 使用 `@Cacheable(cacheNames = "course", key = "'list'")` 缓存课程列表。

前端 `/courses` 路由加载 `CourseListView.vue`。页面挂载时调用 `listCourse()` 获取课程列表，展示课程名称和院系，并通过“查看笔记”按钮跳转到 `/notes?courseId=<id>`。

### Story 2.2 笔记列表接口与分页

后端 `NoteController.list()` 处理 `GET /api/note`，参数由 `NotePageQueryParam` 承载，支持 `page`、`pageSize`、`courseId`、`username`。`NoteServiceImpl.list()` 会规范化分页参数，`pageSize` 最大为 50，然后委托 `NoteCacheService.list()` 进入缓存代理和 PageHelper 分页查询。

`NoteMapper.xml` 通过 `note`、`course`、`user` 联表返回 `NoteListItemVO`。列表结果包含展示字段，不返回 Markdown 正文 `content`。

### Story 2.3 笔记详情页与详情接口

后端 `NoteController.detail(@PathVariable Integer id)` 处理 `GET /api/note/{id}`。`NoteServiceImpl.detail()` 先校验 ID，再执行浏览量递增，最后调用 `noteMapper.selectById(id)` 查询详情数据。

前端 `/notes/:id` 加载 `NoteDetailView.vue`。页面把路由参数转换为正整数 ID，调用 `getNoteDetail(id)`，成功后用 `MdPreview` 渲染 Markdown 正文，并展示课程名、作者、发布时间和浏览量。

### Story 2.4 笔记浏览量支持

浏览量在详情 Service 中同步递增。`incrementViewCount(id)` 影响行数为 0 时，说明笔记不存在，后端抛出 `BusinessException("笔记不存在")`，不会继续查询详情。成功更新后，详情查询返回递增后的 `viewCount`。

当前实现没有浏览记录表、访客去重、IP 限频或 UV 统计；浏览量是简单的详情访问次数计数。

## 关键代码

### 课程列表接口

```java
@GetMapping
public Result list() {
    List<Course> courseList = courseService.list();
    return Result.success(courseList);
}
```

### 笔记公开接口

```java
@GetMapping
public Result list(NotePageQueryParam queryParam) {
    PageResult<NoteListItemVO> pageResult = noteService.list(queryParam);
    return Result.success(pageResult);
}

@GetMapping("/{id}")
public Result detail(@PathVariable Integer id) {
    NoteDetailVO noteDetail = noteService.detail(id);
    return Result.success(noteDetail);
}
```

### 分页参数规范化

```java
private int normalizePage(Integer page) {
    return page == null || page < 1 ? 1 : page;
}

private int normalizePageSize(Integer pageSize) {
    if (pageSize == null || pageSize < 1) {
        return 10;
    }
    return Math.min(pageSize, 50);
}
```

### 浏览量递增逻辑

```java
@Transactional(rollbackFor = Exception.class)
public NoteDetailVO detail(Integer id) {
    validatePositiveId(id, "笔记不存在");

    int affectedRows = noteMapper.incrementViewCount(id);
    if (affectedRows == 0) {
        throw new BusinessException("笔记不存在");
    }

    NoteDetailVO noteDetail = noteMapper.selectById(id);
    if (noteDetail == null) {
        throw new BusinessException("笔记不存在");
    }

    return noteDetail;
}
```

### 浏览量 SQL

```xml
<update id="incrementViewCount">
    update note
    set view_count = view_count + 1
    where id = #{id}
</update>
```

### 前端详情请求

```ts
export const getNoteDetail = (id: number) => get<NoteDetail>(`/note/${id}`)
```

## 测试与总结

### 测试建议

| 场景 | 预期结果 |
| --- | --- |
| 访问 `/courses` | 展示课程列表 |
| 点击课程“查看笔记” | 跳转 `/notes?courseId=<id>` 并展示对应课程笔记 |
| 访问 `/notes?page=1&pageSize=10` | 返回分页笔记列表 |
| 打开 `/notes/{id}` | 展示详情 Markdown 正文，浏览量加 1 |
| 访问不存在的笔记 ID | 返回“笔记不存在”，不产生有效浏览量 |
| 调用搜索或列表接口 | 不递增浏览量 |

### 总结

Epic 2 已形成稳定的公开内容消费闭环。课程页提供内容入口，笔记列表页提供筛选和分页，详情页负责完整阅读和浏览量统计。该 Epic 不依赖登录能力，因此可以作为项目最小可演示路径的一部分。后续可增强课程分页、列表排序、热门笔记排行、浏览去重和更细粒度的访问统计。

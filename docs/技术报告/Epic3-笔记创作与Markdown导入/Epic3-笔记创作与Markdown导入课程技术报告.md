# Epic 3 笔记创作与 Markdown 导入课程技术报告

## 摘要

本报告基于当前真实代码整理校园 Markdown 笔记社区中 Epic 3 “笔记创作与 Markdown 导入能力”的实现情况。该 Epic 负责内容供给侧主流程：登录用户可以发布笔记、编辑自己的笔记、删除自己的笔记，并可以在发布页导入本地 Markdown 文件提高录入效率。

当前代码已经实现 `POST /api/user/note` 发布笔记、`GET /api/user/note/{id}/edit` 编辑回显、`PUT /api/user/note/{id}` 保存编辑、`DELETE /api/user/note/{id}` 删除自己的笔记，以及前端 `/note/publish`、`/notes/:id/edit`、个人中心笔记编辑 / 删除入口。Markdown 导入采用纯前端 `FileReader` 读取文件内容并回填编辑器，最终仍通过普通发布接口保存，不涉及服务端上传、对象存储或附件中心。

## 需求分析

### 功能需求

1. 登录用户可以选择课程、填写标题和 Markdown 正文并发布笔记。
2. 发布成功后，系统返回新笔记 ID，前端跳转笔记详情页。
3. 登录用户可以进入自己笔记的编辑页，回显标题、课程和正文。
4. 只有笔记作者可以保存编辑或删除笔记。
5. 个人中心提供“我的笔记”入口，并支持编辑、删除操作。
6. 发布页支持导入 `.md` 和 `.markdown` 文件，并把文件内容写入 Markdown 编辑器。
7. 导入异常场景需要有提示，例如扩展名不合法、文件为空、读取失败、文件过大。

### 非功能需求

- 所有写接口必须要求用户 JWT。
- 作者归属校验必须在后端 Service 层完成。
- Markdown 导入不扩展为网盘、附件中心或对象存储。
- 发布、编辑、删除后需要清理相关缓存，保证列表、搜索、个人中心和后台统计数据一致。
- 前端本地草稿只作为体验增强，不能替代后端持久化。

## 总体设计

Epic 3 采用“前端表单 + 后端写接口 + Service 权限校验 + MyBatis 持久化”的结构。发布页和编辑页使用 `md-editor-v3` 提供 Markdown 编辑能力；前端 API 封装统一调用 `/api/user/note/**`；后端通过用户端 JWT 拦截器获取当前用户，再在 `NoteServiceImpl` 中完成课程存在性校验、作者归属校验、数据库写入和缓存失效。

```mermaid
flowchart LR
    A["/note/publish 发布页"] --> B["MdEditor 编辑 Markdown"]
    B --> C["createNote()"]
    C --> D["POST /api/user/note"]
    D --> E["JwtTokenUserInterceptor"]
    E --> F["UserContextHolder"]
    F --> G["NoteServiceImpl.create()"]
    G --> H["course 表校验"]
    G --> I["note 表写入"]
    A --> J["Markdown 文件导入"]
    J --> K["FileReader 读取 UTF-8"]
    K --> B
    L["个人中心 / 编辑页"] --> M["GET /api/user/note/{id}/edit"]
    M --> N["作者归属校验"]
    N --> O["PUT / DELETE /api/user/note/{id}"]
```

### 创作与导入时序图

```mermaid
sequenceDiagram
    participant U as 用户
    participant Page as NotePublishView
    participant Reader as FileReader
    participant Api as note.ts
    participant Interceptor as 用户JWT拦截器
    participant Controller as UserNoteController
    participant Service as NoteServiceImpl
    participant CourseMapper as CourseMapper
    participant NoteMapper as NoteMapper
    participant DB as MySQL

    U->>Page: 打开 /note/publish
    activate Page
    U->>Page: 拖入或选择 Markdown 文件
    Page->>Reader: readAsText(file, "UTF-8")
    activate Reader
    Reader-->>Page: 文件文本内容
    deactivate Reader
    Page->>Page: 回填标题和 Markdown 正文
    U->>Page: 选择课程并点击发布
    Page->>Api: createNote({title, content, courseId})
    activate Api
    Api->>Interceptor: POST /api/user/note + Bearer token
    activate Interceptor
    Interceptor-->>Controller: 写入 UserContextHolder 后放行
    activate Controller
    Controller->>Service: create(request)
    activate Service
    Service->>CourseMapper: countById(courseId)
    activate CourseMapper
    CourseMapper->>DB: 查询课程是否存在
    activate DB
    DB-->>CourseMapper: count
    deactivate DB
    CourseMapper-->>Service: count
    deactivate CourseMapper
    Service->>NoteMapper: insert(note)
    activate NoteMapper
    NoteMapper->>DB: insert into note
    activate DB
    DB-->>NoteMapper: 新笔记 ID
    deactivate DB
    NoteMapper-->>Service: affectedRows + id
    deactivate NoteMapper
    Service-->>Controller: NoteCreateResponse(id)
    deactivate Service
    Controller-->>Api: Result.success
    deactivate Controller
    deactivate Interceptor
    Api-->>Page: 新笔记 ID
    deactivate Api
    Page-->>U: 清理草稿并跳转详情页
    deactivate Page
```

## 数据库设计

### note 表

| 字段 | 说明 |
| --- | --- |
| `id` | 笔记 ID，自增主键 |
| `title` | 笔记标题，长度上限由前端和 DTO 校验共同约束 |
| `content` | Markdown 正文，`longtext` |
| `user_id` | 作者 ID，来自当前登录用户 |
| `course_id` | 课程 ID，发布和编辑时校验课程存在 |
| `view_count` | 浏览量，新建时为 0 |
| `create_time` | 创建时间 |
| `update_time` | 更新时间 |

`note.user_id` 关联 `user.id`，用于作者归属校验；`note.course_id` 关联 `course.id`，用于课程归属和列表筛选。

### course 表

发布和编辑笔记时，后端通过 `CourseMapper.countById(courseId)` 校验课程是否存在。不存在时抛出 `BusinessException("课程不存在")`。

### comment 表

删除笔记时，`comment.note_id` 外键设置了 `ON DELETE CASCADE`，因此删除笔记会级联删除其评论。

## 详细设计

### Story 3.1 笔记发布接口

后端 `UserNoteController.create()` 提供 `POST /api/user/note`。请求体为 `NoteCreateRequest`，包含标题、正文和课程 ID。接口位于 `/api/user/**` 下，因此必须携带有效用户端 JWT。

`NoteServiceImpl.create()` 从 `UserContextHolder` 获取当前用户 ID，校验课程存在，构造 `Note` 实体并调用 `NoteMapper.insert()` 写入数据库。写入成功后返回 `NoteCreateResponse(id)`。该方法通过 `@Caching(evict = ...)` 清理笔记列表、搜索、后台统计和个人中心相关缓存。

### Story 3.2 编辑自己的笔记

编辑分为回显和保存两步：

- `GET /api/user/note/{id}/edit`：`NoteServiceImpl.editDetail()` 查询详情后校验当前用户是否等于笔记作者。
- `PUT /api/user/note/{id}`：`NoteServiceImpl.update()` 先查询 `note.user_id`，确认当前用户是作者，再校验课程存在并更新标题、正文、课程和更新时间。

前端 `NoteEditView.vue` 在进入页面时加载课程列表和编辑详情，并在保存成功后跳回详情页。

### Story 3.3 删除自己的笔记

后端 `UserNoteController.delete()` 提供 `DELETE /api/user/note/{id}`。`NoteServiceImpl.delete()` 校验 ID 合法、笔记存在、当前用户是作者，然后调用 `noteMapper.deleteById(id)` 删除笔记。

前端个人中心 `PersonalCenter.vue` 和 `MyCourseNotes.vue` 提供删除入口，删除前通过 Element Plus 弹窗确认，删除成功后刷新个人中心数据或我的笔记列表。

### Story 3.4 前端笔记发布页面

`NotePublishView.vue` 提供标题输入、课程选择、Markdown 编辑器、草稿暂存、取消清理和发布提交。页面路由为 `/note/publish`，带有 `meta.requireAuth`，未登录用户会被路由守卫跳转到 `/login`。

发布页通过 `listCourse()` 获取课程选项，通过 `createNote()` 提交笔记。`MdEditor` 使用统一的 Markdown 主题配置，保存按钮触发本地草稿暂存。

### Story 3.5 Markdown 文件导入

Markdown 导入完全在前端完成。`markdownImport.ts` 提供文件名和大小校验：支持 `.md`、`.markdown`，默认最大 2MB。`NotePublishView.vue` 使用 `FileReader.readAsText(file, 'UTF-8')` 读取文件，内容非空时写入 `form.content`；如果标题为空，则从文件名推导标题。

导入后的内容不会直接上传服务器，仍需用户点击“发布笔记”，再通过 `POST /api/user/note` 持久化。

## 关键代码

### 发布笔记接口

```java
@PostMapping
public Result<NoteCreateResponse> create(@Valid @RequestBody NoteCreateRequest request) {
    NoteCreateResponse response = noteService.create(request);
    return Result.success(response);
}
```

### 发布笔记 Service

```java
public NoteCreateResponse create(NoteCreateRequest request) {
    Integer userId = requireCurrentUserId();

    if (courseMapper.countById(request.getCourseId()) == 0) {
        throw new BusinessException("课程不存在");
    }

    Note note = Note.builder()
            .title(StrUtil.trim(request.getTitle()))
            .content(request.getContent())
            .userId(userId)
            .courseId(request.getCourseId())
            .viewCount(0)
            .createTime(now)
            .updateTime(now)
            .build();

    noteMapper.insert(note);
    return new NoteCreateResponse(note.getId());
}
```

### 编辑作者校验

```java
Integer noteAuthorId = noteMapper.selectUserIdById(id);
if (ObjectUtil.isNull(noteAuthorId)) {
    throw new BusinessException("笔记不存在");
}

if (!currentUserId.equals(noteAuthorId)) {
    throw new BusinessException("无权限编辑该笔记");
}
```

### 删除自己的笔记

```java
if (!currentUserId.equals(noteAuthorId)) {
    throw new BusinessException("无权限删除该笔记");
}

int affectedRows = noteMapper.deleteById(id);
if (affectedRows == 0) {
    throw new BusinessException("删除笔记失败");
}
```

### Markdown 文件校验

```ts
export function validateMarkdownFile(file: Pick<File, 'name' | 'size'>) {
  if (!isMarkdownFileName(file.name)) {
    return { valid: false, message: '请选择 .md 或 .markdown 文件' }
  }

  if (file.size > MAX_MARKDOWN_FILE_SIZE) {
    return { valid: false, message: 'Markdown 文件不能超过 2MB' }
  }

  return { valid: true }
}
```

### FileReader 导入

```ts
const reader = new FileReader()

reader.onload = () => {
  const content = typeof reader.result === 'string' ? reader.result : ''
  if (!content.trim()) {
    ElMessage.error('Markdown 文件内容为空')
    return
  }

  form.content = content
  importedFileName.value = file.name
  if (!form.title.trim()) {
    form.title = getMarkdownTitleFromFileName(file.name)
  }
}

reader.readAsText(file, 'UTF-8')
```

## 测试与总结

### 测试建议

| 场景 | 预期结果 |
| --- | --- |
| 未登录访问 `/note/publish` | 跳转登录页 |
| 登录后发布合法笔记 | 返回新 ID 并跳转详情页 |
| 发布时课程不存在 | 返回“课程不存在” |
| 作者访问编辑页 | 正常回显标题、课程和正文 |
| 非作者编辑或删除 | 返回无权限错误 |
| 删除自己的笔记 | 删除成功并刷新列表 |
| 导入 `.md` 文件 | 内容回填编辑器 |
| 导入空文件或非法扩展名 | 显示错误提示 |

### 总结

Epic 3 打通了内容生产主链路。后端以用户 JWT 和 Service 层作者校验保证写操作安全，前端通过发布页、编辑页和个人中心提供完整操作入口。Markdown 导入保持轻量，符合项目约束：只在前端读取文件并回填编辑器，最终仍走已有发布接口。后续可以继续优化草稿同步、编辑页导入和更细的 Markdown 文件编码提示。

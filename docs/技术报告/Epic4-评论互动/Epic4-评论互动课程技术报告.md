# Epic 4 评论互动课程技术报告

## 摘要

本报告基于当前真实代码整理校园 Markdown 笔记社区中 Epic 4 “评论互动能力”的实现情况。该 Epic 负责让笔记详情页从单纯阅读页面扩展为轻量讨论页面：访客可以查看评论，登录用户可以发表评论。

当前代码已经实现 `GET /api/note/{noteId}/comments` 评论列表查询和 `POST /api/user/comments` 发表评论。前端通过 `NoteCommentsSection.vue` 集成到 `NoteDetailView.vue` 中，支持评论加载、空状态、登录提示、评论输入、提交和提交后刷新。

## 需求分析

### 功能需求

1. 用户打开笔记详情页时，可以看到该笔记下的评论列表。
2. 评论列表展示评论作者、评论内容和创建时间。
3. 未登录用户可以查看评论，但不能发表评论。
4. 登录用户可以在详情页输入评论并提交。
5. 评论发布成功后，输入框清空并刷新评论列表。
6. 评论必须绑定当前登录用户和目标笔记。

### 非功能需求

- 评论列表接口是公开读取接口，不要求登录。
- 评论发布接口必须要求用户 JWT。
- 评论作者 ID 由后端当前登录态决定，不能由前端传入。
- 评论内容需要去除首尾空白，并拒绝空内容。
- 评论列表和后台统计相关缓存需要在发表评论后失效。

## 总体设计

Epic 4 采用“公开读、登录写”的设计。评论列表挂在公开 `/api/note/{noteId}/comments` 下，便于访客阅读；评论发布挂在 `/api/user/comments` 下，由用户 JWT 拦截器保护。后端 Service 会先校验笔记存在，再查询或写入评论数据。

```mermaid
flowchart LR
    A["NoteDetailView"] --> B["NoteCommentsSection"]
    B --> C["GET /api/note/{noteId}/comments"]
    C --> D["CommentController"]
    D --> E["CommentServiceImpl.listByNoteId"]
    E --> F["note 存在性校验"]
    E --> G["comment + user 联表查询"]
    B --> H["POST /api/user/comments"]
    H --> I["JwtTokenUserInterceptor"]
    I --> J["UserContextHolder"]
    J --> K["CommentServiceImpl.create"]
    K --> L["comment 表写入"]
```

### 评论互动时序图

```mermaid
sequenceDiagram
    participant U as 用户
    participant Detail as NoteDetailView
    participant Section as NoteCommentsSection
    participant Api as comment.ts
    participant Interceptor as 用户JWT拦截器
    participant Controller as CommentController
    participant UserController as UserCommentController
    participant Service as CommentServiceImpl
    participant NoteMapper as NoteMapper
    participant CommentMapper as CommentMapper
    participant DB as MySQL

    U->>Detail: 打开笔记详情页
    activate Detail
    Detail->>Section: 传入 noteId
    activate Section
    Section->>Api: getNoteComments(noteId)
    activate Api
    Api->>Controller: GET /api/note/{noteId}/comments
    activate Controller
    Controller->>Service: listByNoteId(noteId)
    activate Service
    Service->>NoteMapper: selectUserIdById(noteId)
    activate NoteMapper
    NoteMapper->>DB: 查询笔记是否存在
    activate DB
    DB-->>NoteMapper: note.user_id / null
    deactivate DB
    NoteMapper-->>Service: 查询结果
    deactivate NoteMapper
    Service->>CommentMapper: selectByNoteId(noteId)
    activate CommentMapper
    CommentMapper->>DB: comment join user
    activate DB
    DB-->>CommentMapper: 评论列表
    deactivate DB
    CommentMapper-->>Service: List<CommentItemVO>
    deactivate CommentMapper
    Service-->>Controller: 评论列表
    deactivate Service
    Controller-->>Api: Result.success
    deactivate Controller
    Api-->>Section: comments
    deactivate Api
    Section-->>U: 展示评论

    U->>Section: 输入评论并提交
    Section->>Api: createComment({noteId, content})
    activate Api
    Api->>Interceptor: POST /api/user/comments + Bearer token
    activate Interceptor
    Interceptor-->>UserController: 写入 UserContextHolder 后放行
    activate UserController
    UserController->>Service: create(request)
    activate Service
    Service->>NoteMapper: selectUserIdById(noteId)
    activate NoteMapper
    NoteMapper->>DB: 校验笔记存在
    activate DB
    DB-->>NoteMapper: 查询结果
    deactivate DB
    NoteMapper-->>Service: 查询结果
    deactivate NoteMapper
    Service->>CommentMapper: insert(comment)
    activate CommentMapper
    CommentMapper->>DB: insert into comment
    activate DB
    DB-->>CommentMapper: 新评论 ID
    deactivate DB
    CommentMapper-->>Service: affectedRows + id
    deactivate CommentMapper
    Service-->>UserController: CommentItemVO
    deactivate Service
    UserController-->>Api: Result.success
    deactivate UserController
    deactivate Interceptor
    Api-->>Section: 发布成功
    deactivate Api
    Section->>Section: 清空输入并重新加载评论
    Section-->>U: 展示最新评论
    deactivate Section
    deactivate Detail
```

## 数据库设计

### comment 表

| 字段 | 说明 |
| --- | --- |
| `id` | 评论 ID，自增主键 |
| `note_id` | 所属笔记 ID |
| `user_id` | 评论用户 ID，来自当前登录用户 |
| `content` | 评论内容 |
| `create_time` | 创建时间 |
| `update_time` | 更新时间 |

`comment.note_id` 外键关联 `note.id`，并设置 `ON DELETE CASCADE`；`comment.user_id` 外键关联 `user.id`。评论列表查询会联表 `user` 读取 `username`。

### note 表

评论列表和发表评论都会先通过 `noteMapper.selectUserIdById(noteId)` 校验目标笔记是否存在。不存在时返回 `BusinessException("笔记不存在")`。

### user 表

发表评论时，后端从 `UserContextHolder` 获取当前登录用户 ID；评论列表通过 `comment.user_id` 联表展示用户名。

## 详细设计

### Story 4.1 评论列表查询

后端 `CommentController` 提供 `GET /api/note/{noteId}/comments`。该接口位于公开路径下，不经过用户或管理员 JWT 拦截器。`CommentServiceImpl.listByNoteId()` 先校验 `noteId` 为正数，再通过 `noteMapper.selectUserIdById(noteId)` 确认笔记存在，最后调用 `commentMapper.selectByNoteId(noteId)` 查询评论列表。

前端 `NoteDetailView.vue` 在详情内容下方挂载 `NoteCommentsSection`，并传入 `noteId`。组件挂载或 `noteId` 变化时调用 `getNoteComments(noteId)`，并展示加载态、空状态和评论列表。

### Story 4.2 评论发布能力

后端 `UserCommentController` 提供 `POST /api/user/comments`。请求体为 `CommentCreateRequest`，包含 `noteId` 和 `content`。接口位于 `/api/user/**`，必须携带有效用户端 JWT。

`CommentServiceImpl.create()` 从 `UserContextHolder` 读取当前用户 ID，校验笔记存在，修剪评论内容并拒绝空内容，然后插入 `comment` 表。插入成功后通过 `commentMapper.selectItemById(id)` 查询新评论展示对象。该方法会清理 `note:comments`、`adminStats`、后台评论列表和标题筛选缓存。

前端 `NoteCommentsSection.vue` 仅在登录时展示评论输入区；未登录时展示登录提示。提交成功后清空输入框并重新加载评论列表。

## 关键代码

### 评论列表接口

```java
@GetMapping("/note/{noteId}/comments")
public Result listByNoteId(@PathVariable Integer noteId) {
    List<CommentItemVO> comments = commentService.listByNoteId(noteId);
    return Result.success(comments);
}
```

### 评论列表 Service

```java
@Cacheable(cacheNames = "note:comments", key = "'noteId:' + #noteId")
public List<CommentItemVO> listByNoteId(Integer noteId) {
    validatePositiveId(noteId, "笔记不存在");

    Integer noteAuthorId = noteMapper.selectUserIdById(noteId);
    if (ObjectUtil.isNull(noteAuthorId)) {
        throw new BusinessException("笔记不存在");
    }
    return commentMapper.selectByNoteId(noteId);
}
```

### 发表评论接口

```java
@PostMapping
public Result<CommentItemVO> create(@Valid @RequestBody CommentCreateRequest request) {
    CommentItemVO comment = commentService.create(request);
    return Result.success(comment);
}
```

### 发表评论 Service

```java
public CommentItemVO create(CommentCreateRequest request) {
    Integer userId = requireCurrentUserId();
    Integer noteId = request.getNoteId();

    validatePositiveId(noteId, "笔记不存在");
    Integer noteAuthorId = noteMapper.selectUserIdById(noteId);
    if (ObjectUtil.isNull(noteAuthorId)) {
        throw new BusinessException("笔记不存在");
    }

    String content = StrUtil.trim(request.getContent());
    if (StrUtil.isBlank(content)) {
        throw new BusinessException("评论内容不能为空");
    }

    Comment comment = Comment.builder()
            .noteId(noteId)
            .userId(userId)
            .content(content)
            .createTime(now)
            .updateTime(now)
            .build();
    commentMapper.insert(comment);
    return commentMapper.selectItemById(comment.getId());
}
```

### 前端评论 API

```ts
export const getNoteComments = (noteId: number) =>
  get<CommentItem[]>(`/note/${noteId}/comments`)

export const createComment = (data: CommentCreateRequest) =>
  post<void, CommentCreateRequest>('/user/comments', data)
```

## 测试与总结

### 测试建议

| 场景 | 预期结果 |
| --- | --- |
| 未登录打开笔记详情页 | 可以查看评论列表 |
| 笔记无评论 | 显示空状态 |
| 查询不存在笔记的评论 | 返回“笔记不存在” |
| 未登录提交评论 | 前端提示先登录或后端返回 401 |
| 登录后提交非空评论 | 评论保存成功，列表刷新 |
| 提交空白评论 | 返回“评论内容不能为空” |

### 总结

Epic 4 已实现详情页最小互动闭环：评论读取公开、评论写入登录保护，后端负责笔记存在性校验和评论作者绑定。当前设计轻量、直接，适合课程项目演示。后续可继续补充学生删除自己评论、评论编辑、敏感词审核、分页评论和更完整的后台审核流程。

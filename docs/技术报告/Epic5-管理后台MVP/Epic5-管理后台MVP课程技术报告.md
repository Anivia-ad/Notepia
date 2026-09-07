# Epic 5 管理后台 MVP 课程技术报告

## 摘要

本报告基于校园 Markdown 笔记社区当前真实代码，整理 Epic 5 “管理后台 MVP”的设计与实现。该 Epic 面向管理员提供最小可用后台：管理员可以登录后台、查看系统统计概览、管理笔记、管理评论，并通过统一后台布局完成页面切换。

当前代码已经实现 `POST /api/admin/login` 后台登录、`GET /api/admin/stats` 后台统计、`DELETE /api/admin/note/{id}` 管理员删除笔记，以及 `GET /api/admin/comment`、`GET /api/admin/comment/note-titles`、`DELETE /api/admin/comment/{id}` 评论治理接口。前端在同一个 Vue 项目内实现 `/admin/login`、`/admin/dashboard`、`/admin/notes`、`/admin/comments` 和 `/admin/courses` 路由，没有创建独立后台工程。

## 需求分析

### 功能需求

1. 管理员可以通过独立后台登录页登录系统。
2. 后台登录成功后，管理员进入后台布局页面，并通过左侧菜单访问各管理模块。
3. 后台首页展示用户总数、笔记总数、评论总数、总浏览量等统计信息。
4. 后台首页展示课程笔记分布图，辅助管理员了解内容分布。
5. 管理员可以查看笔记列表，并按课程或作者用户名筛选。
6. 管理员可以删除任意违规笔记。
7. 管理员可以查看评论列表，并按笔记标题筛选。
8. 管理员可以删除任意违规评论。

### 非功能需求

- 后台必须复用现有 Vue 前端项目，不单独创建管理端工程。
- `/api/admin/**` 必须由后端强制校验管理员权限，前端路由守卫只作为体验层保护。
- 管理员 JWT 必须包含 `userId` 和 `role`。
- `user.role` 使用 `0 = student`、`1 = admin`。
- 删除笔记和评论后，需要清理相关缓存，保证列表、统计和详情页评论数据一致。
- 后台统计和列表查询应保持轻量，适合课程项目演示。

## 总体设计

Epic 5 采用“同一前端工程中的后台路由 + 后端管理员拦截器 + Service 业务处理 + MyBatis 查询”的结构。前端通过 `/admin` 路由空间承载后台页面，后台接口统一位于 `/api/admin/**`。后端使用 `JwtTokenAdminInterceptor` 校验后台 Token 和管理员角色，业务层再执行统计查询、笔记删除和评论删除。

```mermaid
flowchart LR
    A["/admin/login"] --> B["POST /api/admin/login"]
    B --> C["AdminLoginController"]
    C --> D["UserMapper.findByUsername"]
    C --> E["JwtUtils.generateAdminToken"]
    E --> F["localStorage.adminUser"]
    F --> G["/admin 后台布局"]
    G --> H["/admin/dashboard"]
    G --> I["/admin/notes"]
    G --> J["/admin/comments"]
    H --> K["GET /api/admin/stats"]
    I --> L["DELETE /api/admin/note/{id}"]
    J --> M["GET /api/admin/comment"]
    J --> N["DELETE /api/admin/comment/{id}"]
    K --> O["JwtTokenAdminInterceptor"]
    L --> O
    M --> O
    N --> O
```

### 后台权限时序图

```mermaid
sequenceDiagram
    actor Admin as 管理员
    participant Page as 后台页面
    participant Request as request.ts
    participant Interceptor as JwtTokenAdminInterceptor
    participant Controller as Admin Controller
    participant Service as Service
    participant Mapper as MyBatis Mapper
    participant DB as MySQL

    Admin->>Page: 发起后台操作
    Page->>Request: 调用 /admin/** API
    Request->>Request: 从 adminUser 读取后台 token
    Request->>Interceptor: Authorization: Bearer adminToken
    alt 未登录或 token 无效
        Interceptor-->>Request: HTTP 401
        Request-->>Page: 清理后台登录态并跳转登录页
    else 非管理员角色
        Interceptor-->>Request: HTTP 403
        Request-->>Page: 显示无权限提示
    else 管理员校验通过
        Interceptor->>Controller: 放行请求
        Controller->>Service: 执行业务逻辑
        Service->>Mapper: 查询或删除数据
        Mapper->>DB: 执行 SQL
        DB-->>Mapper: 返回结果
        Mapper-->>Service: 返回数据
        Service-->>Controller: 返回业务结果
        Controller-->>Request: Result.success(...)
        Request-->>Page: 刷新后台页面
    end
```

## 数据库设计

### user 表

| 字段 | 说明 |
| --- | --- |
| `id` | 用户主键 |
| `username` | 后台登录账号查询字段 |
| `password` | BCrypt 密码哈希 |
| `role` | 用户角色，`0` 为学生，`1` 为管理员 |
| `email` | 用户邮箱 |
| `avatar` | 用户头像 |

后台登录通过 `username` 查询用户，使用 `PasswordEncoder.matches()` 校验密码，并要求 `role = 1`。

### note 表

| 字段 | 说明 |
| --- | --- |
| `id` | 笔记主键 |
| `title` | 笔记标题 |
| `content` | Markdown 正文 |
| `user_id` | 作者 ID |
| `course_id` | 所属课程 ID |
| `view_count` | 浏览量 |
| `create_time` | 创建时间 |
| `update_time` | 更新时间 |

后台笔记列表复用公开笔记列表查询，联表展示课程名和作者用户名。管理员删除笔记时不校验作者归属，权限边界是管理员角色。

### comment 表

| 字段 | 说明 |
| --- | --- |
| `id` | 评论主键 |
| `note_id` | 所属笔记 ID |
| `user_id` | 评论作者 ID |
| `content` | 评论内容 |
| `create_time` | 创建时间 |
| `update_time` | 更新时间 |

后台评论列表通过 `comment`、`note`、`user` 联表查询，展示评论所属笔记标题和评论作者。删除笔记时，评论会通过外键级联删除。

### course 表

| 字段 | 说明 |
| --- | --- |
| `id` | 课程主键 |
| `name` | 课程名称 |
| `department` | 院系 |

后台统计通过 `course` 与 `note` 左连接生成课程笔记分布数据。后台笔记管理页复用课程列表作为筛选项。

## 详细设计

### Story 5.1 后台路由与布局

后端 `AdminLoginController` 提供 `POST /api/admin/login`。登录流程先通过 `UserMapper.findByUsername()` 查询用户，再校验 BCrypt 密码和 `role = 1`。校验通过后，`JwtUtils.generateAdminToken()` 签发后台 Token。

前端 `router/index.ts` 注册 `/admin/login` 和 `/admin` 路由空间。`/admin` 使用 `AdminLayout.vue` 作为后台布局，包含左侧菜单、顶部栏和内容区。后台登录态保存在 `localStorage.adminUser`，与普通用户登录态分离。

### Story 5.2 后台统计接口与仪表盘

后端 `AdminStatsController` 提供 `GET /api/admin/stats`。`AdminStatsServiceImpl` 通过 `AdminMapper` 聚合用户数、笔记数、评论数、总浏览量和课程笔记 Top 数据，并使用 `@Cacheable(cacheNames = "adminStats", key = "'overview'")` 缓存统计结果。

前端 `DashboardView.vue` 在页面挂载时调用 `getAdminStats()`，展示四个统计卡片，并通过 `BaseChart` 和 ECharts 渲染课程笔记分布柱状图。页面包含加载态、错误提示和空数据兜底。

### Story 5.3 管理员删除笔记

后端 `AdminNoteController` 提供 `DELETE /api/admin/note/{id}`，调用 `NoteService.adminDelete(id)` 删除笔记。Service 先校验 ID 合法，再通过 `NoteMapper.selectUserIdById(id)` 判断笔记是否存在，最后调用 `NoteMapper.deleteById(id)` 删除。

前端 `AdminNotesView.vue` 加载课程筛选项和笔记列表。管理员点击删除后，页面通过 `ElMessageBox.confirm()` 二次确认，再调用 `adminDeleteNote(id)`。删除成功后重新加载列表。

### Story 5.4 管理员删除评论

后端 `AdminCommentController` 提供三个接口：分页查询后台评论、查询有评论的笔记标题、删除评论。`CommentServiceImpl.adminDelete(id)` 会先查询评论所属 `noteId`，校验评论存在，再删除评论，并清理后台统计、后台评论列表、标题选项和该笔记评论列表缓存。

前端 `AdminCommentsView.vue` 使用表格展示评论 ID、笔记 ID、笔记标题、作者、内容和时间。页面支持按笔记标题筛选，删除成功后同时刷新评论列表和标题选项。

## 关键代码

### 管理员登录接口

```java
@PostMapping("/login")
public Result<LoginResponse> login(@Valid @RequestBody LoginRequest request) {
    User user = userMapper.findByUsername(request.getUsername());
    if (user == null || !passwordEncoder.matches(request.getPassword(), user.getPassword())) {
        throw new BusinessException("用户名或密码错误");
    }
    if (!Integer.valueOf(1).equals(user.getRole())) {
        throw new BusinessException("当前账号无后台访问权限");
    }
    String token = jwtUtils.generateAdminToken(user.getId(), user.getRole());
    return Result.success(LoginResponse.from(user, token));
}
```

### 后台权限拦截核心逻辑

```java
String token = authTokenResolver.resolveToken(request);
if (token == null || !jwtUtils.validateAdminToken(token)) {
    authResponseWriter.writeUnauthorized(response);
    return false;
}

Integer role = jwtUtils.getRole(token);
if (!Integer.valueOf(1).equals(role)) {
    authResponseWriter.writeForbidden(response);
    return false;
}
```

### 后台统计查询

```java
@Cacheable(cacheNames = "adminStats", key = "'overview'")
public AdminStatsVO getStats() {
    return AdminStatsVO.builder()
            .totalUsers(adminMapper.countUsers())
            .totalNotes(adminMapper.countNotes())
            .totalComments(adminMapper.countComments())
            .totalViews(adminMapper.sumNoteViews())
            .topCourses(adminMapper.listTopCoursesByNoteCount())
            .build();
}
```

### 管理员删除笔记

```java
public void adminDelete(Integer id) {
    validatePositiveId(id, "笔记不存在");
    Integer noteAuthorId = noteMapper.selectUserIdById(id);
    if (ObjectUtil.isNull(noteAuthorId)) {
        throw new BusinessException("笔记不存在");
    }
    int affectedRows = noteMapper.deleteById(id);
    if (affectedRows == 0) {
        throw new BusinessException("删除笔记失败");
    }
}
```

### 管理员删除评论

```java
public void adminDelete(Integer id) {
    validatePositiveId(id, "评论不存在");
    Integer noteId = commentMapper.selectNoteIdById(id);
    if (ObjectUtil.isNull(noteId) || commentMapper.countById(id) == 0) {
        throw new BusinessException("评论不存在");
    }
    int affectedRows = commentMapper.deleteById(id);
    if (affectedRows == 0) {
        throw new BusinessException("删除评论失败");
    }
    evictNoteCommentsCache(noteId);
}
```

### 前端后台 Token 选择

```ts
request.interceptors.request.use((config) => {
  const isAdminRequest = config.url?.startsWith('/admin/')
  const token = isAdminRequest ? getAdminUser()?.token : getLoginUser()?.token
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})
```

## 测试与总结

### 测试建议

| 场景 | 预期结果 |
| --- | --- |
| 学生账号登录后台 | 返回“当前账号无后台访问权限” |
| 管理员账号登录后台 | 登录成功并进入 `/admin/dashboard` |
| 未携带后台 Token 调用 `/api/admin/stats` | 返回 `401` |
| 学生 Token 调用后台接口 | 返回 `403` |
| 后台首页加载统计 | 展示统计卡片和课程笔记分布图 |
| 管理员删除存在的笔记 | 删除成功并刷新列表 |
| 管理员删除不存在的笔记 | 返回“笔记不存在” |
| 管理员按笔记标题筛选评论 | 评论列表按标题过滤 |
| 管理员删除评论 | 删除成功，评论列表和标题选项刷新 |

### 总结

Epic 5 完成了管理后台的最小闭环：后台登录、后台布局、统计概览、笔记治理和评论治理均已接入真实接口。系统把后台安全边界放在后端 `/api/admin/**` 拦截器中，前端只承担路由体验保护。该设计实现成本低、结构清晰，符合课程项目“可运行、可演示”的目标。

后续可以继续补强后台能力，例如独立后台笔记分页接口、更多统计图表、操作审计日志、评论批量处理和更细粒度的错误码。

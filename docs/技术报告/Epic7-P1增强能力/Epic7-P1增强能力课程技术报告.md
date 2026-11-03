# Epic 7 P1 增强能力课程技术报告

## 摘要

本报告基于当前真实代码整理校园 Markdown 笔记社区中 Epic 7 “P1 增强能力”的实现情况。该 Epic 不是新的主流程闭环，而是在已有认证、笔记、评论和后台能力基础上补充课程管理、后台图表、异常处理和拖拽式 Markdown 导入等增强功能。

当前代码中，Story 7.1 后台课程 CRUD 已实现；Story 7.2 更丰富的后台图表为部分实现，当前已有统计卡片和课程笔记分布柱状图，但没有趋势图接口；Story 7.3 全局异常处理优化为部分实现，已有全局异常处理和前端统一请求错误处理，但没有错误码体系或链路 ID；Story 7.4 拖拽式 Markdown 导入已实现，导入过程完全在前端完成，最终仍复用普通笔记发布接口。

## 需求分析

### 功能需求

1. 管理员可以在后台按课程名称分页查询课程。
2. 管理员可以新增课程，填写课程名称和院系。
3. 管理员可以编辑课程名称和院系，并避免重复课程。
4. 管理员可以删除课程，但当课程下存在关联笔记时应拒绝删除。
5. 后台首页应展示基础统计卡片和课程维度图表。
6. 系统应通过统一异常处理返回可理解的中文错误提示。
7. 前端请求层应统一处理业务失败、未登录、无权限和网络异常。
8. 发布笔记页应支持点击选择和拖拽导入 Markdown 文件。

### 非功能需求

- 后台课程接口必须位于 `/api/admin/**`，由管理员 JWT 保护。
- 课程数据仍使用现有 `course` 表，不新增复杂课程管理框架。
- 图表能力优先复用当前统计接口和 ECharts 封装。
- 异常处理应保持统一响应结构 `Result`，不破坏已有前端调用。
- Markdown 导入必须保持前端 `FileReader` 方案，不引入服务端文件上传、对象存储或附件中心。
- 文件读取使用 UTF-8，限制扩展名和文件大小。

## 总体设计

Epic 7 的增强能力围绕两个方向展开：后台增强和交互体验增强。后台增强包括课程 CRUD、统计图表和统一异常处理；交互体验增强主要是发布页拖拽式 Markdown 导入。整体仍遵循“前后端分离、接口集中、权限后端兜底”的项目结构。

```mermaid
flowchart TB
    A["Epic 7 P1 增强能力"] --> B["后台课程 CRUD"]
    A --> C["后台图表增强"]
    A --> D["全局异常处理"]
    A --> E["拖拽式 Markdown 导入"]
    B --> F["/api/admin/course/**"]
    C --> G["GET /api/admin/stats"]
    D --> H["GlobalExceptionHandler + request.ts"]
    E --> I["NotePublishView + markdownImport.ts"]
    I --> J["FileReader.readAsText UTF-8"]
    J --> K["POST /api/user/note"]
```

### 增强能力时序图

```mermaid
sequenceDiagram
    actor Admin as 管理员
    actor Student as 学生
    participant AdminPage as 后台页面
    participant PublishPage as NotePublishView
    participant Request as request.ts
    participant AdminInterceptor as JwtTokenAdminInterceptor
    participant UserInterceptor as JwtTokenUserInterceptor
    participant Controller as Controller
    participant Service as Service
    participant Mapper as MyBatis Mapper
    participant Handler as GlobalExceptionHandler
    participant DB as MySQL

    Admin->>AdminPage: 课程管理或查看统计
    AdminPage->>Request: 调用 /admin/course 或 /admin/stats
    Request->>AdminInterceptor: 携带后台 Token
    AdminInterceptor->>Controller: 管理员校验通过后放行
    Controller->>Service: 执行后台业务
    Service->>Mapper: 查询或写入
    Mapper->>DB: 执行 SQL
    DB-->>Mapper: 返回结果
    Mapper-->>Service: 返回数据
    Service-->>Controller: 返回业务结果
    Controller-->>Request: Result.success
    Request-->>AdminPage: 渲染页面

    Student->>PublishPage: 拖拽 Markdown 文件
    PublishPage->>PublishPage: 校验扩展名、大小并读取 UTF-8 文本
    Student->>PublishPage: 点击发布
    PublishPage->>Request: POST /user/note
    Request->>UserInterceptor: 携带普通用户 Token
    UserInterceptor->>Controller: 登录校验通过后放行
    Controller->>Service: 发布笔记
    alt 业务异常
        Service--xHandler: 抛出 BusinessException
        Handler-->>Request: Result.error(message)
        Request-->>PublishPage: 显示错误提示
    else 正常完成
        Service->>DB: 写入 note
        DB-->>Service: 新笔记 ID
        Service-->>Controller: NoteCreateResponse
        Controller-->>Request: Result.success
        Request-->>PublishPage: 跳转详情页
    end
```

## 数据库设计

### course 表

| 字段 | 说明 |
| --- | --- |
| `id` | 课程主键 |
| `name` | 课程名称 |
| `department` | 院系 |
| `create_time` | 创建时间 |
| `update_time` | 更新时间 |

课程表存在 `uk_course_name_department(name, department)` 唯一约束，用于避免同一院系下课程名称重复。后台新增和修改课程时，Service 层会进行重复校验；数据库唯一约束作为最后兜底。

### note 表

| 字段 | 说明 |
| --- | --- |
| `id` | 笔记主键 |
| `title` | 笔记标题 |
| `content` | Markdown 正文 |
| `course_id` | 关联课程 ID |
| `user_id` | 作者 ID |
| `view_count` | 浏览量 |

后台删除课程前会统计 `note.course_id` 的关联数量。若课程下仍有笔记，则拒绝删除，避免破坏笔记数据完整性。拖拽导入 Markdown 后，最终发布仍写入 `note.content`。

### user、comment 表

后台图表统计会读取 `user`、`note`、`comment`、`course` 表聚合数据。Epic 7 不新增统计快照表，也不新增异常日志表或导入记录表。

## 详细设计

### Story 7.1 后台课程 CRUD

后端 `AdminCourseController` 提供课程分页查询、院系列表查询、新增、修改和删除接口。`AdminCourseServiceImpl` 使用 PageHelper 做分页，新增和修改时校验课程名称、院系和重复数据，删除时通过 `countNotesByCourseId(id)` 检查课程是否有关联笔记。

前端 `AdminCoursesView.vue` 提供课程名称筛选、分页、新增、编辑、删除和前端批量删除。批量删除没有独立后端接口，而是前端逐条调用 `adminDeleteCourse(course.id)`，再汇总成功和失败结果。

### Story 7.2 更丰富的后台图表

当前代码已经具备基础后台统计和一个课程笔记分布柱状图。`AdminStatsServiceImpl.getStats()` 聚合用户总数、笔记总数、评论总数、总浏览量和按笔记数量排序的前 8 门课程。前端 `DashboardView.vue` 使用统计卡片展示概览，并用 `BaseChart.vue` 渲染课程笔记分布。

需要注意的是，Story 目标中的“更多趋势图和分布图”尚未完整落地。当前没有 `/api/admin/stats/trends`，也没有按日期、周或月聚合的新增用户、笔记、评论、浏览趋势图。

### Story 7.3 全局异常处理优化

后端已经有 `GlobalExceptionHandler` 和 `BusinessException`。全局异常处理覆盖业务异常、参数校验异常、唯一约束冲突、Redis 连接异常、邮件异常和兜底异常，并统一返回 `Result.error(message)`。

前端 `request.ts` 使用 Axios 响应拦截器统一处理：

- `Result.code !== 1`：显示后端 `message` 并抛出错误。
- HTTP `401`：清理登录态并跳转登录页。
- HTTP `403`：显示无权限提示。
- 普通请求失败：显示网络或服务异常提示。
- `silentError`：允许页面自行处理错误提示。

当前异常处理仍属于“可用但不完整”的阶段：没有稳定错误码枚举，没有 `errorCode` 字段，没有请求链路 ID，也没有按业务类型设置不同 HTTP 状态码。

### Story 7.4 拖拽式 Markdown 导入

拖拽导入完全在前端完成。`NotePublishView.vue` 维护导入状态和拖拽状态，导入区域绑定 `dragover`、`dragleave`、`drop` 事件。用户拖入文件后，页面调用 `validateMarkdownFile(file)` 校验扩展名和大小，再使用 `FileReader.readAsText(file, 'UTF-8')` 读取文本。

读取成功后，Markdown 正文写入 `form.content`；如果标题为空，则通过 `getMarkdownTitleFromFileName(file.name)` 从文件名生成标题。用户点击发布时，仍调用既有 `createNote()`，后端通过 `POST /api/user/note` 保存笔记。

## 关键代码

### 后台课程接口

```java
@GetMapping
public Result<PageResult<Course>> list(CoursesPageQueryDTO query) {
    return Result.success(adminCourseService.list(query));
}

@PostMapping("/add")
public Result<Void> add(@Valid @RequestBody CourseDTO courseDTO) {
    adminCourseService.add(courseDTO);
    return Result.success();
}

@PutMapping("/{id}")
public Result<Void> update(@PathVariable Integer id, @Valid @RequestBody CourseDTO courseDTO) {
    adminCourseService.update(id, courseDTO);
    return Result.success();
}

@DeleteMapping("/{id}")
public Result<Void> delete(@PathVariable Integer id) {
    adminCourseService.delete(id);
    return Result.success();
}
```

### 删除课程前检查关联笔记

```java
Integer noteCount = adminCourseMapper.countNotesByCourseId(id);
if (noteCount != null && noteCount > 0) {
    throw new BusinessException("该课程下存在笔记，无法删除");
}

int affectedRows = adminCourseMapper.delete(id);
if (affectedRows == 0) {
    throw new BusinessException("课程不存在");
}
```

### 后台统计聚合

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

### 全局异常处理

```java
@ExceptionHandler(BusinessException.class)
public Result<Void> handleBusinessException(BusinessException ex) {
    return Result.error(ex.getMessage());
}

@ExceptionHandler(DuplicateKeyException.class)
public Result<Void> handleDuplicateKeyException(DuplicateKeyException ex) {
    return Result.error("数据已存在");
}

@ExceptionHandler(Exception.class)
public Result<Void> handleException(Exception ex) {
    log.error("服务器异常", ex);
    return Result.error("服务器异常");
}
```

### 前端统一响应处理

```ts
if (response.status === 401) {
  clearAuthByRequestUrl(response.config.url)
  router.push(loginPath)
  return Promise.reject(new Error('登录已过期，请重新登录'))
}

if (response.status === 403) {
  ElMessage.error('无权限访问')
  return Promise.reject(new Error('无权限访问'))
}

if (result.code !== 1) {
  if (!silentError) {
    ElMessage.error(result.message || '请求失败')
  }
  return Promise.reject(new Error(result.message || '请求失败'))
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

### 拖拽导入读取

```ts
const handleDrop = (event: DragEvent) => {
  isDragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) {
    importMarkdownFile(file)
  }
}

const reader = new FileReader()
reader.onload = () => {
  const content = typeof reader.result === 'string' ? reader.result : ''
  if (!content.trim()) {
    ElMessage.error('Markdown 文件内容为空')
    return
  }
  form.content = content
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
| 管理员分页查询课程 | 返回课程分页数据 |
| 新增合法课程 | 新增成功并刷新课程列表 |
| 新增重复课程 | 返回重复或“数据已存在”提示 |
| 修改课程为重复名称和院系 | 返回业务错误 |
| 删除无关联笔记课程 | 删除成功 |
| 删除有关联笔记课程 | 返回“该课程下存在笔记，无法删除” |
| 后台首页加载统计 | 展示统计卡片和课程柱状图 |
| 提交非法参数 | 返回统一中文校验提示 |
| 学生访问后台课程接口 | 返回 `403` |
| 拖入 `.md` 文件 | 正文回填编辑器 |
| 拖入非法扩展名文件 | 显示扩展名错误 |
| 拖入超过 2MB 文件 | 显示大小限制错误 |
| 导入后发布笔记 | 复用 `POST /api/user/note` 保存成功 |

### 总结

Epic 7 在不改变主架构的前提下补齐了几项实用增强：后台课程管理让管理员可以维护基础课程数据；后台统计图表提供了可视化概览；全局异常处理让错误返回和前端提示更统一；拖拽式 Markdown 导入改善了笔记发布体验。

当前仍有部分未完成边界：后台图表没有趋势接口和更多维度图表；异常体系没有稳定错误码、链路 ID 和更细 HTTP 状态码；Markdown 导入不保存原始文件名和导入记录。这些保留为后续增强项，不影响当前课程项目的最小演示闭环。

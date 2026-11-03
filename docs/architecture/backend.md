# 后端架构

## 目的

记录当前后端实现形态，以及后续后端工作应遵循的分层规则与当前代码现实。

## 何时阅读

在新增控制器、Mapper、Service、拦截器、异常处理器或复杂 SQL 功能前阅读。

## 事实来源

整理自 `backend/src/main/java`、`backend/src/main/resources` 以及当前 Mapper XML 文件。

## 最后更新

已根据当前代码实现进度更新到 2026-08-11；本轮修正手写 AC 自动机、内容合规风险分级、Service 接口依赖和运行时重载边界的文档漂移。

## 当前后端技术栈

- Java 21+
- `org.backend` 包下的 Spring Boot 应用
- MyBatis
- MySQL
- Flyway 数据库迁移
- JWT 工具与登录拦截基础设施
- 统一 `Result` 响应包装
- 手写 Aho-Corasick 自动机、OpenCC4J 繁简转换与 Pinyin4j 拼音转换

## 当前已落地模块

### 控制器

当前已存在以下控制器：

- `CourseController`
- `NoteController`
- `CommentController`
- `LoginController`
- `AdminStatsController`
- `AdminNoteController`
- `AdminCommentController`
- `AdminTestController`
- `AuthTestController`
- `UserController`

### Service

当前已存在以下服务层结构：

- `CourseService` / `CourseServiceImpl`
- `NoteService` / `NoteServiceImpl`
- `NoteCacheService`
- `CommentService` / `CommentServiceImpl`
- `ContentComplianceService` / `ContentComplianceServiceImpl`
- `UserService` / `UserServiceImpl`
- `AdminStatsService` / `AdminStatsServiceImpl`

### Mapper

当前已存在：

- `CourseMapper`
- `NoteMapper`
- `CommentMapper`
- `AdminMapper`
- `UserMapper`
- 对应 XML：
  - `CourseMapper.xml`
  - `NoteMapper.xml`
  - `CommentMapper.xml`
  - `AdminMapper.xml`
  - `UserMapper.xml`

### 认证基础设施

当前已存在：

- `JwtTokenUserInterceptor`
- `JwtTokenAdminInterceptor`
- `JwtUtils`
- `AuthTokenResolver`
- `UserContextHolder`
- `CurrentUser`
- `PasswordConfig`
- `GlobalExceptionHandler`
- `BusinessException`

### 内容合规基础设施

当前已存在：

- `SensitiveWordMatcher`：项目内手写 Trie、fail 指针和输出状态，构建后只读并支持多请求复用
- `ComplianceTextNormalizer`：生成规范化文本与拼音文本
- `ComplianceMatchType`：区分 `CANONICAL`、`PINYIN` 命中通道
- `ComplianceRiskLevel`：当前区分 `HIGH`、`MEDIUM` 和 `NONE`
- `ComplianceDetectionResult`：仅返回命中状态、通道和风险等级，不保存具体敏感词
- `ContentComplianceServiceImpl.ComplianceRuntime`：以不可变 record 保存 normalizer 与两套 matcher，通过 `volatile` 引用原子替换完整运行时快照
- `classpath:compliance/sensitive-words.txt`：演示敏感词表
- `classpath:compliance/split-character-map.txt`：配置型拆字替换表
- `classpath:compliance/variant-character-map.txt`：异体字和形近字替换表

当前 AC 自动机分为两个独立通道：

- 规范化通道：HTML 字符实体解码 → Unicode NFKC → 繁体转简体 → 小写化 → 清理软噪声并保留强边界 → 拆字/变体最长优先替换 → AC 匹配
- 拼音通道：规范化文本 → 无声调、无分隔符拼音 → AC 匹配

`ComplianceRuntime` 在所有词表、映射和 matcher 构建成功后才替换 `volatile runtime`。如果重载过程抛出异常，旧 runtime 不会被部分覆盖。

### 异常处理

`GlobalExceptionHandler` 当前覆盖以下异常并统一返回 `Result<Void>` 格式：

- `BusinessException` → 业务异常消息直出
- `MethodArgumentNotValidException` / `BindException` / `ConstraintViolationException` → 取首个字段校验消息
- `HttpRequestMethodNotSupportedException` → "请求方法不被支持"
- `MethodArgumentTypeMismatchException` → "请求参数类型不正确"
- `HttpMessageNotReadableException` → "请求体格式不正确"
- `HttpMediaTypeNotSupportedException` → "请求格式不被支持"
- `MissingServletRequestParameterException` → "缺少必需的请求参数：xxx"
- `MissingServletRequestPartException` → "缺少必需的请求体部分：xxx"
- `MaxUploadSizeExceededException` → "上传文件大小超出限制"
- `NoHandlerFoundException` → "请求的资源不存在"（依赖 `application.yml` 中 `spring.mvc.throw-exception-if-no-handler-found=true` 与 `spring.web.resources.add-mappings=false`）
- `DuplicateKeyException` → "数据已存在"
- `RedisConnectionFailureException` → "验证码服务暂时不可用，请稍后重试"
- `MailException` → "邮件服务暂时不可用，请稍后重试"
- 兜底 `Exception` → 生成 8 位短 traceId 写日志，响应消息追加 `（错误编号：xxx）` 便于用户截图回报

`JwtTokenUserInterceptor` / `JwtTokenAdminInterceptor` 鉴权失败时仍由 `AuthResponseWriter` 直接写 JSON 响应（不进入 advice 链），文案与前端 `request.ts` 中 `handleAuthErrorStatus` 保持同一中文风格："登录已过期，请重新登录" / "后台登录已过期，请重新登录" / "没有权限访问该资源"。

## 当前已落地流程

### 课程查询流程

- `GET /api/course`
- Controller：`CourseController`
- Service：`CourseServiceImpl`
- Mapper：`CourseMapper`
- SQL：`CourseMapper.xml`

### 登录流程

- `POST /api/user/login`
- Controller：`LoginController`
- DTO：`LoginRequest`
- Service：`UserServiceImpl`
- 返回：`LoginResponse`
- 密码：BCrypt 校验

### 注册流程

- `POST /api/user/register`
- Controller：`UserController`
- DTO：`RegisterRequest`
- Service：`UserServiceImpl`
- Mapper：`UserMapper`
- SQL：`UserMapper.xml`
- 请求字段：`username`、`email`、`password`
- 注册成功返回：`LoginResponse`
- 密码：BCrypt 哈希后写入
- 默认值：`role = 0`，头像由后端写入默认头像

### 笔记分页列表流程

- `GET /api/note`
- Controller：`NoteController`
- DTO：`NotePageQueryParam`
- Service：`NoteServiceImpl`
- Mapper：`NoteMapper`
- SQL：`NoteMapper.xml`
- 缓存：`NoteServiceImpl` 会先规范化分页参数，再委托 `NoteCacheService.list()` 通过 Spring Cache 写入 `note:list`
- 返回：`PageResult<NoteListItemVO>`，列表项不包含 `content` Markdown 正文

### 顶部笔记后端分页搜索流程

- `GET /api/note/search`
- Controller：`NoteController`
- DTO：`NoteSearchQueryParam`
- Service：`NoteServiceImpl`
- Mapper：`NoteMapper`
- SQL：`NoteMapper.xml`
- 缓存：规范化 `keyword`、`page`、`pageSize` 后，通过 `NoteCacheService.search()` 写入 `note:search`
- 参数：`keyword`、`page`、`pageSize`
- 返回：`PageResult<NoteSearchItemVO>`，搜索结果包含标题、正文、课程、作者、浏览量和创建时间
- 匹配范围：`note.title`、`note.content`、`user.username`
- 该接口用于前端顶部搜索，不调用详情逻辑，不递增 `note.view_count`

### 笔记详情流程

- `GET /api/note/{id}`
- Controller：`NoteController`
- Service：`NoteServiceImpl`
- Mapper：`NoteMapper`
- SQL：`NoteMapper.xml`
- 返回：`NoteDetailVO`，包含 Markdown 正文、课程名、作者名、浏览量和时间字段
- 访问详情前会先执行 `incrementViewCount(id)`，不存在的笔记返回 `Result.error("笔记不存在")`

### 笔记发布流程

- `POST /api/user/note`
- Controller：`UserNoteController`
- DTO：`NoteCreateRequest`
- Service：`NoteServiceImpl`
- Mapper：`NoteMapper`、`CourseMapper`
- SQL：`NoteMapper.xml`、`CourseMapper.xml`
- 登录：命中 `JwtTokenUserInterceptor`，从 `UserContextHolder` 读取当前用户 ID
- 校验：`title`、`content`、`courseId` 必填，课程必须存在；课程校验通过后检测标题与 Markdown 正文内容合规性
- 合规边界：调用 `NoteMapper.insert()` 前执行，标题与正文共享同一内容合规服务
- 写入：`note.title`、`note.content`、`note.user_id`、`note.course_id`、`view_count = 0`、`create_time`、`update_time`
- 返回：`NoteCreateResponse`，包含新建笔记 ID
- 状态：后端实现已落地，并已通过前后端联调验收

### 笔记编辑流程

- `GET /api/user/note/{id}/edit`
- `PUT /api/user/note/{id}`
- Controller：`UserNoteController`
- DTO：`NoteUpdateRequest`
- Service：`NoteServiceImpl`
- Mapper：`NoteMapper`、`CourseMapper`
- SQL：`NoteMapper.xml`、`CourseMapper.xml`
- 登录：`GET /api/user/note/{id}/edit` 与 `PUT /api/user/note/{id}` 均命中 `JwtTokenUserInterceptor`
- 回显：`editDetail(id)` 查询 `NoteDetailVO`，校验当前用户是笔记作者，不递增浏览量
- 更新：`update(id, request)` 校验当前用户、笔记存在性、作者归属和课程存在性，再检测新的 Markdown 正文内容合规性
- 合规边界：调用 `NoteMapper.update()` 前执行；命中时不修改原笔记
- 写入：更新 `note.title`、`note.content`、`note.course_id`、`note.update_time`
- 状态：前后端联调已确认编辑回显和编辑保存均正常

### 评论列表查询流程

- `GET /api/note/{noteId}/comments`
- Controller：`CommentController`
- Service：`CommentServiceImpl`
- Mapper：`CommentMapper`
- SQL：`CommentMapper.xml`
- 访问：公开可访问，不要求登录
- 校验：`noteId` 必须为正整数，目标笔记必须存在
- 缓存：按 `noteId` 写入 `note:comments`；评论新增、管理员删评、笔记删除时同步失效
- 返回：`List<CommentItemVO>`，包含评论 ID、笔记 ID、评论作者 ID、评论作者用户名、评论内容和创建时间
- 排序：按 `create_time asc, id asc` 稳定返回
- 状态：后端查询链路已落地；前端详情页评论区已接入并具备评论区 UI

### 评论发布流程

- `POST /api/user/comments`
- Controller：`UserCommentController`
- DTO：`CommentCreateRequest`
- Service：`CommentServiceImpl`
- Mapper：`CommentMapper`、`NoteMapper`
- SQL：`CommentMapper.xml`、`NoteMapper.xml`
- 登录：命中 `JwtTokenUserInterceptor`，从 `UserContextHolder` 读取当前用户 ID
- 校验：`noteId` 必填且为正整数、`content` 必填且最大 500 字符、目标笔记必须存在；评论 trim 和非空校验后执行内容合规检测
- 合规边界：调用 `CommentMapper.insert()` 前执行
- 写入：`comment.note_id`、`comment.user_id`、`comment.content`、`comment.create_time`、`comment.update_time`
- 返回：`CommentItemVO`，包含新建评论的最小展示字段集合
- 状态：后端发布链路已落地；前端评论输入、提交与成功后刷新交互已接入

### 内容合规检测流程

当前调用链为：

1. `NoteServiceImpl` 或 `CommentServiceImpl` 完成登录、资源存在性、作者归属和基础字段校验。
2. 笔记创建 / 更新分别校验标题与正文，评论创建校验评论正文，统一调用 `ContentComplianceService.validate(content)`。
3. `ComplianceTextNormalizer` 同时保留原始 Markdown 与去除链接目标、HTML 标签后的可见文本表示，再生成 canonical 与 pinyin 两个检测通道。
4. 两个 `SensitiveWordMatcher` 使用项目内手写、只读的 AC 自动机完成匹配。
5. `CANONICAL` 命中返回 `HIGH`，`PINYIN` 命中返回 `MEDIUM`。
6. `CANONICAL/HIGH` 直接抛出 `BusinessException("内容包含敏感词，请修改后再提交")`；`PINYIN/MEDIUM` 当前只记录候选，不直接拒绝写入。
7. `GlobalExceptionHandler` 将异常映射为 `code = 0`、`errorCode = BUSINESS_ERROR` 的统一 `Result`。

日志和配置加载异常只保留安全摘要，不记录具体命中词、用户完整正文、配置路径、映射 key 或底层异常消息。除 `@PostConstruct` 启动加载外，管理员可通过 `POST /api/admin/content-compliance/reload` 触发运行期原子重载，并通过不会等待重载 I/O 的 `GET /api/admin/content-compliance/status` 查看当前 runtime 版本、加载时间、词条计数、重载成功/失败次数和最近失败时间；接口不返回具体敏感词或映射内容。

### 登录态验证流程

- 用户端接口命中 `JwtTokenUserInterceptor`
- `AuthTokenResolver` 从请求解析 Token
- `JwtUtils` 解析 `userId` 与 `role`
- `UserContextHolder` 保存当前用户上下文
- 请求结束后清理上下文

### 后台统计流程

- `GET /api/admin/stats`、`GET /api/admin/stats/timeline`、`GET /api/admin/stats/top-users`、`GET /api/admin/stats/content-health`
- Controller：`AdminStatsController`（4 个只读端点：`overview / timeline / topUsers / contentHealth`）
- Service：`AdminStatsServiceImpl`（`range` ∈ `{7,14,30}` 白名单校验，`limit` 默认 5、上限 20；timeline 在应用层补齐缺失日期为 0）
- Mapper：`AdminMapper`
- SQL：`AdminMapper.xml`（`countNewUsersByDay` / `countNewNotesByDay` / `countNewCommentsByDay` / `listTopActiveUsers` / `avgViewsPerNote` / `activeUserCountSince`）
- 保护：命中 `JwtTokenAdminInterceptor`
- 缓存：统计结果通过 Spring Cache 写入 `adminStats`，key 分别为 `'overview'`、`'timeline:' + #range`、`'topUsers:' + #limit`、`'contentHealth'`；笔记/评论/用户写路径的 `@CacheEvict` 已切换为 `allEntries = true`，确保新增缓存项随写操作一并失效
- 返回：`AdminStatsVO` / `List<AdminStatsTimelinePointVO>` / `List<AdminStatsTopUserVO>` / `AdminStatsContentHealthVO`，全部使用 `Result<T>` 泛型包装
- 状态：前后端主链路已落地；后台仪表盘已扩展为 KPI 卡片 + 内容增长趋势 + Top 活跃用户 + 课程分布 + 内容健康度的四段式工作区

### 管理员删除笔记流程

- `DELETE /api/admin/note/{id}`
- Controller：`AdminNoteController`
- Service：`NoteServiceImpl.adminDelete()`
- Mapper：`NoteMapper`
- 保护：命中 `JwtTokenAdminInterceptor`
- 校验：`id` 必须为正整数，目标笔记必须存在
- 返回：`Result.success()`
- 状态：后台笔记管理页已接入真实删除操作

### 后台课程管理流程

- `GET /api/admin/course`
- `GET /api/admin/course/departments`
- `POST /api/admin/course/add`
- `PUT /api/admin/course/{id}`
- `DELETE /api/admin/course/{id}`
- Controller：`AdminCourseController`
- Service：`AdminCourseServiceImpl`
- Mapper：`AdminCourseMapper`
- 保护：命中 `JwtTokenAdminInterceptor`
- 列表返回：`PageResult<Course>`，支持按课程名称筛选
- 院系列表返回：数据库 `course.department` 去重后的 `List<String>`，用于后台新增课程弹窗的院系下拉选择
- 新增课程：写入课程名称、院系、创建时间和更新时间
- 修改课程：校验 `(name, department)` 组合不能和其他课程重复，更新课程名称、院系和更新时间；重复时返回业务提示
- 删除课程：若该课程下仍有关联笔记，则拒绝删除并返回业务提示

### 后台评论治理流程

- `GET /api/admin/comment`
- `GET /api/admin/comment/note-titles`
- `DELETE /api/admin/comment/{id}`
- Controller：`AdminCommentController`
- Service：`CommentServiceImpl.adminCommentList()`、`CommentServiceImpl.listAdminCommentNoteTitles()`、`CommentServiceImpl.adminDelete()`
- Mapper：`CommentMapper`
- SQL：`CommentMapper.xml`
- 保护：命中 `JwtTokenAdminInterceptor`
- 缓存：后台评论分页列表使用 `admin:comment:list`，标题筛选项使用 `admin:comment:noteTitles`；评论新增、管理员删评、笔记更新/删除、用户删号时同步失效
- 列表返回：`PageResult<AdminCommentItemVO>`，包含评论 ID、笔记 ID、笔记标题、评论作者、评论内容和创建时间
- 删除校验：`id` 必须为正整数，目标评论必须存在
- 状态：后台评论管理页已接入真实筛选、分页和删除交互

## 当前分层现实

- `controller`：已承载 HTTP 映射
- `service` / `service.impl`：已承载课程、笔记、评论和登录相关业务逻辑
- `service.ContentComplianceService` / `service.impl.ContentComplianceServiceImpl`：承载内容检测契约、归一化编排、词库加载和 matcher 运行时切换
- `service.impl.NoteCacheService`：承接需要在参数规范化后执行的缓存查询，避免同类自调用导致 `@Cacheable` 失效
- `mapper` + XML：已承载数据库访问
- `entity` / `dto` / `vo`：已开始区分实体、请求 DTO 和返回对象
- `interceptor` / `utils`：已承载认证与通用能力

## 当前缓存现实

- 已启用 Spring Cache + Redis，当前缓存键覆盖 `course`、`note:list`、`note:search`、`note:comments`、`adminStats`、`user:stats`、`user:notes`、`user:collections`、`admin:comment:list`、`admin:comment:noteTitles`
- 笔记创建、编辑、删除、管理员删笔记、评论创建、管理员删评、用户删号等写路径已补齐缓存失效
- `OAuthController`、`OAuthConfig`、`EmailVerificationServiceImpl`、`UserServiceImpl` 当前增加了局部 `@Lazy` 依赖注入，用于降低 Redis / Mail / OAuth 相关初始化耦合

## 配置事实

`application.yml` 当前体现出以下事实：

- 数据源连接到 MySQL `notes` schema
- 已配置 Flyway，迁移目录为 `classpath:db/migration`，当前基线脚本为 `V1__init_schema.sql`
- 已开启 `useUnicode=true` 和 `characterEncoding=utf-8`
- 已开启 MyBatis 驼峰映射
- 已配置 JWT `secret` 和 `expiration`
- JWT 签名密钥需通过环境变量提供，未配置时应用启动会直接失败
- 已配置 multipart 上传大小限制，虽然当前尚无正式上传接口
- 已配置 `notepia.content-compliance.*`，支持覆盖敏感词表、拆字映射、形近字映射位置和拼音关键词最小长度；映射 key 冲突和规范化后空词表会拒绝发布新 runtime
- 默认配置资源位于 `classpath:compliance/`，全部按 UTF-8 读取；空行和 `#` 注释会被忽略

## 当前后端缺口

相对 PRD / MVP 目标，当前后端主功能已完成；剩余可选增强为：

- 若未来新增学生侧评论删除能力，需要继续补 Service 层作者归属校验
- 若课程展示需要更完整答辩证据，可继续补异常场景端到端截图、后台课程 CRUD controller 测试和 AI grounding guardrails
- 内容合规专项测试已覆盖 matcher、HTML 实体、Unicode/繁简/符号/拆字归一化、fail-closed 重载，以及笔记和评论拒绝写入与安全放行路径
- Story 8.2 已落地运行期管理端重载入口、非阻塞只读 runtime 状态、成功/失败计数、失败日志脱敏、管理员鉴权、确定性并发原子切换测试和运维说明，独立 review 已完成
- 超长 Markdown 的分块扫描与执行预算已记录为 deferred work，当前仍采用整段规范化与检测

## 当前约束与规则

- 继续使用 Java + Spring Boot + MyBatis
- 复杂联表和统计优先使用 MyBatis XML
- 登录校验与权限边界放在后端，不依赖前端隐藏
- 资源归属校验应落在 Service 层
- 管理员保护应逐步独立于普通登录校验，形成 `/api/admin/**` 统一守卫

## 建议的后续演进顺序

1. 保持当前 MVP 稳定，进入演示 / 答辩回归阶段
2. 继续补齐评论删除、AI grounding guardrails、后台课程 CRUD 测试等非阻塞增强项时，先生成新的 Story 文件
3. 新增任何 API、权限或 schema 变化时，同步更新 API 合同、权限矩阵和数据结构文档

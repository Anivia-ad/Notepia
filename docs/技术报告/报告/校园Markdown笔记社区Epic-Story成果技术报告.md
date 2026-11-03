## 4.4 具体功能实现

本文档根据当前项目代码进程、`/docs` 下 Epic / Story 文档以及 Playwright MCP 截图结果整理。报告按 Epic 和 Story 分类说明业务目标、展示正常成果图，并给出对应技术实现细节。AI 对话部分和思维导图生成部分按本次要求不附截图。

### Epic 1：认证与授权基础

本 Epic 负责建立系统身份识别与权限边界。普通学生通过前台登录进入课程、笔记、评论和个人中心能力；管理员通过独立后台登录进入治理空间。后端以 JWT、请求上下文和拦截器保证写操作、后台接口与资源归属校验不依赖前端按钮隐藏。

#### Story 1.1 登录接口与 JWT 签发

该 Story 的业务是支持普通用户和管理员分别完成账号密码登录。普通用户登录后进入前台学习社区，管理员登录后进入后台治理空间，登录成功后前端保存带有 `userId`、`role` 和 token 的登录态。

![普通用户登录效果图](../../效果截图/Epic1-认证与授权基础/Story1.1-普通用户登录-效果图.png)

<p align="center">图1-1-1 普通用户登录效果图</p>

![管理员登录效果图](../../效果截图/Epic1-认证与授权基础/Story1.1-管理员登录-效果图.png)

<p align="center">图1-1-2 管理员登录效果图</p>

技术实现上，后端通过 `POST /api/user/login` 和 `POST /api/admin/login` 接收账号密码，使用 BCrypt 校验密码并签发 JWT。前端普通登录页写入 `loginUser`，后台登录页写入 `adminUser`，路由守卫和请求拦截器再基于本地登录态追加鉴权请求头。

#### Story 1.2 后端登录态解析与权限基础设施

该 Story 的业务是让登录态在后端可被统一识别。用户进入发布笔记等受保护页面时，系统能够识别当前用户身份，并为后续发布、编辑、评论等写操作提供用户上下文。

![后端登录态解析与权限基础设施效果图](../../效果截图/Epic1-认证与授权基础/Story1.2-后端登录态解析与权限基础设施-效果图.png)

<p align="center">图1-2-1 后端登录态解析与权限基础设施效果图</p>

技术实现上，`JwtTokenUserInterceptor` 解析 `Authorization: Bearer <token>`，将 `userId` 和 `role` 写入 `UserContextHolder`。用户侧 `/api/user/**` 写接口统一从上下文读取当前用户，不信任前端提交的作者 ID。

#### Story 1.3 `/api/admin/**` 管理员保护基础链路

该 Story 的业务是保护后台接口和后台页面，确保只有管理员能进入后台仪表盘、笔记治理、评论治理和课程管理等能力。

![管理员正常访问后台效果图](../../效果截图/Epic1-认证与授权基础/Story1.3-admin接口管理员保护-管理员正常访问效果图.png)

<p align="center">图1-3-1 管理员正常访问后台效果图</p>

技术实现上，后台路由使用 `meta.requireAdmin` 与 `isAdminLoggedIn()` 做前端体验保护；后端通过 `JwtTokenAdminInterceptor` 对 `/api/admin/**` 做强制校验，未登录返回 `401`，非管理员返回 `403`，管理员请求才进入控制器。

#### Story 1.4 笔记与评论归属校验

该 Story 的业务是保证学生只能编辑和删除自己的笔记，评论发布也只能绑定当前登录用户，防止通过篡改请求参数冒充他人。

![笔记与评论归属校验效果图](../../效果截图/Epic1-认证与授权基础/Story1.4-笔记与评论归属校验-效果图.png)

<p align="center">图1-4-1 笔记与评论归属校验效果图</p>

技术实现上，笔记编辑、删除在 Service 层通过笔记 ID 查询作者 ID，再与 `UserContextHolder` 中的当前用户 ID 对比。评论发布同样由后端写入当前用户 ID，管理员治理接口单独走 `/api/admin/**` 权限链路。

### Epic 2：课程与笔记公开浏览闭环

本 Epic 负责面向所有访问者的公开浏览能力，包括课程列表、笔记分页、笔记详情和浏览量记录。它形成系统最基础的可演示闭环：从课程进入笔记列表，再进入 Markdown 详情页。

#### Story 2.1 课程列表前后端联通

该 Story 的业务是展示课程目录，让课程成为笔记归属和筛选维度。

![课程列表前后端联通效果图](../../效果截图/Epic2-课程与笔记公开浏览闭环/Story2.1-课程列表前后端联通-效果图.png)

<p align="center">图2-1-1 课程列表前后端联通效果图</p>

技术实现上，前端 `/courses` 调用 `GET /api/course`，通过课程卡片展示课程名称和院系，并将“查看笔记”入口路由到 `/notes?courseId={id}`。后端 `CourseController` 返回数据库课程列表。

#### Story 2.2 笔记列表接口与分页

该 Story 的业务是提供笔记广场，支持用户按分页浏览平台公开笔记。

![笔记列表接口与分页效果图](../../效果截图/Epic2-课程与笔记公开浏览闭环/Story2.2-笔记列表接口与分页-效果图.png)

<p align="center">图2-2-1 笔记列表接口与分页效果图</p>

技术实现上，后端 `GET /api/note` 使用 `PageResult` 返回 `total` 和 `rows`，MyBatis XML 联表查询课程、作者和浏览量等列表信息。前端 `/notes` 读取分页参数并渲染笔记卡片和分页控件。

#### Story 2.3 笔记详情页与详情接口

该 Story 的业务是让用户阅读单篇笔记的完整 Markdown 正文，同时查看课程、作者、发布时间等元信息。

![笔记详情页与详情接口效果图](../../效果截图/Epic2-课程与笔记公开浏览闭环/Story2.3-笔记详情页与详情接口-效果图.png)

<p align="center">图2-3-1 笔记详情页与详情接口效果图</p>

技术实现上，后端 `GET /api/note/{id}` 返回 `NoteDetailVO`，包含正文、课程、作者、浏览量和时间字段。前端详情页使用 `md-editor-v3` 的 `MdPreview` 渲染 Markdown，并保留代码块、表格等富文本展示能力。

#### Story 2.4 笔记浏览量支持

该 Story 的业务是在用户访问详情页时记录浏览次数，为热门内容和后台统计提供基础指标。

![笔记浏览量支持效果图](../../效果截图/Epic2-课程与笔记公开浏览闭环/Story2.4-笔记浏览量支持-效果图.png)

<p align="center">图2-4-1 笔记浏览量支持效果图</p>

技术实现上，详情服务读取有效笔记时先递增 `note.view_count`，再返回包含最新 `viewCount` 的详情数据。不存在的笔记不会更新浏览量，后台统计继续复用同一字段作为总浏览量口径。

### Epic 3：笔记创作与 Markdown 导入

本 Epic 负责学生侧内容生产能力，包括发布、编辑、删除和 Markdown 文件导入。它把公开浏览扩展为社区内容闭环：学生能把课堂笔记整理为 Markdown 并发布到课程维度下。

#### Story 3.1 发布笔记接口

该 Story 的业务是让登录学生提交标题、课程和 Markdown 正文，创建一篇新的课程笔记。

![发布笔记接口效果图](../../效果截图/Epic3-笔记创作与Markdown导入/Story3.1-发布笔记接口-效果图.png)

<p align="center">图3-1-1 发布笔记接口效果图</p>

技术实现上，后端 `POST /api/user/note` 接收 `NoteCreateRequest`，校验标题、正文和课程 ID，并从登录上下文读取作者 ID。写入成功后返回新笔记 ID，前端再跳转到详情页。

#### Story 3.2 编辑自己的笔记

该 Story 的业务是学生可以回到自己的笔记进行内容修订，并保持课程归属、标题和正文可更新。

![编辑自己的笔记效果图](../../效果截图/Epic3-笔记创作与Markdown导入/Story3.2-编辑自己的笔记-效果图.png)

<p align="center">图3-2-1 编辑自己的笔记效果图</p>

技术实现上，`GET /api/user/note/{id}/edit` 返回编辑回显数据且不递增浏览量，`PUT /api/user/note/{id}` 负责保存更新。Service 层在保存前校验当前用户是否为笔记作者。

#### Story 3.3 删除自己的笔记

该 Story 的业务是学生可以在个人笔记列表中删除自己的笔记，删除前需要明确确认，避免误操作。

![删除自己的笔记确认效果图](../../效果截图/Epic3-笔记创作与Markdown导入/Story3.3-删除自己的笔记-确认效果图.png)

<p align="center">图3-3-1 删除自己的笔记确认效果图</p>

技术实现上，前端个人中心调用 `DELETE /api/user/note/{id}`，删除前弹出确认框。后端通过 `selectUserIdById` 校验笔记存在和作者归属，只有当前作者能删除。

#### Story 3.4 前端笔记发布页面

该 Story 的业务是提供完整的发布页面，让用户选择课程、输入标题、编辑 Markdown 正文并暂存草稿。

![前端笔记发布页面效果图](../../效果截图/Epic3-笔记创作与Markdown导入/Story3.4-前端笔记发布页面-效果图.png)

<p align="center">图3-4-1 前端笔记发布页面效果图</p>

技术实现上，`/note/publish` 使用 Element Plus 表单和 `md-editor-v3` 编辑器，课程下拉来自 `GET /api/course`。页面支持本机草稿暂存、取消清理草稿和发布成功后跳转详情。

#### Story 3.5 Markdown 文件导入

该 Story 的业务是让用户把本地 `.md` 或 `.markdown` 文件导入发布页，快速回填编辑器。

![Markdown文件导入效果图](../../效果截图/Epic3-笔记创作与Markdown导入/Story3.5-Markdown文件导入-效果图.png)

<p align="center">图3-5-1 Markdown 文件导入效果图</p>

技术实现上，前端使用 `FileReader.readAsText(file, 'UTF-8')` 读取文件内容，并通过 `validateMarkdownFile` 校验扩展名、大小和空内容。导入只发生在前端，不上传文件到后端。

### Epic 4：评论互动

本 Epic 负责围绕笔记详情页建立讨论能力。公开用户可以查看评论，登录用户可以参与评论，从而让笔记从单向发布变成社区交流。

#### Story 4.1 评论列表查询

该 Story 的业务是在笔记详情页展示评论区，用户可以看到围绕当前笔记的讨论内容。

![评论列表查询效果图](../../效果截图/Epic4-评论互动/Story4.1-评论列表查询-效果图.png)

<p align="center">图4-1-1 评论列表查询效果图</p>

技术实现上，后端 `GET /api/note/{noteId}/comments` 返回 `CommentItemVO` 列表，按创建时间和 ID 稳定排序。前端详情页挂载 `NoteCommentsSection`，处理加载态、空态和失败态。

#### Story 4.2 发表评论

该 Story 的业务是登录用户可以在笔记详情页直接输入并提交评论，提交后评论区刷新。

![发表评论效果图](../../效果截图/Epic4-评论互动/Story4.2-发表评论-效果图.png)

<p align="center">图4-2-1 发表评论效果图</p>

技术实现上，后端 `POST /api/user/comments` 校验 `noteId` 和评论内容，作者 ID 从登录上下文读取。前端评论输入框提交后调用评论 API，并在成功后刷新评论列表。

### Epic 5：管理后台 MVP

本 Epic 负责管理员后台的最小治理能力。管理员可以通过独立后台进入数据概览、笔记治理和评论治理页面，对社区内容进行集中管理。

#### Story 5.1 后台路由与布局

该 Story 的业务是在同一个 Vue 项目中建立后台空间，并与普通前台导航区分。

![后台路由与布局效果图](../../效果截图/Epic5-管理后台MVP/Story5.1-后台路由与布局-效果图.png)

<p align="center">图5-1-1 后台路由与布局效果图</p>

技术实现上，前端注册 `/admin` 父路由和 dashboard、notes、comments、courses 子路由，后台页面使用 `AdminLayout`。公共 `App.vue` 在后台路由下隐藏前台导航。

#### Story 5.2 后台统计接口与仪表盘

该 Story 的业务是让管理员快速查看平台用户数、笔记数、评论数、浏览量和课程分布。

![后台统计接口与仪表盘效果图](../../效果截图/Epic5-管理后台MVP/Story5.2-后台统计接口与仪表盘-效果图.png)

<p align="center">图5-2-1 后台统计接口与仪表盘效果图</p>

技术实现上，后端 `GET /api/admin/stats` 通过 `AdminMapper.xml` 聚合统计数据，前端 `DashboardView.vue` 渲染统计卡片和图表。接口受 `/api/admin/**` 管理员拦截器保护。

#### Story 5.3 管理员删除笔记

该 Story 的业务是管理员可以在后台笔记管理页查看平台笔记，并对违规或无效笔记执行删除治理。

![管理员删除笔记效果图](../../效果截图/Epic5-管理后台MVP/Story5.3-管理员删除笔记-效果图.png)

<p align="center">图5-3-1 管理员删除笔记效果图</p>

技术实现上，后台笔记列表调用管理员 API，删除操作走 `DELETE /api/admin/note/{id}`。后端 `NoteService.adminDelete()` 不要求当前用户是作者，但必须通过管理员权限校验。

#### Story 5.4 管理员删除评论

该 Story 的业务是管理员可以按笔记标题筛选评论，并删除不合适的评论内容。

![管理员删除评论效果图](../../效果截图/Epic5-管理后台MVP/Story5.4-管理员删除评论-效果图.png)

<p align="center">图5-4-1 管理员删除评论效果图</p>

技术实现上，后端提供 `GET /api/admin/comment`、`GET /api/admin/comment/note-titles` 和 `DELETE /api/admin/comment/{id}`。前端后台评论页提供筛选、列表和删除交互。

### Epic 6：AI 学习助手

本 Epic 负责围绕单篇笔记提供 AI 学习辅助能力，包括基于笔记内容的问答、学习总结和思维导图。按本次报告要求，AI 对话部分和思维导图生成部分不附截图。

#### Story 6.1 基于笔记内容的 AI 对话

该 Story 的业务是让登录用户围绕当前笔记向 AI 提问，回答必须基于当前笔记内容和同一会话的短期上下文。

技术实现上，后端提供 `/api/user/note/{id}/ai/sessions/**` 会话接口和 `POST /api/user/note/{id}/ai/sessions/{sessionId}/chat` SSE 流式问答接口。每次调用注入当前笔记 Markdown 正文和最近 12 条成功消息，失败消息不会进入后续模型记忆。

#### Story 6.2 学习总结生成

该 Story 的业务是让用户通过当前笔记 AI 会话直接要求生成学习总结，得到围绕笔记内容的结构化中文输出。

技术实现上，当前总结能力复用 AI 流式问答接口，不单独暴露固定 `/summary` 页面按钮。后端仍以当前笔记正文作为 grounding 上下文，前端通过 AI 会话输入总结请求并展示流式返回结果。

#### Story 6.3 笔记思维导图渲染

该 Story 的业务是根据当前笔记生成适合复习的大纲式思维导图。

技术实现上，后端 `POST /api/user/note/{id}/ai/mindmap` 返回可供 Markmap.js 渲染的层级 Markdown。前端 `NoteMindmapPanel.vue` 使用 `markmap-lib` 转换内容，再通过 `markmap-view` 渲染 SVG，并在生成失败时在面板内提示。

### Epic 7：P1 增强能力

本 Epic 负责在 MVP 基础上补充后台课程管理、丰富统计图表、统一异常处理和拖拽式 Markdown 导入体验，提升系统可维护性和演示完整度。

#### Story 7.1 后台课程 CRUD

该 Story 的业务是让管理员维护课程数据，包括新增、编辑、删除和按名称查询课程。

![后台课程CRUD效果图](../../效果截图/Epic7-P1增强能力/Story7.1-后台课程CRUD-效果图.png)

<p align="center">图7-1-1 后台课程 CRUD 效果图</p>

技术实现上，后端提供 `GET /api/admin/course`、`GET /api/admin/course/departments`、`POST /api/admin/course/add`、`PUT /api/admin/course/{id}` 和 `DELETE /api/admin/course/{id}`。删除课程前会校验是否仍有关联笔记。

#### Story 7.2 更丰富的后台图表

该 Story 的业务是扩展后台仪表盘，让管理员看到趋势、活跃用户和内容健康度等更细的运营指标。

![更丰富的后台图表效果图](../../效果截图/Epic7-P1增强能力/Story7.2-更丰富的后台图表-效果图.png)

<p align="center">图7-2-1 更丰富的后台图表效果图</p>

技术实现上，后端扩展 `overview`、`timeline`、`top-users` 和 `content-health` 等统计接口，前端在 dashboard 中组织四段式工作区，并通过图表组件展示趋势和分布。

#### Story 7.3 全局异常处理优化

该 Story 的业务是统一后端异常映射和前端错误反馈，使正常页面加载稳定，异常时也能返回一致结构。本次成果图按要求展示正常页面，不展示错误态。

![全局异常处理优化正常页面效果图](../../效果截图/Epic7-P1增强能力/Story7.3-全局异常处理优化-正常页面效果图.png)

<p align="center">图7-3-1 全局异常处理优化正常页面效果图</p>

技术实现上，后端 `GlobalExceptionHandler` 统一处理业务异常、参数校验异常、数据库约束异常和兜底异常，响应仍使用 `Result` 结构。前端请求层通过 `extractErrorMessage` 提取错误信息，正常请求则保持业务页面稳定渲染。

#### Story 7.4 拖拽式 Markdown 导入

该 Story 的业务是在发布页增强 Markdown 导入体验，用户可以直接拖拽 Markdown 文件到导入区域。

![拖拽式Markdown导入效果图](../../效果截图/Epic7-P1增强能力/Story7.4-拖拽式Markdown导入-效果图.png)

<p align="center">图7-4-1 拖拽式 Markdown 导入效果图</p>

技术实现上，发布页导入区域监听 `dragover`、`dragleave` 和 `drop` 事件，拖入文件后仍复用 Story 3.5 的 `FileReader` 与文件校验逻辑，保持“前端读取、编辑器回填、正常发布”的导入边界。


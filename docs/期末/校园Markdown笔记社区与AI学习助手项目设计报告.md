# 校园 Markdown 笔记社区与 AI 学习助手项目设计报告

## 摘要

本项目面向校园课程学习与复习场景，设计并实现了一个基于前后端分离架构的 Markdown 笔记共享社区与 AI 学习助手系统。系统以课程为组织维度，以 Markdown 笔记为核心内容载体，支持学生用户进行课程浏览、笔记检索、笔记详情阅读、笔记发布、编辑、删除、Markdown 文件导入、评论互动、个人中心管理以及基于当前笔记内容的 AI 问答和思维导图生成。管理员用户可通过同一 Vue 前端项目中的后台路由进入管理端，完成数据概览、笔记治理、评论治理和课程管理等操作。后端采用 Java、Spring Boot、MyBatis、MySQL、Flyway、JWT、Redis、Spring Cache 和 Spring AI 等技术，实现统一接口响应、权限拦截、资源归属校验、数据库迁移、缓存优化、异常处理和 AI 服务编排；前端采用 Vue 3、Vite、TypeScript、Element Plus、Axios、md-editor-v3、ECharts 和 Markmap.js 等技术，实现业务页面、Markdown 编辑预览、统计图表和 AI 交互界面。项目在需求分析、架构设计、数据库建模、接口开发、前后端联调、测试验证和文档整理等方面形成了较完整的课程项目实践，能够满足学生学习资料沉淀、轻量社区交流、AI 辅助复习和管理员内容治理的基本需求。

**关键词**：校园笔记社区；Markdown；前后端分离；Spring Boot；Vue；MyBatis；AI 学习助手；思维导图

## Abstract

This project designs and implements a campus-oriented Markdown note-sharing community with an AI learning assistant based on a separated frontend and backend architecture. The system organizes learning materials by courses and uses Markdown notes as the core content carrier. It supports student users in browsing courses, searching notes, reading note details, publishing, editing and deleting their own notes, importing local Markdown files, posting comments, managing personal profiles, asking AI questions based on the current note, and generating mind maps for review. Administrator users can access the management console within the same Vue frontend project to view platform statistics, moderate notes and comments, and manage course data. The backend is built with Java, Spring Boot, MyBatis, MySQL, Flyway, JWT, Redis, Spring Cache, and Spring AI, providing unified API responses, authentication interception, ownership validation, database migration, cache optimization, global exception handling, and AI orchestration. The frontend is built with Vue 3, Vite, TypeScript, Element Plus, Axios, md-editor-v3, ECharts, and Markmap.js, implementing business pages, Markdown editing and preview, statistical charts, and AI interaction panels. Through requirement analysis, architecture design, database modeling, API development, frontend-backend integration, testing, and documentation, the project forms a complete course-project practice and satisfies the basic needs of learning material accumulation, lightweight community interaction, AI-assisted review, and administrator content governance.

**Keywords**: campus note community; Markdown; frontend-backend separation; Spring Boot; Vue; MyBatis; AI learning assistant; mind map

## 一、项目简介

本项目是一个面向校园学习场景的 Markdown 笔记共享社区与 AI 学习助手系统，项目名称可概括为 Notepia。系统的核心目标是把课程、笔记、评论、个人学习管理、管理员治理和 AI 辅助学习整合到一个前后端分离的课程项目中，使其既具备真实可运行的业务闭环，也能够满足期末课程展示、接口联调、数据库设计和工程实践汇报的需要。

在实际校园学习过程中，学生的复习资料往往分散在聊天记录、本地文件夹、临时文档、网盘和不同平台中。尤其是计算机类课程，学生常使用 Markdown 记录代码片段、公式、章节知识点和复习总结，但这些资料通常只保存在个人电脑上，很难按课程维度共享，也缺少围绕某篇笔记继续讨论、提问和复盘的能力。本项目正是围绕这一痛点设计：以“课程”为组织入口，以“Markdown 笔记”为核心内容，以“评论”和“AI 对话”为学习互动方式，最终形成一个轻量、可演示、可扩展的校园笔记社区。

从技术架构上看，项目坚持前后端分离。后端采用 Java、Spring Boot、MyBatis、MySQL、Flyway、JWT、Redis、Spring Cache、Spring AI 等技术，主要负责业务接口、数据库访问、登录认证、权限校验、AI 调用、缓存和异常处理。前端采用 Vue 3、Vite、TypeScript、Vue Router、Pinia、Element Plus、Axios、md-editor-v3、ECharts、Markmap.js 等技术，主要负责课程浏览、笔记列表、笔记详情、Markdown 编辑、文件导入、评论交互、个人中心、后台管理、AI 会话浮窗和思维导图渲染。后端统一使用 `Result` 响应包装，前端通过 `src/utils/request.ts` 封装请求逻辑，使页面和接口之间保持清晰边界。

本项目的业务模型主要包括用户、课程、笔记、评论、AI 会话、AI 消息和第三方登录绑定等对象。用户分为学生和管理员两类，角色字段采用极简设计，`0` 表示学生，`1` 表示管理员。学生可以浏览课程和公开笔记，可以登录后发布、编辑、删除自己的笔记，也可以在笔记详情页发表评论、使用 AI 学习助手、生成思维导图。管理员可以通过独立后台登录进入管理端，查看统计仪表盘，管理笔记、评论和课程。系统没有引入过重的权限框架，也没有把后台拆成独立前端项目，而是在同一个 Vue 工程内通过路由空间和后端拦截器完成前台、后台的分工。

从项目进度看，当前系统已经不再停留在静态页面或单接口阶段，而是形成了较完整的 MVP 和部分 P1 增强能力。前端已有课程列表、笔记列表、笔记详情、笔记发布、笔记编辑、个人中心、安全设置、后台登录、后台仪表盘、后台笔记管理、后台评论管理、后台课程管理、OAuth 回调、AI 对话和思维导图面板等页面或组件。后端已经实现本地登录、注册、邮箱验证码、GitHub 第三方登录、课程查询、笔记分页、笔记详情、笔记发布、编辑、删除、评论列表、发表评论、管理员统计、管理员删除笔记、管理员删除评论、后台课程 CRUD、AI 会话、AI 流式问答和 AI 思维导图生成等接口。项目同时配套了架构文档、产品规格、接口契约、数据库说明、测试策略和多份技术报告，能够支持从需求、设计、实现到验收的完整说明。

## 二、需求分析

### 2.1 用户角色分析

系统面向的第一类用户是学生。学生的主要需求是集中浏览课程资料，查找与课程相关的学习笔记，阅读他人分享的 Markdown 内容，并在学习过程中进行评论交流。学生不仅是内容消费者，也是内容生产者，因此系统必须支持发布笔记、编辑自己的笔记、删除自己的笔记、导入本地 Markdown 文件并继续编辑。学生还需要在复习时快速理解长篇笔记的重点和结构，因此系统引入 AI 学习助手，支持围绕当前笔记进行问答，也支持生成可视化思维导图。

系统面向的第二类用户是管理员。管理员的主要需求不是普通学习，而是平台治理和演示管理。管理员需要在后台看到用户数、笔记数、评论数、总浏览量、课程分布、增长趋势、活跃用户和内容健康度等指标；当笔记或评论内容不合规时，管理员需要能够删除对应内容；当课程数据需要维护时，管理员需要能够新增、编辑、删除课程。由于这是课程项目，后台功能不追求复杂的企业级权限系统，而是追求最小但真实可用的治理闭环。

### 2.2 功能需求分析

认证与授权是系统的基础需求。普通用户需要通过用户名、邮箱、密码和验证码注册账号，并通过用户名密码登录。登录成功后，后端签发 JWT，JWT 中携带 `userId` 和 `role`，前端保存登录态并在后续请求中携带 Token。系统还支持 GitHub 第三方登录，后端使用 JustAuth 完成授权回调和本地账号映射，再通过一次性 ticket 让前端换取本项目的登录结果。权限方面，公开课程、公开笔记和公开评论允许匿名浏览；发布笔记、编辑笔记、删除自己的笔记、发表评论、使用 AI 功能必须登录；后台接口必须由管理员 Token 访问，普通用户不能仅依靠前端隐藏来绕过权限限制。

课程与笔记是系统的核心内容需求。课程列表作为进入学习资料的入口，笔记必须归属到具体课程。笔记列表需要支持分页和按课程筛选，避免一次性加载过多内容。笔记详情需要展示标题、正文、课程、作者、浏览量、创建时间、更新时间等信息，并使用 Markdown 预览组件渲染正文。笔记发布和编辑页面需要提供课程选择、标题输入、Markdown 编辑器、草稿暂存和提交反馈。删除笔记时需要校验当前用户是否为作者，防止越权操作。

Markdown 导入是面向真实学习习惯的需求。许多学生已经在本地保存了 `.md` 或 `.markdown` 文件，如果系统只允许手动复制粘贴，会降低使用效率。因此项目采用前端 FileReader 读取本地 Markdown 文本，直接回填到现有编辑器中，再由用户按正常发布流程提交。该设计不引入对象存储和附件中心，也不把导入功能扩展成网盘式文件管理，符合课程项目的轻量边界。

评论功能承担轻量社区互动。系统需要在笔记详情页展示指定笔记的评论列表，按创建时间稳定排序；登录用户可以发表评论，后端从登录上下文读取评论作者，不能相信前端传入的用户 ID；管理员可以在后台评论治理页面按笔记标题筛选评论并删除不合规评论。评论内容需要限制长度，避免过长文本影响页面展示和数据库存储。

AI 学习助手是项目的特色需求。系统不是通用聊天机器人，而是围绕“当前笔记内容”提供学习辅助。用户在笔记详情页打开 AI 浮窗后，可以创建会话、查看历史消息、发送问题并接收 SSE 流式回答。后端每次调用模型时会注入当前笔记 Markdown 正文和当前会话最近的成功消息，使 AI 回答与笔记内容保持关联。思维导图功能则基于当前笔记生成 Markmap.js 可渲染的层级 Markdown 大纲，前端使用 `markmap-view` 渲染成可视化结构，适合复习时快速把握章节脉络。

管理后台需求包括后台登录、后台路由空间、统计仪表盘、笔记治理、评论治理和课程管理。后台不作为独立应用存在，而是放在同一个 Vue 项目的 `/admin` 路由下。前端守卫用于改善体验，未登录管理员访问后台会跳转到 `/admin/login`，但真正安全边界由后端 `JwtTokenAdminInterceptor` 执行。统计仪表盘不仅展示基础数量，还展示时间序列、Top 活跃用户、课程分布和内容健康度，使后台页面具备真实管理价值。

### 2.3 非功能需求分析

技术栈方面，项目要求保持 Java + Spring Boot + MyBatis 的后端组合，前端保持 Vue + TypeScript + Element Plus 的组合。复杂查询、统计和联表优先使用 MyBatis XML，避免把复杂 SQL 隐藏在难以维护的拼接逻辑中。AI 功能使用 Spring AI 对接 OpenAI 兼容模型，思维导图使用 Markmap.js 渲染。

安全方面，后端必须承担真实权限校验。所有 `/api/user/**` 写操作或个人数据接口需要普通用户登录态，所有 `/api/admin/**` 接口需要管理员登录态。资源归属校验必须在 Service 层完成，例如编辑和删除笔记时，服务层先查询笔记作者，再与当前登录用户比较。密码不能明文保存，当前实现使用 BCrypt 哈希。响应中不能返回密码或哈希字段。验证码依赖 Redis 保存和限制发送频率，减少重复发送和滥用风险。

性能与可维护性方面，系统已经引入 Spring Cache 和 Redis，对课程列表、笔记列表、搜索、评论列表、后台统计、个人中心数据等读多写少场景做缓存。写操作如新增、编辑、删除笔记，新增和删除评论，删除用户等会触发相应缓存失效，保持读写一致性。数据库迁移使用 Flyway 管理，`V1__init_schema.sql` 作为基线，后续 OAuth 表、AI 会话表等通过迁移脚本演进。前端使用统一 API 封装和类型定义，使页面组件不直接拼装底层请求细节。

可测试性方面，项目已经建立前后端测试基础。后端使用 MockMvc standaloneSetup 与 Mockito 对 Controller、Interceptor、Service 关键路径进行测试，避免在单元测试中强依赖 MySQL、Redis 和外部 AI 服务。前端使用 Vitest 和 jsdom 测试格式化函数、请求错误提取、后台图表数据归一化等工具逻辑。虽然 AI 外部调用和部分 UI 流程仍主要依靠联调和手工验收，但当前测试体系已经覆盖登录、JWT 拦截、管理员保护、笔记归属校验、评论发布边界、后台删除和异常处理等核心风险点。

## 三、功能实现总结

后端采用典型的 Controller、Service、Mapper、XML 分层。Controller 负责 HTTP 路由、参数接收和响应包装，Service 负责业务规则和事务边界，Mapper 与 XML 负责数据库访问。实体、DTO、VO 分别用于数据库对象、请求对象和响应对象，减少接口直接暴露数据库结构的风险。`UserContextHolder` 用于保存当前请求的用户上下文，`JwtTokenUserInterceptor` 和 `JwtTokenAdminInterceptor` 分别处理普通用户和管理员权限。全局异常处理器统一处理业务异常、参数校验异常、请求方法错误、请求体格式错误、缺失参数、上传大小、Redis 和邮件异常，并在兜底异常中生成短 traceId，便于排查。

认证模块实现了本地注册、登录、密码哈希、邮箱验证码、密码重置、邮箱修改、账号注销和 GitHub OAuth 登录。注册时校验邮箱验证码，新用户默认学生角色，登录成功返回 `LoginResponse`。GitHub 登录不直接在重定向 URL 暴露 JWT，而是由后端生成一次性 ticket，前端在 `/oauth/callback` 页面调用交换接口获取登录结果。这样的处理比直接把 Token 拼在地址中更稳妥，也让第三方登录和普通登录最终复用同一套前端登录态。

课程与笔记模块实现了公开浏览和登录写入两条路径。`GET /api/course` 返回课程列表；`GET /api/note` 返回分页笔记；`GET /api/note/search` 支持顶部搜索；`GET /api/note/{id}` 返回详情并递增浏览量。登录后的 `POST /api/user/note`、`GET /api/user/note/{id}/edit`、`PUT /api/user/note/{id}`、`DELETE /api/user/note/{id}` 分别实现发布、编辑回显、编辑保存和删除自己的笔记。发布和编辑都会校验标题、正文和课程 ID，编辑和删除都会校验作者归属，防止用户操作他人笔记。

评论模块实现了公开评论列表和登录发表评论。`GET /api/note/{noteId}/comments` 按笔记查询评论，返回评论 ID、笔记 ID、作者 ID、作者名、内容和创建时间。`POST /api/user/comments` 由登录用户发表评论，后端校验目标笔记存在、评论内容非空且不超过限制。管理员评论治理通过 `/api/admin/comment`、`/api/admin/comment/note-titles` 和 `/api/admin/comment/{id}` 完成列表筛选、标题选项和删除操作。

AI 模块实现了会话式学习助手和思维导图生成。后端 `UserNoteAiController` 提供创建会话、查询会话、查询消息、删除会话、流式对话和生成思维导图接口。Service 层会先校验登录用户、笔记存在和会话归属，确保用户只能访问自己的 AI 会话。流式问答使用 SSE 返回 `chunk`、`done`、`error` 事件，前端可以边生成边展示。思维导图接口通过专门的系统提示词约束模型只输出层级 Markdown，并处理模型输出中的代码块围栏、空内容和根节点缺失等情况，前端再用 Markmap 渲染。

前端实现上，`router/index.ts` 组织了公开页面、登录注册页面、个人中心页面和后台页面。`App.vue` 承担前台导航壳，后台路由下隐藏前台导航并使用独立的 `AdminLayout`。课程页、笔记页、详情页、发布页、编辑页、个人中心、后台页面都放在 `src/views` 下，接口封装放在 `src/api`，类型放在 `src/types`，通用逻辑放在 `src/utils` 和 `src/composables`。笔记详情页使用 `MdPreview` 渲染 Markdown，发布和编辑页面使用 `MdEditor` 编辑 Markdown，导入功能通过前端读取本地文件后回填编辑器。AI 面板以浮窗形式出现在笔记详情页，内部用标签页区分“AI 对话”和“思维导图”。

后台实现了可演示的管理闭环。管理员登录后进入 `/admin/dashboard` 查看统计数据，包括平台总量、时间趋势、课程分布、活跃用户和内容健康度。笔记管理页可查看笔记并删除，评论管理页支持按笔记标题筛选和删除评论，课程管理页支持分页、筛选、新增、编辑、删除和批量操作。后端删除课程时会校验是否存在关联笔记，如果课程下仍有笔记则拒绝删除，避免产生孤立数据。

## 四、软件测试计划

本项目测试计划的目标是验证校园 Markdown 笔记社区与 AI 学习助手系统的核心业务闭环是否稳定可用，并重点检查登录认证、权限控制、笔记归属校验、评论发布、后台治理、异常处理、前端工具函数和数据展示逻辑。由于项目采用前后端分离架构，测试工作也分为后端接口与业务逻辑测试、前端工具函数测试、前后端联调测试和演示路径手工验收四类。后端自动化测试主要基于 JUnit、MockMvc 和 Mockito，采用 `MockMvcBuilders.standaloneSetup(...)` 方式构造 Controller 测试环境，避免测试过程强依赖 MySQL、Redis 和外部 AI 服务；前端自动化测试主要基于 Vitest 和 jsdom，重点验证格式化函数、请求错误处理和后台图表数据归一化逻辑。对于 AI 流式问答、Markdown 导入、后台页面操作等更依赖浏览器交互和外部模型的功能，则通过真实运行环境联调和手工验收完成。

测试范围覆盖项目的主要功能模块。认证模块需要验证用户名密码登录、JWT 签发、Token 缺失、Token 无效、普通用户访问管理接口被拒绝等场景；笔记模块需要验证公开列表、详情查询、发布笔记、编辑自己的笔记、删除自己的笔记以及非作者操作被拒绝；评论模块需要验证公开评论列表、登录发表评论、评论内容为空或笔记不存在时返回错误；后台模块需要验证管理员统计接口、管理员删除笔记、管理员删除评论、课程管理接口和非法参数处理；异常处理模块需要验证参数校验异常、请求方法错误、请求体格式错误、缺失参数、上传大小限制、Redis 或邮件异常以及兜底异常的统一响应；前端模块需要验证路由守卫、登录态判断、请求错误提示、日期数字格式化和图表数据处理。AI 模块由于依赖外部模型服务，自动化测试以接口边界和参数校验为主，回答质量和流式展示主要通过联调验证。

测试环境方面，后端使用 Java 21、Spring Boot、MyBatis、JUnit、MockMvc、Mockito 以及 Maven 测试命令。后端测试可在 `backend/` 目录下执行 `mvn test`，如果本地没有完整 MySQL 或 Redis 环境，可按文档建议跳过完整 Spring 上下文冒烟测试，执行 `mvn test -Dtest='!BackendApplicationTests'`。前端使用 Node、pnpm、Vue 3、Vite、TypeScript、Vitest 和 jsdom，测试命令为 `pnpm test:run`。手工联调环境需要启动后端服务、前端 Vite 开发服务，并准备可登录的学生账号和管理员账号。AI 功能联调还需要配置可用的 OpenAI 兼容模型参数。

测试通过标准如下：第一，核心自动化测试用例能够通过，登录、权限、归属校验、后台删除和异常处理等高风险路径不出现失败；第二，前端单元测试能够通过，格式化、错误处理、图表数据构造等工具函数输出符合预期；第三，手工演示路径能够完整串联，即学生可以登录、浏览课程、查看笔记、发布或编辑笔记、发表评论、使用 AI 问答或生成思维导图，管理员可以登录后台、查看统计、删除笔记或评论、维护课程；第四，接口错误响应保持统一 `Result` 结构，鉴权失败能够返回明确的 401 或 403 语义；第五，涉及权限和资源归属的接口不能只依赖前端限制，后端必须能独立拦截非法访问。

## 五、软件测试用例

| 用例编号 | 测试模块 | 测试目的 | 测试步骤 | 预期结果 |
| --- | --- | --- | --- | --- |
| TC-01 | 用户登录 | 验证学生用户可以正常登录并获得 JWT | 使用正确用户名和密码调用 `POST /api/user/login` | 返回 `Result.success`，响应中包含 token、userId、username、role 等登录信息 |
| TC-02 | 登录参数校验 | 验证登录请求参数为空时能被拦截 | 使用空用户名或空密码调用登录接口 | 返回业务失败或参数校验失败，不签发 token |
| TC-03 | 普通用户鉴权 | 验证未登录用户不能访问用户端写接口 | 不携带 token 调用 `POST /api/user/note` 或 `POST /api/user/comments` | 后端返回 401，提示登录已过期或需要重新登录 |
| TC-04 | 管理员权限 | 验证普通学生不能访问后台接口 | 使用学生 token 调用 `/api/admin/stats` 或 `/api/admin/comment` | 后端返回 403，提示没有权限访问该资源 |
| TC-05 | 笔记发布 | 验证登录用户可以发布笔记 | 登录后提交合法的标题、Markdown 正文和课程 ID 到 `POST /api/user/note` | 返回新建笔记 ID，数据库新增笔记，浏览量初始为 0 |
| TC-06 | 笔记归属校验 | 验证用户不能编辑或删除他人笔记 | 使用非作者 token 调用 `PUT /api/user/note/{id}` 或 `DELETE /api/user/note/{id}` | Service 层返回无权限相关业务失败，目标笔记不被修改或删除 |
| TC-07 | 笔记详情与浏览量 | 验证公开笔记详情可以访问且浏览量递增 | 匿名或登录状态访问 `GET /api/note/{id}` | 返回笔记标题、正文、课程、作者等详情信息，浏览量按访问递增 |
| TC-08 | 评论发布 | 验证登录用户可以对存在的笔记发表评论 | 登录后提交合法 `noteId` 和评论内容到 `POST /api/user/comments` | 返回新评论展示字段，评论列表刷新后可以看到该评论 |
| TC-09 | 评论异常场景 | 验证不存在笔记或空评论不能发布 | 使用不存在的 `noteId` 或空内容调用评论发布接口 | 返回“笔记不存在”或“评论内容不能为空”等错误信息 |
| TC-10 | 后台统计 | 验证管理员可以查看平台统计数据 | 使用管理员 token 调用 `/api/admin/stats`、`/api/admin/stats/timeline`、`/api/admin/stats/top-users` | 返回用户数、笔记数、评论数、浏览量、时间序列和活跃用户等统计数据 |
| TC-11 | 管理员删除评论 | 验证管理员可以治理不合规评论 | 管理员在后台评论列表选择评论并调用 `DELETE /api/admin/comment/{id}` | 删除成功，评论列表刷新后不再显示该评论 |
| TC-12 | 后台课程删除约束 | 验证有关联笔记的课程不能被误删 | 管理员删除仍有关联笔记的课程 | 后端返回业务失败，提示课程下仍有关联笔记，课程数据保留 |
| TC-13 | Markdown 导入 | 验证前端可导入 `.md` 或 `.markdown` 文件 | 在发布页选择或拖入合法 Markdown 文件 | 前端通过 FileReader 读取内容并回填编辑器，不直接上传附件 |
| TC-14 | AI 会话问答 | 验证登录用户可以基于当前笔记进行 AI 提问 | 在笔记详情页创建 AI 会话并输入问题 | 前端接收 SSE 流式响应，消息历史保存，回答内容围绕当前笔记 |
| TC-15 | 思维导图生成 | 验证当前笔记可以生成 Markmap 大纲 | 在 AI 面板点击生成思维导图 | 后端返回层级 Markdown，前端使用 Markmap.js 渲染为思维导图 |
| TC-16 | 前端工具函数 | 验证统计图表和格式化逻辑稳定 | 执行 `pnpm test:run`，测试 `format`、`request`、`admin-stats` 相关工具 | 空值、非法值、日期、数字和图表数据均按预期兜底或格式化 |
| TC-17 | 全局异常处理 | 验证异常响应格式统一 | 构造请求方法错误、参数类型错误、请求体格式错误等场景 | 后端统一返回 `Result.error` 风格响应，兜底异常带短 traceId |

当前项目已有的自动化测试与上述用例相互对应。后端已覆盖 `LoginControllerTest`、`JwtTokenUserInterceptorTest`、`JwtTokenAdminInterceptorTest`、`NoteServiceImplTest`、`CommentServiceImplTest`、`AdminNoteControllerTest`、`AdminCommentControllerTest`、`AdminStatsControllerTest` 和 `GlobalExceptionHandlerTest` 等测试文件；前端已覆盖 `format.spec.ts`、`request.spec.ts` 和 `admin-stats.spec.ts` 等测试文件。对于暂未完全自动化的 AI、Markdown 导入和完整浏览器流程，可在答辩或验收时按照登录、浏览、发布、评论、AI、后台治理的顺序进行手工演示。

## 六、个人主要工作

在本项目中，我的主要工作可以概括为需求梳理、架构落地、核心业务实现、前后端联调、文档整理和测试补充。需求阶段，我根据校园课程笔记共享的场景，把系统拆分为认证、课程浏览、笔记创作、Markdown 导入、评论互动、AI 学习助手和后台治理几个模块，并明确哪些属于 MVP 必做范围，哪些属于 P1 增强范围，避免项目在课程周期内失控扩张。

在后端方面，我重点参与了接口分层设计和核心业务规则实现。认证部分包括登录、注册、JWT 签发、用户上下文、普通用户拦截器、管理员拦截器、BCrypt 密码校验、邮箱验证码和第三方登录接入。笔记部分包括分页列表、详情、浏览量递增、发布、编辑回显、编辑保存、删除自己的笔记和作者归属校验。评论部分包括评论列表、发表评论、管理员删除评论。后台部分包括统计接口、笔记治理、评论治理和课程 CRUD。AI 部分包括基于当前笔记的会话历史、流式问答和思维导图生成，并对模型输出做了必要的格式收敛。

在前端方面，我参与了 Vue 工程从 starter 形态到业务页面的建设。主要工作包括配置路由、接入 Element Plus、封装 Axios 请求、定义 TypeScript 类型、实现课程列表、笔记列表、详情页、发布页、编辑页、个人中心、后台布局、后台仪表盘、后台笔记管理、后台评论管理、后台课程管理和 AI 浮窗。对于 Markdown 能力，我将导入流程控制在前端，使用 FileReader 读取 `.md` 和 `.markdown` 文件，不新增后端上传接口。对于 AI 能力，我在详情页中把会话列表、消息列表、输入框和思维导图面板组织成一个可收起的学习助手区域，使它不打断用户阅读笔记的主流程。

在数据库和文档方面，我参与维护了用户、课程、笔记、评论、OAuth 绑定、AI 会话和 AI 消息等表结构说明，并通过 Flyway 迁移脚本管理数据库演进。项目文档方面，我整理和参考了产品规格、架构说明、接口契约、权限矩阵、数据库说明、测试策略、演示清单和各 Epic 技术报告，使代码实现和文档描述保持一致。对于接口、权限和数据模型变化，我也尽量同步更新对应文档，减少“代码已经变了但报告仍停留在旧状态”的问题。

在测试和验收方面，我参与建立了后端 MockMvc + Mockito 的测试模式，以及前端 Vitest 的工具函数测试模式。后端测试覆盖了登录、JWT 拦截、管理员保护、笔记归属校验、评论创建边界、后台删除、统计控制器和全局异常处理等关键路径。前端测试覆盖了数字与日期格式化、请求错误信息提取和后台图表数据归一化。对于 AI、Markdown 导入、后台页面和前后端完整流程，我主要通过联调和手工演示路径验证，确保登录、浏览、发布、编辑、删除、评论、AI 问答和后台治理能够串起来。

## 七、心得体会

通过本项目，我最大的体会是课程项目不能只追求页面数量，而要优先追求真实闭环。一个能打开的静态页面并不代表系统完成，只有当用户能够登录、浏览课程、查看笔记、发布内容、编辑删除自己的内容、发表评论、使用 AI 提问，管理员也能进入后台治理内容时，系统才真正具备可演示价值。因此在开发过程中，我逐渐意识到接口契约、权限边界、数据库结构和前端交互必须一起推进，单独完成某一个页面或某一个接口都不足以代表功能完成。

第二个体会是轻量设计比堆叠框架更适合当前项目。项目最初可以选择更重的权限框架、后台模板、对象存储、附件系统或通用文件管理，但这些能力会显著增加学习成本和集成复杂度。当前系统选择用极简角色字段、JWT 拦截器、Service 层归属校验、同一 Vue 项目中的后台路由、前端 FileReader 导入 Markdown 等方式，既满足了核心需求，也保持了代码可读性。对课程项目而言，能解释清楚、能运行、能维护，比盲目追求“大而全”更重要。

第三个体会是 AI 功能必须被业务场景约束。直接接入一个聊天模型并不难，但如果没有上下文限制，它很容易变成开放域聊天，和校园笔记系统的关系会变弱。本项目把 AI 对话限定在当前笔记内容和当前会话历史内，并把思维导图输出约束为 Markmap.js 可渲染的层级 Markdown，这样 AI 才真正服务于学习场景。实现过程中还需要处理空笔记、过长笔记、模型异常、流式错误、输出格式不规范等问题，这让我认识到 AI 功能不仅是“调用模型”，还包括提示词设计、上下文组织、异常兜底和前端体验。

第四个体会是文档和测试能显著降低后期返工。随着模块增多，项目很容易出现“文档说未实现，代码其实已实现”或“接口改了，前端类型没同步”的情况。通过维护产品规格、架构文档、接口契约、权限矩阵和测试说明，可以让后续开发快速了解系统真实状态。测试虽然没有覆盖所有 UI 流程，但对登录、权限、归属校验、异常处理和工具函数的覆盖，已经能提前暴露很多低级错误。尤其是后台统计、评论治理、笔记归属校验这类涉及边界条件的功能，如果没有测试，后续修改很容易产生回归。

总体来看，本项目完成了从需求分析、架构设计、数据库建模、接口开发、前端页面、AI 能力、后台治理到测试文档的一次完整实践。它既保留了校园课程项目应有的简洁性，也具备真实业务系统所需要的基本工程结构。后续如果继续演进，可以进一步补充端到端测试、完善 AI 结果质量评估、优化移动端体验、增加评论删除的学生侧归属能力、补齐更多后台课程 CRUD 测试，并根据实际部署环境完善 CI/CD 和生产配置。通过本项目，我对前后端分离开发、权限设计、MyBatis XML 查询、Markdown 编辑渲染、AI 业务化接入和项目文档协作都有了更系统的理解。


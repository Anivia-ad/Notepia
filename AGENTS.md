# AGENTS.md

> 目标：交付“校园课程笔记与期末复习资料共享社区”的最小可运行、可答辩、可演示闭环。若仓库已有版本/结构/实现约束，以仓库实际情况为准。

## 1) 基线
- 后端：Java 17+、Spring Boot（沿用仓库版本；无约束按 Boot 3）、原生 MyBatis、MySQL 8、JWT、PageHelper（若已接入）
- 前端：Vue 3 + Vite、Vue Router、Axios、Element Plus、ECharts、现有 Markdown 组件
- Markdown 导入：默认前端用 FileReader 读取 `.md` / `.markdown`，回填编辑器后走原发布流程

## 2) 硬约束
- 必须前后端分离
- 不引入 RuoYi、MyBatis-Plus、Spring Security 等重型框架，除非用户明确要求
- 管理后台必须并入现有 Vue 3 工程，不新建独立后台
- 权限固定：`user.role` 中 `0=学生`、`1=管理员`
- JWT 必含 `userId`、`role`
- `/api/admin/**` 必须做后端管理员校验；前端守卫仅作体验
- 联表/统计/复杂查询优先 MyBatis XML
- 默认不新增附件表；不要把 Markdown 支持扩成对象存储、附件中心、网盘

## 3) 命名规范
- 类名：大驼峰命名（PascalCase），如 `NoteController`、`CourseService`、`AdminStatsMapper`
- 方法名：小驼峰命名（camelCase），如 `getNoteDetail`、`publishNote`、`deleteCommentById`
- 变量名：小驼峰命名，如 `noteId`、`currentUser`、`pageSize`
- 包名：全小写，按分层或业务语义组织，如 `controller`、`service`、`mapper`、`entity`、`utils`；完整包路径也保持全小写，如 `com.example.note.controller`
- 接口路径：REST 风格，路径使用小写名词和层级表达资源，如 `/api/note/{id}`、`/api/admin/course/{id}`；分页、筛选、排序优先放 query 参数
- 例外动作接口：登录、导入等确属动作语义的接口可保留动词，但路径仍保持小写，如 `POST /api/user/login`、`POST /api/note/import`
- 数据库字段默认下划线命名，Java 字段默认驼峰命名，避免路径、字段、类名混用多套风格
- 若仓库已有历史命名或旧接口路径，新增代码优先遵循本规范；非必要不做全局重命名

## 4) 工作方式
- 先读现有代码与目录，优先遵循本文件命名规范并兼容仓库既有结构；不要大重构、大迁移、大规模重命名
- 优先真实接口、真实页面、真实数据流，不堆静态占位
- 先补 P0 闭环，再做增强项
- 优先复用现有响应体、异常处理、拦截器、工具类、分页与组件
- 后端优先 `entity / mapper / service / controller`
- 改数据库、接口、路由时同步更新 README / docs / 注释
- 信息不足时，基于仓库现状做最小合理假设并落地可运行版本

## 5) 业务与数据
- 业务语义：围绕“按课程沉淀、浏览、检索、讨论 Markdown 笔记”，支持学生把本地 Markdown 复习资料低成本导入社区
- 最小表：`user(id, username, password, avatar, role)`、`course(id, name, department)`、`note(id, title, content, user_id, course_id, view_count, create_time)`、`comment(id, note_id, user_id, content, create_time)`
- 约定：表字段下划线，Java 字段驼峰，开启 `map-underscore-to-camel-case: true`
- 仅在用户明确要求保留导入来源时，为 `note` 增加 `source_type`、`original_filename`

## 6) 功能优先级
- P0：登录/JWT、课程列表、笔记分页列表、详情、发布、编辑、删除自己的笔记、评论发布与列表、发布/编辑页支持 `.md`/`.markdown` 导入、管理员入口控制、统计面板、管理员删除笔记/评论
- P1：ECharts 图表、课程管理 CRUD、统一异常处理、README/接口文档/演示说明、拖拽导入与更友好提示
- P2：搜索筛选增强、资料完善、页面美化、更多统计、按需自动提取一级标题

## 7) 后端
- 登录：`POST /api/user/login`，JWT 写入 `userId`、`role`
- 发布、编辑、删除、评论等接口都要做登录校验；`/api/admin/**` 必须后端拦截
- 统一返回优先 `Result<T>`；统一处理参数错误、未登录、无权限、资源不存在、服务器异常
- 复杂查询放 `mapper/*.xml`；若已接入 PageHelper 则沿用
- 新增接口优先 REST 风格：`GET /api/course`、`GET /api/note`、`GET /api/note/{id}`、`POST /api/note`、`PUT /api/note/{id}`、`DELETE /api/note/{id}`、`POST /api/comment`、`GET /api/note/{noteId}/comments`、`GET /api/admin/stats`、`DELETE /api/admin/note/{id}`、`DELETE /api/admin/comment/{id}`；课程管理可补 `GET/POST/PUT/DELETE /api/admin/course...`
- 若仓库已有旧接口风格，可在不破坏兼容的前提下沿用；新增接口、重构接口、文档示例优先采用 REST 风格
- Markdown 导入默认方案：前端读文件文本 -> 回填编辑器 -> 调用原发布/编辑接口；默认不单独新增服务端上传接口
- 若用户明确要求服务端解析，可补 `POST /api/note/import`（`multipart/form-data`），至少校验扩展名、大小、空文件、读取失败
- 业务规则：详情更新 `view_count`；编辑仅作者可操作；普通删除只能删自己的内容；管理员可强删；导入内容仍需经过标题/课程等表单校验；无浏览日志表时统计可降级为总浏览/总用户/总笔记/总评论/近7天发帖

## 8) 前端
- 前台与后台都在同一 Vue 项目内
- 推荐路由：`/`、`/login`、`/note/:id`、`/publish`、`/admin`、`/admin/dashboard`、`/admin/notes`、`/admin/courses`
- `role===1` 才显示后台入口；前端守卫阻止普通用户访问 `/admin`
- 首页：笔记列表、分页、课程筛选
- 详情页：Markdown 渲染、作者/课程/时间/浏览量、评论区；作者可见编辑/删除
- 发布/编辑页：标题、课程、Markdown 编辑器、`.md`/`.markdown` 导入、扩展名校验、空文件/超限/读取失败提示、导入后继续编辑；拖拽导入是加分项
- 管理后台：Element Plus 布局；Dashboard 至少 4 个统计卡片 + 1 个图表；内容管理页优先 `el-table`

## 9) Safety Rails
### NEVER

- 不要新建独立后台前端项目；管理后台必须并入现有 Vue 3 工程
- 不要把权限控制只做在前端；`/api/admin/**` 必须做后端管理员校验
- 不要用 MyBatis-Plus 替代原生 MyBatis，除非用户明确要求
- 不要引入大而重的权限系统、对象存储、附件中心，或与仓库现有结构冲突的伪目录结构
- 不要把 Markdown 支持误做成 Office、PDF、压缩包等任意文件上传
- 不要只上传文件而不把正文导入编辑器与发布流程
- 不要脱离仓库现状做大重构、大迁移、大规模重命名
- 不要在没有明确要求时新增附件表、对象存储链路或网盘式能力

### ALWAYS

- README优先强调：校园资料共享价值、Markdown 友好性、本地 Markdown 一键导入、原生 MyBatis 手写 SQL、JWT + 极简 RBAC、前后端分离与后台可视化
- 验证优先执行：
  - 后端：`./mvnw -q -DskipTests compile`；若无 wrapper，再用 `mvn -q -DskipTests compile`
  - 前端：按锁文件选择 `npm` / `pnpm` / `yarn`
  - 验证顺序：`lint` -> `build` -> 与本次改动最相关的测试
- 若命令无法执行，必须明确说明：尝试了什么、为何失败、剩余风险是什么
- 每次交付时必须说明：
  - 改了哪些文件
  - 实现了什么功能
  - Markdown 导入方案（前端导入 / 服务端解析）
  - 运行了哪些验证
  - 已知限制与后续建议

## Compact Instructions

Preserve:

1. Architecture decisions（NEVER summarize）
2. Modified files and key changes
3. Current verification status（pass/fail commands）
4. Open risks, TODOs, rollback notes

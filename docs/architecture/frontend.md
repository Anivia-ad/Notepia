# 前端架构

## 目的

描述仓库中的前端现实，以及后续前端改造必须遵守的结构约束。

## 何时阅读

在新增页面、路由、后台布局、Markdown 编辑流程或前端权限体验前阅读。

## 事实来源

基于 `frontend/` 当前源码、路由、依赖文件和演示页面整理。

## 最后更新

已根据当前代码实现进度更新到 2026-06-14。

## 当前现实

- `frontend/` 目录中已有 Vue 3 + Vite + TypeScript 应用。
- `main.ts` 负责挂载 `App.vue`，并注册 Pinia、Vue Router、Element Plus 和 Element Plus Icons。
- 当前前端已开始从 Vue starter 结构进入业务页面阶段。
- 当前正式路由包括：
  - `/`
  - `/login`
  - `/register`
  - `/reset-password`
  - `/courses`
  - `/notes`
  - `/notes/:id`
  - `/notes/:id/edit`
  - `/note/publish`
  - `/user/personal-center`
  - `/user/update`
  - `/user/my-notes`
  - `/user/security`
  - `/admin/login`
  - `/admin`
  - `/admin/dashboard`
  - `/admin/notes`
  - `/admin/comments`
  - `/admin/courses`
- 当前 `/` 重定向到 `/courses`。
- 当前正式业务页面包括：
  - `src/views/courses/CourseListView.vue`
  - `src/views/notes/NoteListView.vue`
  - `src/views/notes/NoteDetailView.vue`
  - `src/views/notes/NoteEditView.vue`
  - `src/views/notes/NotePublishView.vue`
  - `src/views/user/PersonalCenter.vue`
  - `src/views/user/UpdateView.vue`
  - `src/views/user/MyCourseNotes.vue`
  - `src/views/user/SecuritySettings.vue`
  - `src/views/auth/LoginView.vue`
  - `src/views/auth/RegisterView.vue`
  - `src/views/auth/ResetPasswordView.vue`
  - `src/views/admin/AdminLoginView.vue`
  - `src/views/admin/AdminLayout.vue`
  - `src/views/admin/DashboardView.vue`
  - `src/views/admin/AdminNotesView.vue`
  - `src/views/admin/AdminCommentsView.vue`
  - `src/views/admin/AdminCoursesView.vue`
- 当前 `App.vue` 已改为基础业务导航壳。
- 当前 `App.vue` 在 `/admin` 路由下隐藏公共前台顶部栏，后台页面使用独立布局骨架。
- 当前 `App.vue` 已向已登录用户显示“发布笔记”入口，目标路径为 `/note/publish`；该路由和正式发布页面已经落地，并通过 `meta.requireAuth` 做前端登录守卫。
- 当前发布页已接入课程选择、Markdown 编辑器、草稿暂存、`POST /api/user/note` 提交和成功后跳转详情页。
- 当前编辑页已接入 `GET /api/user/note/{id}/edit` 回显和 `PUT /api/user/note/{id}` 保存，保存成功后跳转详情页。
- 当前顶部导航已接入 `GlobalNoteSearch`，通过 `GET /api/note/search` 获取后端分页搜索结果；下拉面板每页展示 6 条并使用紧凑分页，不再使用 Fuse.js 本地全局搜索。
- 当前个人中心已接入 `/user/personal-center` 路由，通过 `GET /api/user/profile`、`GET /api/user/stats` 和 `GET /api/user/notes` 展示当前用户基础资料、统计数据、本人笔记列表，以及“按课程统计分享篇数 / 总浏览量”的详细数据图表。
- 当前 `Story 5.1` 已完成集中验收：`/admin/login` 提供后台登录页，`/admin` 使用 `AdminLayout`；`Story 5.2` 已补齐后台统计卡片与课程分布图，`Story 5.3` 已补齐后台笔记管理列表与管理员删除笔记，`Story 5.4` 已补齐后台评论治理列表、按笔记标题筛选与管理员删除评论；GitHub 第三方登录入口与 `/oauth/callback` 已接入；笔记详情页已接入 AI 会话侧栏、流式问答和 Markmap 思维导图面板。
- 当前前端守卫已支持 `meta.requireAdmin` 与 `meta.adminPublicOnly`；未登录访问后台会进入 `/admin/login`，非管理员登录态会回到前台。
- 当前发布页已实现 Markdown 文件导入：前端 `FileReader` 读取 `.md` / `.markdown` 文件并回填编辑器，不上传文件到后端。
- 当前详情页已使用 `md-editor-v3` 的 `MdPreview` 渲染 Markdown 正文，并保留对种子数据缩进正文的规范化处理。
- 当前 `frontend/src/main.ts` 已统一配置 `md-editor-v3` 的 Mermaid 渲染参数，详情页不再禁用 Mermaid 代码块预览；普通 Markdown 代码块仍沿用既有 `MdPreview` 渲染链路。
- 当前已建立前端请求和类型基础设施：
  - `src/utils/request.ts`：Axios + Element Plus 的请求封装
  - `src/api/course.ts`：课程列表 API 封装
  - `src/api/note.ts`：分页笔记列表、顶部后端分页搜索、笔记详情、发布、编辑回显和编辑保存 API 封装
  - `src/api/user.ts`：登录、注册、验证码、账号注销与个人中心相关 API 封装
  - `src/types/apiResult.ts`：后端 `Result` 响应包装类型
  - `src/types/course.ts`：课程类型
  - `src/types/note.ts`：笔记列表项类型
  - `src/types/pageResult.ts`：分页响应类型
- 当前存在示例 store：`src/stores/counter.ts`

## 当前已存在的辅助资产

除了 `src/` 正式应用代码外，还存在：

- `frontend/demo/login.html`
- `frontend/demo/index.html`
- `frontend/demo/detail.html`
- `frontend/demo/admin.html`
- `frontend/demo/publish.html`
- `frontend/demo/profile.html`
- `frontend/demo/style.css`

这些更像演示静态稿 / 原型资产，不代表正式 Vue 页面已经落地。

## 当前前端约束

- 公共页面和后台页面都必须保留在同一个 Vue 项目中。
- 不要创建独立后台前端工程。
- 前端路由守卫只负责体验，不替代后端鉴权。
- Markdown 导入继续保持前端读取并回填编辑器。
- 目标技术栈仍然是 Vue + TypeScript + Element Plus。
- 后续 `views/admin/*` 的布局风格以 `RuoYi-Vue-Plus` 为参考对象，优先借鉴其“顶部栏 + 侧边导航 + 内容工作区”组织方式。
- 该参考仅限页面布局、导航结构和后台信息架构，不引入 `RuoYi-Vue-Plus` 的工程模板或重型依赖。
- 参考资料固定为 `dromara/RuoYi-Vue-Plus`：<https://github.com/dromara/RuoYi-Vue-Plus>。

## 当前与目标的差距

当前还没有正式落地：

- 独立的 AI 学习总结页面或接口；当前总结能力通过同一 AI 会话完成
- 学生侧评论删除入口与对应前端交互

## 当前路由面

- `/`
- `/login`
- `/register`
- `/reset-password`
- `/courses`
- `/notes`
- `/notes/:id`
- `/notes/:id/edit`
- `/note/publish`
- `/user/personal-center`
- `/user/update`
- `/user/my-notes`
- `/user/security`
- `/admin/login`
- `/admin`
- `/admin/dashboard`
- `/admin/notes`
- `/admin/comments`
- `/admin/courses`

## 目标路由面

- `/login`
- `/courses` 或首页课程页
- `/notes`
- `/notes/:id`
- `/notes/:id/edit`
- `/note/publish`
- `/note/edit/:id`
- `/admin`（已注册，Story 5.1 已完成）
- `/admin/dashboard`（已注册，真实统计已落地）
- `/admin/notes`（已注册，真实治理已落地）
- `/admin/comments`（已注册，真实评论治理已落地）
- `/admin/courses`（已注册，真实课程 CRUD 已落地）

## 建议前端演进结构

建议后续逐步收敛到：

- `views/auth/*`
- `views/courses/*`
- `views/notes/*`
- `views/user/*`
- `views/admin/*`
- `components/*`
- `stores/*`
- `router/*`
- `api/*`
- `types/*`
- `utils/*`

## 依赖与实现方向

当前项目未来需要逐步引入或落地：

- Element Plus（已引入，课程页已使用基础组件）
- Axios 或统一请求层（已引入，当前通过 `src/utils/request.ts` 封装）
- Markdown 渲染能力（当前详情页通过 `md-editor-v3` `MdPreview` 承接）
- Markdown 编辑器（当前发布页通过 `md-editor-v3` `MdEditor` 承接）
- Markmap.js（已用于 `NoteMindmapPanel.vue`）
- ECharts（已用于后台仪表盘）

## 文档结论

当前前端“工程已经存在”，课程列表、分页笔记列表、笔记详情、笔记发布、笔记编辑、评论区、AI 会话侧栏、Markmap 思维导图面板、GitHub 登录入口、OAuth 回调页、后台统计页、后台笔记管理页、后台评论管理页和后台课程管理页已经接入正式 Vue 工程；用户可通过 AI 会话直接要求总结当前笔记，后台仪表盘已扩展为四段式工作区。

因此更新 `/docs` 时应明确区分：

- 已有正式 Vue 工程
- 已有课程列表、分页笔记列表与笔记详情正式业务页面
- 已有发布页、Markdown 编辑器和前端 Markdown 文件导入能力
- 已有编辑页、编辑回显和编辑保存能力
- 已有后台登录页、后台路由空间、后台布局骨架、前端管理员守卫、后台统计页、后台笔记管理页和后台评论管理页
- 部分 demo 原型页存在但尚未融入正式业务路由

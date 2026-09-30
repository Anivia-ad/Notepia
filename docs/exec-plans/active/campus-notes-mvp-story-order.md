# 校园笔记系统 MVP Story 实施顺序

## 目的
给出 Story 级别的推荐实施顺序，帮助开发按最短闭环路径推进，而不是按文档顺序平均铺开。

## 何时阅读
在安排开发顺序、拆分任务、分配负责人和确定先后依赖时阅读。

## 事实来源
基于 [campus-notes-mvp-epics-stories.md](./campus-notes-mvp-epics-stories.md) 和当前项目代码现实整理。

## 最后更新
初版创建于 2026-04-04；2026-07-19 在已完成 Story 1.1-7.4 的基础上新增内容合规与 Python Agent 后续实施顺序；2026-09-30 复核 Story 9.2 验收状态并将原 Story 9.3 拆分为 9.3-A 至 9.3-D。

## 排序原则
- 优先打通最小可运行闭环
- 优先解决强依赖和安全边界
- 优先交付能被后续多个模块复用的基础能力
- 将 AI 放在内容链路稳定之后

## 推荐实施顺序

当前进度：Story 1.1、1.2、1.3、1.4、2.1、2.2、2.3、2.4、3.1、3.2、3.3、3.4、3.5、4.1、4.2、5.1、5.2、5.3、5.4、6.1、6.2、6.3、7.1、7.2、7.3、7.4 均已完成。`/note/publish` 发布入口、路由和发布页面已落地，取消发布会清理本机草稿并重置编辑状态；Markdown 文件导入已在发布页落地，合法导入并发布主路径已通过联调，非法扩展名、空文件和读取失败提示手工验收均正常，拖拽导入交互也已接入。Story 3.3 删除链路已在个人中心接入删除确认、真实删除请求、成功提示和列表刷新。注册、找回密码和安全设置均已接入邮箱验证码；前端视图目录已重组为 `views/auth`、`views/courses`、`views/notes`、`views/user`；GitHub 第三方登录已通过 JustAuth、OAuth 账号绑定表、后端回调 / ticket 交换和前端 `/oauth/callback` 页面落地。评论域当前已形成前后端闭环：`GET /api/note/{noteId}/comments` 与 `POST /api/user/comments` 已落地到控制器、Service、Mapper 和详情页评论区。后台统计页、后台笔记管理页、后台评论管理页和后台课程管理页当前也已形成真实业务闭环：`GET /api/admin/stats`、`GET /api/admin/stats/timeline`、`GET /api/admin/stats/top-users`、`GET /api/admin/stats/content-health`、`DELETE /api/admin/note/{id}`、`GET /api/admin/comment`、`GET /api/admin/comment/note-titles`、`DELETE /api/admin/comment/{id}`、`GET /api/admin/course`、`GET /api/admin/course/departments`、`POST /api/admin/course/add`、`PUT /api/admin/course/{id}`、`DELETE /api/admin/course/{id}` 与对应前端交互均已落地。2026-05-21 又补齐了一轮后端缓存优化：课程列表、笔记列表、顶部搜索、评论列表、后台统计、个人中心统计/笔记列表/课程归档、后台评论列表与标题筛选已接入 Spring Cache，并在写路径补齐缓存失效。Story 6.1 已实现 Spring AI 依赖、AI 会话表、会话历史、最近消息记忆、SSE 流式问答和详情页 AI 面板；Story 6.2 已通过用户在同一 AI 会话中直接要求总结当前笔记的方式完成，并已通过前后端联调测试；Story 6.3 已补齐 Markmap 思维导图渲染。课程项目 MVP 开发主线已完成；当前 post-MVP 下一条实现型 Story 为 9.3-A。

2026-06-17 复核时课程项目 MVP 主线已完成；2026-08-12 Epic 8 完成，2026-08-25 Story 9.1 已完成；2026-09-30 状态复核确认 Story 9.2 验收完成，原 Story 9.3 拆分为 9.3-A 至 9.3-D，先推进 9.3-A。

认证侧补充状态：GitHub 第三方登录已经正式接入，`/login` 页面展示 GitHub 登录入口，后端通过 JustAuth 完成 GitHub 授权回调并签发本项目 JWT；Google 仍是后续可选 provider。该项属于认证增强体验，当前下一条主线为 `Story 9.3-A`。

后台侧 UI 计划：`Story 5.1` 及后续管理员页面实现时，以 `RuoYi-Vue-Plus` 的后台布局为主要模仿对象，优先对齐左侧导航、顶部工具栏、工作区和主内容容器分层；对应参考资料固定为 `https://github.com/dromara/RuoYi-Vue-Plus`，但实现仍保持本项目现有 Vue 3 + TypeScript + Element Plus 技术边界。该对齐已在 `Story 7.2` 的 `AdminLayout.vue` / `DashboardView.vue` 中继续落实。

### 第 1 批：基础能力和公开浏览入口
1. Story 1.1 登录接口与 JWT 签发
2. Story 1.2 写操作的后端登录校验
3. Story 1.3 `/api/admin/**` 的管理员保护
4. Story 2.1 课程列表页面与接口接入
5. Story 2.2 带分页的笔记列表接口
6. Story 2.3 笔记详情页
7. Story 2.4 笔记浏览量支持

说明：
- 这一批的目标是尽快把身份能力和公开浏览主链路立起来。
- 即便暂时没有完整发布能力，也能先形成“登录 + 浏览”的基础演示路径。
- 当前详情接口已递增 `view_count`，浏览量支持已提前补齐。

### 第 2 批：内容创作主链路
8. Story 3.1 发布笔记（已通过前后端联调验收）
9. Story 3.4 前端笔记发布页面（已通过前后端联调验收，编辑模式拆分到 Story 3.2）
10. Story 3.5 Markdown 文件导入（已完成）
11. Story 1.4 笔记与评论归属校验（随编辑、删除和评论写接口分阶段验收；笔记编辑部分已完成）
12. Story 3.2 编辑自己的笔记（已完成）
13. Story 3.3 删除自己的笔记（已完成）

说明：
- 这一批结束后，系统将具备真实内容供给能力。
- 当前 `3.1` 发布链路、`3.4` 发布页面、`3.5` Markdown 导入、`3.2` 编辑链路和 `3.3` 删除链路均已在当前代码中落地。
- `1.4` 是后端资源所有者校验边界，不是独立于写接口提前完成的页面或接口；笔记编辑 / 删除归属校验已落地，评论相关归属校验仍需在后续 Story 中继续验收。

### 第 3 批：评论互动
14. Story 4.1 评论列表查询（已完成）
15. Story 4.2 发表评论（已完成）
16. Story 5.4 管理员删除评论（已完成）

说明：
- 评论展示和发布已在详情页形成最小互动闭环。
- `Story 5.1`、`Story 5.2`、`Story 5.3` 与 `Story 5.4` 已按当前代码事实完成，后台治理 MVP 已形成闭环。
- 原 MVP 实现型主线和 Epic 8 已完成；Story 9.1、9.2 已完成，当前 post-MVP 下一条为 Story 9.3-A。

### 第 4 批：后台治理与统计
17. Story 5.1 后台入口与前端路由保护
18. Story 5.2 后台统计卡片
19. Story 5.3 管理员删除笔记
20. Story 5.4 管理员删除评论（已完成）

说明：
- 浏览量支持已在详情接口中落地，管理台统计可直接复用 `note.view_count`。
- 管理台依赖已有内容、评论和浏览数据，过早做会变成空壳页面。

### 第 5 批：AI 学习助手
21. Story 6.1 基于笔记内容的 AI 对话
22. Story 6.2 学习总结生成
23. Story 6.3 思维导图渲染

说明：
- AI 不是最先做的功能，它依赖稳定的笔记详情和真实内容数据。
- `6.1` 需要自带最小 grounded 提示词和“无法根据当前笔记确定”的兜底，避免开放域幻觉。
- `6.2` 在 `6.1` 稳定后紧跟推进，复用同一套笔记内容约束和 AI 编排骨架。

### 第 6 批：内容合规基础

24. Story 8.1 AC 自动机敏感词检测与写入闸门（`done`）
25. Story 8.2 内容合规配置重载与运行保障（`done`）

说明：
- 先保护笔记正文和评论写入链路，再把合规能力复用给 Python Agent 输入。
- 8.1 的手写 matcher、归一化、写入闸门、专项自动化测试和独立 review 已完成。
- 8.2 的运行期管理端重载入口、状态、观测、安全日志、并发验证、运维说明和独立 review 已完成。

### 第 7 批：Python Agent 升级

26. Story 9.1 Python Agent 服务基础与内部协议（`已完成`）
27. Story 9.2 Java-Python AI 对话迁移与 SSE 兼容（`done`）
28. Story 9.3-A Agent 工具协议与 Python 白名单执行（`ready-for-dev`）
29. Story 9.3-B Java 工具执行边界与权限校验（`backlog`）
30. Story 9.3-C 工具审计、幂等、Prompt 版本与合规闸门（`backlog`）
31. Story 9.3-D Agent 跨请求熔断与健康检查路由（`backlog`）

说明：
- 前端继续只访问 Spring Boot；Python 是内部服务。
- Java 保留 JWT、权限、笔记读取、会话历史、消息落库和前端 SSE 契约。
- Python 不直接访问业务数据库，涉及业务数据的工具必须由 Java 校验并执行。
- Spring AI 在迁移期间作为现有实现保留，是否长期移除由 Story 9.1 的架构决策确认。

## 最小演示闭环对应的最短路径
如果时间极紧，建议先完成以下最小集合：
1. Story 1.1
2. Story 1.2
3. Story 2.1
4. Story 2.2
5. Story 2.3
6. Story 3.1
7. Story 4.1
8. Story 4.2
9. Story 5.1
10. Story 5.2
11. Story 6.1

## 不建议提前推进的内容
- 不建议在笔记详情未稳定前提前做 AI
- 不建议在真实数据不足前重投入后台图表
- 不建议先做课程 CRUD，而忽略笔记主链路
- 不建议跳过 Story 8.1 直接把用户输入转发给 Python Agent
- 不建议让 Python 直接连接业务数据库或接收前端 JWT
- 不建议在一个 Story 中同时完成服务拆分、对话迁移和全部 Agent 工具

# 文档知识库

## 目的

将本目录作为面向 agent 的项目知识主仓库使用。`AGENTS.md` 是导航地图，这里保存更稳定、可持续更新的事实文档。

## 何时阅读

当你需要先了解项目事实、范围边界、查阅资料和执行计划分别放在哪里时，先读本文件。

## 事实来源

本文档是仓库文档的顶层索引；更具体的事实以各链接文档为准。

## 最后更新

`/docs` 文档体系已根据当前代码和 active 执行计划复核到 2026-10-14。Epic 1-8 已完成；Story 8.1 / 8.2 的实现、专项测试、独立代码审查和 follow-up 均已收口。Story 9.1 已完成 FastAPI 服务骨架、健康检查、服务认证、Pydantic 请求校验、模拟 SSE 接口和自动化测试；Story 9.2 已完成 Java-Python 对话迁移与 SSE 兼容验收。Story 9.3-A 的学习工具协议与双重白名单已实现，当前为 review；Story 9.3-B 已实现 Java 工具执行边界、一次性 capability 和 Python callback，完成自动化验证和独立审查补丁，当前为 review 待验收；9.3-C/D 仍待开始。

## 知识地图

- `architecture/`：稳定的项目结构、当前实现形态、认证边界与数据模型
- `product-specs/`：目标产品范围、用户可见行为与验收边界
- `references/`：接口、权限、数据字典、演示清单等查阅型资料
- `exec-plans/`：进行中的计划、已完成计划与技术债记录
- `generated/`：可由代码或 schema 再生成的事实快照
- `archive/`：保留历史资料，不作为主导航入口
- `决策/`：系统技术选型与重大架构决策知识库（ADR）

## 按任务查找文档

- 看项目详细设计说明书：`docs/项目详细设计说明书.md`
- 看当前系统结构：`docs/architecture/index.md`
- 看系统重大技术与架构决策：`docs/决策/README.md`
- 看参考资料总索引：`docs/references/README.md`
- 看当前后端事实：`docs/architecture/backend.md`
- 看当前前端事实：`docs/architecture/frontend.md`
- 看当前认证与权限进度：`docs/architecture/auth-and-rbac.md`
- 看目标产品需求：`docs/product-specs/campus-notes-prd.md`
- 看 RAG 与划词解释产品规格：`docs/product-specs/rag-knowledge-navigation.md`
- 看按 Epic 分类的接口列表：`docs/references/api-list-by-epic.md`
- 看数据库视图设计：`docs/references/database-view-design.md`
- 看 GitHub 第三方登录实现：`docs/references/github-oauth-login.md`
- 看角色与权限矩阵：`docs/references/permissions-matrix.md`
- 看自定义工具与组件用法：`docs/references/utils-and-components.md`
- 看新机器如何用 mise 安装并启动项目：`docs/references/mise-setup.md`
- 看测试基建当前事实（按 Epic/Story 分类的覆盖清单）：`docs/architecture/testing.md`
- 看测试编写规范、ApiFox 流程、联调清单：`docs/references/testing-strategy.md`
- 看内容合规重载和故障恢复：`docs/references/content-compliance-operations.md`
- 看按 Story 的演示证据清单（截图 / API 用例 / 单测引用）：`docs/references/testing-report.md`
- 看前端页面与页面状态设计清单：`docs/references/frontend-page-design-list.md`
- 看项目进度看板：[`STATUS.md`](STATUS.md)
- 看项目进度摘要兼容入口：`docs/project-progress.md`
- 看当前执行计划：`docs/exec-plans/active/README.md`
- 看数据结构快照：`docs/generated/db-schema.md`

## 当前代码现实提醒

截至当前代码进度：

- 后端已不止有 `GET /api/course`，还已实现 `POST /api/user/login`
- 后端已实现 `POST /api/user/register`，新用户默认学生角色并返回登录结果；注册链路当前已接入邮箱验证码
- 后端已具备用户端 / 管理端 JWT 鉴权基础设施
- 前端已有正式 Vue 3 + Vite + TypeScript 工程
- 前端已有 `/login`、`/register` 和密码找回相关页面
- 前端已接入课程列表业务页：`/` 重定向到 `/courses`，`/courses` 调用 `GET /api/course` 展示课程列表
- 前端已接入笔记列表业务页：`/notes` 调用 `GET /api/note` 展示分页笔记列表，`/courses` 的 `查看笔记` 入口会跳转到 `/notes?courseId=`
- 前端顶部导航已接入笔记搜索：`GET /api/note/search` 返回后端分页搜索结果，前端下拉面板每页展示 6 条且不会递增浏览量
- 前端已接入笔记详情业务页：`/notes/:id` 调用 `GET /api/note/{id}`，并使用 `md-editor-v3` 的 `MdPreview` 展示 Markdown 正文；当前 `mermaid` 代码块也会在详情页按图形渲染
- 后端已接入 Flyway，`backend/src/main/resources/db/migration/V1__init_schema.sql` 是当前初始化迁移脚本
- 后端笔记详情访问已递增 `note.view_count`，`Story 2.4` 浏览量支持已随详情接口补齐
- 后端已实现 `POST /api/user/note` 发布笔记链路，包含请求 DTO 校验、登录用户上下文、课程存在性校验、插入 SQL 和新笔记 ID 返回；`Story 3.1` 已通过前后端联调验收
- 后端已实现 `GET /api/user/note/{id}/edit` 和 `PUT /api/user/note/{id}`，编辑回显不递增浏览量，编辑保存会在 Service 层校验当前用户是否为笔记作者；`Story 3.2` 已通过前后端联调验收
- 当前 `Story 3.4` 前端笔记发布页已完成：`/note/publish` 路由、登录守卫、课程选择、Markdown 编辑、导入 Markdown、发布提交和详情跳转已通过前后端联调；编辑模式拆分到 `Story 3.2`
- `Story 1.4` 已按当前接口范围完成：笔记编辑 / 删除校验作者归属，评论发布使用后端登录用户上下文；后续新增写接口继续复用同一 Service 约束
- 当前 `App.vue` 已展示“发布笔记”入口并指向 `/note/publish`，正式路由和发布页面已注册；原 deferred work 已关闭
- 当前 `Story 3.5` Markdown 文件导入已在发布页中通过前端 `FileReader` 落地，合法导入并发布主路径已通过前后端联调；非法扩展名、空文件和读取失败提示手工验收均正常
- 前端已新增 `/notes/:id/edit` 编辑页，接入笔记编辑回显和保存接口；个人中心 `/user/personal-center` 已接入当前用户资料、统计、我的笔记列表和按课程统计的详细数据图表，并提供我的笔记编辑 / 删除入口
- 当前 `Story 3.3` 删除自己的笔记已按代码事实落地：后端已实现 `DELETE /api/user/note/{id}`、Service 层作者归属校验和按 id 删除；前端个人中心已接入删除确认、真实 API 调用、成功提示和列表刷新
- 后端已实现手写 `SensitiveWordMatcher`、Markdown 可见文本归一化、严格 UTF-8 配置加载和笔记发布 / 编辑、评论发布写入闸门；Epic 8 专项自动化测试与独立 review 已完成
- Epic 9 的 Story 9.1 已初始化独立 `agent-service`：提供 `GET /internal/health`、带 `AGENT_SERVICE_TOKEN` 的 `POST /internal/v1/agent/runs/stream`、Pydantic 请求模型和本地 REST Client / pytest 验证入口；Story 9.2 已完成 Java Agent Client、DeepSeek 流式问答迁移、首 token 前安全降级、取消与消息落库验收；原 Story 9.3 已拆为 9.3-A（工具协议与 Python 白名单）、9.3-B（Java 执行边界）、9.3-C（审计与合规）和 9.3-D（熔断与健康路由）
- Story 9.3-A 已实现 `v1` 工具调用模型、当前笔记强类型学习工具、整批预校验、5 轮/10 秒/8000 字符安全边界和工具路径 30 秒整体预算；Java 后端派生学习工具授权列表，固定安全错误不降级，前端、鉴权、9.2 状态机和数据库不变。
- Story 9.3-B 新增 `read_session_context` 与 `POST /internal/v1/agent/tools/execute`，通过独立服务认证、Java 独占签名密钥、60 秒 capability、一次性 nonce 和用户/笔记/会话归属校验读取成功消息；完整 callback envelope 限制为 8000 UTF-8 字节，Python 原样转发 capability 并限制每请求只尝试一次业务工具。部署支持单 Java 实例；当前验证使用确定性替身，真实 provider/MySQL 联调尚未执行。
- 后端当前已新增 `GET /api/note/{noteId}/comments` 和 `POST /api/user/comments`；前端详情页也已通过 `NoteCommentsSection` 接入评论列表、登录后发表评论和提交后刷新
- 当前 `Story 5.1` 后台路由与布局已完成集中验收：前端已新增 `/admin/login`、`/admin` 路由空间、后台布局骨架、管理员登录页、仪表盘 / 笔记 / 评论 / 课程占位页和前端管理员守卫；管理员不需要普通前台可见后台入口
- 当前 `Story 5.4` 后台评论治理也已按代码事实落地：后端已实现 `GET /api/admin/comment`、`GET /api/admin/comment/note-titles`、`DELETE /api/admin/comment/{id}`，前端 `/admin/comments` 已接入真实评论列表、按笔记标题筛选、删除确认与删除后刷新
- 当前 `Story 7.1` 后台课程 CRUD 已按代码事实落地：后端已实现 `GET /api/admin/course`、`GET /api/admin/course/departments`、`POST /api/admin/course/add`、`PUT /api/admin/course/{id}`、`DELETE /api/admin/course/{id}`，前端 `/admin/courses` 已接入真实课程列表、新增、编辑、单删与批量删除
- 当前后端 `pom.xml` 已引入 JustAuth 和 OAuth2 client 依赖，GitHub 第三方登录已实现授权跳转、回调处理、一次性登录 ticket 交换、本地用户映射和前端 `/oauth/callback` 落地。
- 当前后端已引入 Spring AI OpenAI 兼容模型依赖，并已实现 `/api/user/note/{id}/ai/sessions/**` 会话历史与流式问答接口；前端笔记详情页已提供 AI 会话侧栏。用户可直接在 AI 会话中要求总结当前笔记并已通过前后端联调；`Story 6.3` 也已通过 `POST /api/user/note/{id}/ai/mindmap` 与前端 `NoteMindmapPanel.vue` + Markmap 渲染落地，Epic 6 当前按代码事实视为 `done`。
- 2026-05-21 已补齐一轮后端缓存层优化：课程列表、笔记列表、顶部搜索、评论列表、后台统计、个人中心统计/笔记列表/课程归档、后台评论列表与标题筛选均已接入 Spring Cache；笔记、评论、用户删除等写操作同步增加对应缓存失效，当前属于性能与一致性增强，不改变 Sprint 主线和下一条 Story
- 后端当前还已实现 `PUT /api/user/profile`、`PUT /api/user/email`、`PUT /api/user/reset-password`、`DELETE /api/user/account` 和 `POST /api/verification/send-code`，邮箱验证码当前依赖 Redis
- 当前 `backend/src/main/resources/application-dev.yml`、`backend/README.md` 和 `application.yml` 已对齐 Redis / SMTP / `app.mail.from` / JWT 密钥的本地 dev profile 配置说明；邮箱验证码当前通过 `POST /api/verification/send-code` 按 `REGISTER`、`PASSWORD_CHANGE`、`PASSWORD_RESET`、`EMAIL_CHANGE` 四类用途路由到对应邮箱目标
- 当前前端视图目录已从 `frontend/src/views/users/*` 收敛为 `frontend/src/views/auth/*`、`frontend/src/views/courses/*`、`frontend/src/views/notes/*` 和 `frontend/src/views/user/*`，路由已按新目录组织
- 当前仓库已新增 `backend/src/main/resources/db/migration/V3__add_user_oauth_account_table.sql` 和 `V4__simplify_user_oauth_account_table.sql`，第三方登录账号绑定表、JustAuth GitHub 登录控制器、实体、Mapper、Service 和前端回调页均已进入当前代码现实。
- 当前详情页和发布页统一依托 `md-editor-v3` 承接 Markdown 预览 / 编辑能力；项目已移除对 `markdown-it`、`markdown-it-texmath`、`katex` 的显式直接依赖
- 当前 `frontend/src/main.ts` 已集中配置 `md-editor-v3` 的 Mermaid 渲染选项，`frontend/src/views/notes/NoteDetailView.vue` 不再禁用 Mermaid 代码块预览
- 当前 `Story 7.4` 拖拽式 Markdown 导入也已按代码事实落地：发布页导入区域已绑定拖拽事件，支持拖入 `.md` / `.markdown` 文件后用前端 `FileReader` 按 UTF-8 读取并回填编辑器
- 前端已引入 Axios、Element Plus 和 Element Plus Icons，并建立基础请求封装
- `/docs` 中涉及“当前实现现状”的文档应优先以代码事实为准

## 维护规则

- 将“当前事实”和“目标行为”分开写
- 优先维护小而聚焦的文档，不把所有内容堆到一个总览里
- 只要公开契约或权限行为变化，就同步更新相关参考文档
- 主导航不要通过 `archive/` 转发
- 核心文档使用 ASCII 文件名，Markdown 内容保持 UTF-8 编码

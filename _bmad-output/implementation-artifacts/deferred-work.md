## Deferred from: code review of story-2.2-note-list-pagination (2026-04-12)

- [x] 顶部导航仍保留 `/about` 死链，属于 Story 2.1 遗留问题，不阻塞 Story 2.2 笔记列表验收，但应在公共导航收尾时移除或恢复对应路由。

Resolved: 2026-04-13，已将顶部导航从未注册的 `/about` 改为已注册的 `/notes`。

## Current Deferred Work Check (2026-05-27)

- 已关闭 2026-04-17 记录的 `/note/publish` 发布入口 deferred work：`frontend/src/router/index.ts` 已注册 `/note/publish`，并使用 `meta.requireAuth` 保护；`frontend/src/views/notes/NotePublishView.vue` 已落地发布页。
- Story 2.4 浏览量递增已随 `GET /api/note/{id}` 落地，当前状态为 `done`，不再作为 backlog 或 deferred work 跟踪。
- Story 3.1 后端发布接口已完成并通过前后端联调验收。
- Story 3.2 编辑自己的笔记已完成并通过前后端联调验收；2026-04-24 已确认个人中心 / 我的笔记入口可直达 `/notes/{id}/edit`，原 deferred work 已关闭。
- 顶部笔记搜索已从 `GET /api/note/search-index` + 前端 Fuse.js 本地索引，收敛为 `GET /api/note/search` 后端分页搜索；当前文档、API 契约和前端架构说明已按新接口对齐，该改动不改变下一条 Story。
- Story 3.4 当前为 `done`：发布页面、课程选择、Markdown 编辑器、提交成功跳转已落地并通过前后端联调验收；编辑模式已拆分并随 Story 3.2 完成。
- Story 3.5 当前为 `done`：发布页已实现前端 `FileReader` Markdown 导入、扩展名校验、2MB 大小限制、空文件和读取失败提示；`pnpm build` 已通过，非法扩展名、空文件和读取失败提示手工验收均正常。
- 笔记详情页 Markdown 渲染已从项目显式维护的 `markdown-it` / `markdown-it-texmath` / `katex` 链路切换为 `md-editor-v3` 的 `MdPreview`；直接依赖已清理，Story 2.3 状态保持 `done`。
- Story 3.3 当前为 `done`：`DELETE /api/note/{id}`、作者归属校验、个人中心删除确认、真实删除请求和列表刷新均已在当前代码中落地。
- `_bmad-output/implementation-artifacts/sprint-status.yaml` 已确认存在并与 `/docs` 当前计划重新对齐：`epic-6 = in-progress`、`6-1-note-ai-chat = done`、`6-2-note-summary = done`、`6-3-mindmap-rendering = ready-for-dev`。当前 AI 对话与学习总结均已落地，下一条具体功能 Story 为 `6.3` Markmap 思维导图渲染。
- 2026-05-17 已确认 GitHub 第三方登录 deferred work 已按当前代码事实关闭：`OAuthController`、`OAuthLoginServiceImpl`、`UserOauthAccountMapper.xml`、`LoginView.vue` 和 `OAuthCallbackView.vue` 已形成授权跳转、回调、ticket 交换、本地用户映射和前端登录态落地闭环；该认证增强不改变下一条 Story。
- 2026-04-30 已关闭“Story 4.1 尚无独立 story 文件”的文档缺口：`docs/exec-plans/active/story-4.1-comment-list.md` 已新增，`4-1-comment-list` 已提升为 `ready-for-dev`，下一步应直接进入实现而非继续补计划文档。
- 2026-05-15 已确认验证码本地配置文档漂移已关闭：`backend/src/main/resources/application-dev.yml.example`、`backend/README.md`、`application.yml` 与 `docs/references/api-contracts.md` 已对齐 Redis / SMTP / `app.mail.from` 的 dev profile 配置事实。
- 2026-05-08 已关闭“Story 5.1 尚无独立 story 文件”的文档缺口：`docs/exec-plans/active/story-5.1-admin-routes-layout.md` 已新增并记录当前 `in-progress` 状态；该 Story 已于 2026-05-09 完成集中验收。
- 2026-05-13 已关闭后台评论治理 deferred work：`AdminCommentController`、`CommentServiceImpl.adminCommentList()`、`CommentMapper.xml`、`frontend/src/api/admin.ts` 与 `frontend/src/views/admin/AdminCommentsView.vue` 已共同形成 `Story 5.4` 闭环。
- 2026-05-13 已关闭 schema 删除规则文档漂移：`docs/generated/db-schema.md` 已与 Flyway 迁移重新对齐，`note.user`、`note.course`、`comment.user` 标注为 `ON DELETE RESTRICT`，`comment.note` 标注为 `ON DELETE CASCADE`。
- 2026-05-27 已关闭 Story 6.1 AI 对话 deferred work：`UserNoteAiController`、`AiNoteServiceImpl`、AI 会话迁移脚本、`frontend/src/api/ai.ts`、`NoteAiPanel` 和详情页接入已形成会话历史、最近消息记忆与 SSE 流式问答闭环；用户也已可通过同一 AI 会话直接要求总结当前笔记，且前后端联调通过，因此 Story 6.2 按当前实现口径关闭。后续 deferred work 转为 Markmap 思维导图和更严格的 grounding guardrails。

## Deferred from: code review of story-3.2-note-edit-own (2026-04-19)

- [x] 编辑页暂无应用内入口。Resolved: 2026-04-24，个人中心“我的笔记”列表已提供编辑入口并可直达 `/notes/{id}/edit`。

## Deferred from: code review of story-6.3-note-mindmap (2026-05-28)

- [ ] 思维导图请求未支持 AbortSignal — `frontend/src/composables/useNoteMindmap.ts` + `frontend/src/api/ai.ts`：用户切笔记或关闭面板后，HTTP 请求仍在后端跑、连接占用直到完成；前端拿到响应也只是丢弃。改造涉及 `request.ts` 公共抽象，属于通用能力增强，不阻塞当前 Story 6.3 验收。
- [ ] 模型自带 `# 标题` 但格式偏差（缺空格 / NBSP / BOM）时被 `sanitizeMindmapMarkdown` 多套一层根 — `AiNoteServiceImpl.java:428-431`：system prompt 强约束下罕见命中，影响仅是根标题降级；与单行围栏修复同源，留待后续 polish 一起加正则归一化。

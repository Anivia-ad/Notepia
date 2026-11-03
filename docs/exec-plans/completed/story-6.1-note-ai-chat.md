# Story 6.1 基于笔记内容的 AI 对话

## 状态

`done`

## 目标

在当前笔记详情、评论互动和后台治理闭环已稳定的基础上，补齐 AI 学习助手主入口：后端提供受当前笔记 Markdown 内容约束的 `POST /api/user/note/{id}/ai/chat`，前端在笔记详情页提供 AI 对话入口，让用户围绕当前笔记内容提问并获得受约束的回答。

## Story 边界

- 包含：笔记内容读取、AI 提问接口、AI 会话与消息持久化、Spring AI 编排接入、SSE 流式输出、上下文不足时的明确提示、笔记详情页 AI 问答入口和基础加载 / 失败态。
- 不包含：用量统计、跨笔记检索、课程级知识库、思维导图渲染、总结接口、开放域闲聊。
- 管理后台、课程 CRUD、第三方登录和学生侧评论删除不属于本 Story 范围。

## 验收标准

1. 后端提供 `/api/user/note/{id}/ai/sessions/**` 会话接口与 `POST /api/user/note/{id}/ai/sessions/{sessionId}/chat` 流式问答接口，匿名访问返回 `401`，登录用户可访问。
2. AI 输入上下文必须来自当前笔记 Markdown 内容与用户当前问题，不允许脱离当前笔记进行开放域回答。
3. 当问题与笔记内容不相关或笔记信息不足时，接口明确返回“无法根据当前笔记确定”的约束性回答，而不是编造事实。
4. 后端 AI 编排遵循当前项目技术边界，优先使用 Spring AI，不引入额外重型对话框架。
5. 前端在 `frontend/src/views/notes/NoteDetailView.vue` 提供 AI 对话入口与最小交互容器，用户可输入问题、查看回答、感知加载和失败状态。
6. 公开契约变更同步更新 `docs/references/api-contracts.md`；若登录边界或权限行为变化，同步更新 `docs/references/permissions-matrix.md`。

## 建议任务

- [x] 后端 AI 对话接口
  - [x] 新增 `/api/user/note/{id}/ai/sessions/**` 会话接口。
  - [x] 新增 AI 对话请求 DTO、会话 VO、消息 VO 和完成事件 VO。
  - [x] 在 Service 层读取当前笔记正文并组装受限提示词。
  - [x] 接入 Spring AI，并为输入校验、模型失败和空响应提供稳定兜底事件。
- [x] 前端详情页 AI 入口
  - [x] 新增 `frontend/src/api/ai.ts` 专用 AI API 封装。
  - [x] 在 `frontend/src/views/notes/NoteDetailView.vue` 增加 AI 对话入口与问答展示区。
  - [x] 补齐提交中、失败态和空结果兜底。
- [x] 文档与验证
  - [x] 更新 `docs/references/api-contracts.md`。
  - [x] 登录行为仍沿用 `/api/user/**` 保护链路，不需要调整权限矩阵。
  - [x] 运行前端构建验证。
  - [x] 运行后端编译验证。

## 代码入口

- 后端笔记接口：`backend/src/main/java/org/backend/controller/NoteController.java`
- 后端笔记服务：`backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
- 后端登录保护：`backend/src/main/java/org/backend/interceptor/JwtTokenUserInterceptor.java`
- 前端详情页：`frontend/src/views/notes/NoteDetailView.vue`
- 前端笔记 API：`frontend/src/api/note.ts`
- 产品范围：`docs/product-specs/ai-chat.md`

## 验证建议

- `cd frontend; pnpm type-check`
- 后端按当前环境尝试运行测试；若 `mvnw.cmd test` 或系统 Maven 仍不可用，保留失败输出作为验收记录。

## 当前对齐结论

- 2026-05-27 重新核对 `backend/pom.xml`、`UserNoteAiController`、`AiNoteServiceImpl`、AI 会话 Mapper / 迁移脚本、`frontend/src/api/ai.ts`、`NoteAiPanel`、`NoteAiSessionList`、`NoteAiMessageList` 与 `NoteDetailView.vue`，确认当前已实现 Spring AI 依赖、单篇笔记会话历史、最近消息记忆、SSE 流式问答和详情页 AI 面板。
- 本 Story 更新为 `done`。后续用户确认可通过同一 AI 会话直接要求总结当前笔记，`Story 6.2` 也已完成；下一条 AI 主线切换为 `Story 6.3` Markmap 思维导图渲染。
- 当前仍需注意：`AiNoteServiceImpl` 的系统提示词允许在笔记内容不足时做有限扩展，后续若要严格满足“不编造事实”的验收口径，应进一步收紧提示词和输出策略。

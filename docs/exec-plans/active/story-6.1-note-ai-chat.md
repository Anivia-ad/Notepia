# Story 6.1 基于笔记内容的 AI 对话

## 状态

`ready-for-dev`

## 目标

在当前笔记详情、评论互动和后台治理闭环已稳定的基础上，补齐 AI 学习助手主入口：后端提供受当前笔记 Markdown 内容约束的 `POST /api/user/note/{id}/ai/chat`，前端在笔记详情页提供 AI 对话入口，让用户围绕当前笔记内容提问并获得受约束的回答。

## Story 边界

- 包含：笔记内容读取、AI 提问接口、最小请求 DTO / 响应 VO、Spring AI 编排接入、上下文不足时的明确提示、笔记详情页 AI 问答入口和基础加载 / 失败态。
- 不包含：多轮会话持久化、流式输出、用量统计、跨笔记检索、课程级知识库、思维导图渲染、总结接口、开放域闲聊。
- 管理后台、课程 CRUD、第三方登录和学生侧评论删除不属于本 Story 范围。

## 验收标准

1. 后端提供 `POST /api/user/note/{id}/ai/chat`，匿名访问返回 `401`，登录用户可访问。
2. AI 输入上下文必须来自当前笔记 Markdown 内容与用户当前问题，不允许脱离当前笔记进行开放域回答。
3. 当问题与笔记内容不相关或笔记信息不足时，接口明确返回“无法根据当前笔记确定”的约束性回答，而不是编造事实。
4. 后端 AI 编排遵循当前项目技术边界，优先使用 Spring AI，不引入额外重型对话框架。
5. 前端在 `frontend/src/views/notes/NoteDetailView.vue` 提供 AI 对话入口与最小交互容器，用户可输入问题、查看回答、感知加载和失败状态。
6. 公开契约变更同步更新 `docs/references/api-contracts.md`；若登录边界或权限行为变化，同步更新 `docs/references/permissions-matrix.md`。

## 建议任务

- [ ] 后端 AI 对话接口
  - [ ] 新增 `POST /api/user/note/{id}/ai/chat`。
  - [ ] 新增 AI 对话请求 DTO 与响应 VO。
  - [ ] 在 Service 层读取当前笔记正文并组装受限提示词。
  - [ ] 接入 Spring AI，并为上下文不足场景提供稳定兜底文案。
- [ ] 前端详情页 AI 入口
  - [ ] 扩展 `frontend/src/api/note.ts` 或新增专用 AI API 封装。
  - [ ] 在 `frontend/src/views/notes/NoteDetailView.vue` 增加 AI 对话入口与问答展示区。
  - [ ] 补齐提交中、失败态和空结果兜底。
- [ ] 文档与验证
  - [ ] 更新 `docs/references/api-contracts.md`。
  - [ ] 如登录行为说明变化，更新 `docs/references/permissions-matrix.md`。
  - [ ] 运行前端类型检查。
  - [ ] 尝试运行后端测试；若本地 Maven 环境仍不可用，记录具体失败原因。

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

- 2026-05-22 重新核对 `backend/pom.xml`、后端 controller / service 目录与 `frontend/src/views/notes/NoteDetailView.vue`，确认当前仍未引入 Spring AI，也尚未存在 `POST /api/user/note/{id}/ai/chat`、AI Service 或详情页 AI 面板。
- 因此本 Story 继续保持 `ready-for-dev`，且仍是当前唯一明确的下一条主线 Story。

# Story 6.3 笔记思维导图渲染

## 状态

`done`

## 目标

在 `Story 6.1` AI 对话和 `Story 6.2` 学习总结已落地的基础上，补齐 Epic 6 的最后一个主能力：围绕当前笔记生成适合 Markmap.js 渲染的结构化大纲，并在笔记详情页提供思维导图查看入口，形成 AI 学习助手的完整复习闭环。

## Story 边界

- 包含：基于当前笔记内容生成思维导图 Markdown 大纲或等价结构、受登录保护的后端接口、前端详情页的思维导图入口、Markmap.js 渲染、加载 / 空态 / 失败态、与当前 AI 会话能力的协同。
- 不包含：跨笔记知识图谱、图片导出、可视化拖拽编辑、课程级知识库、多模型切换、后台 AI 监控。
- `Story 6.2` 当前已按“在同一 AI 会话中直接要求总结当前笔记”完成验收，因此本 Story 不要求补一个独立文本总结页面。

## 验收标准

1. 后端提供受 `/api/user/**` 登录保护的思维导图接口，建议路径为 `POST /api/user/note/{id}/ai/mindmap`。
2. 思维导图输入上下文必须来自当前笔记 Markdown 内容；当内容不足以生成有效大纲时，接口返回明确的失败提示，而不是编造结构。
3. 返回结果应能稳定映射为 Markmap.js 可渲染内容，优先使用 Markdown 层级大纲，避免前端再做高风险自由拼装。
4. 前端在 `frontend/src/views/notes/NoteDetailView.vue` 或其关联组件中提供思维导图查看入口，并处理加载、失败、空内容和重新生成。
5. 思维导图入口应复用当前已落地的 AI 登录态、笔记内容读取和请求封装边界，不新增开放域聊天能力。
6. 公开契约变更同步更新 `docs/references/api-contracts.md`；若渲染链路或范围假设变化，同步更新 `docs/architecture/system-overview.md` 和相关执行计划文档。

## 建议任务

- [ ] 后端思维导图接口
  - [ ] 设计 `POST /api/user/note/{id}/ai/mindmap` 请求与响应结构。
  - [ ] 复用当前 `AiNoteServiceImpl` 的笔记读取、登录用户上下文和 Spring AI 编排能力。
  - [ ] 收紧提示词，要求模型返回适合 Markmap.js 渲染的层级 Markdown 大纲。
  - [ ] 为空笔记、结构化结果为空、模型失败等场景提供稳定兜底。
- [ ] 前端思维导图渲染
  - [ ] 新增或扩展 `frontend/src/api/ai.ts` 思维导图请求封装。
  - [ ] 在详情页 AI 区域增加“生成思维导图”入口，避免与现有会话区互相干扰。
  - [ ] 集成 Markmap.js 渲染，并补齐加载态、失败态和空态。
- [ ] 文档与验证
  - [ ] 更新 `docs/references/api-contracts.md`、`docs/architecture/system-overview.md` 和 Sprint 跟踪文档。
  - [ ] 运行前端类型检查与构建验证。
  - [ ] 在可用 Maven 环境执行后端编译或测试验证。

### Review Findings

> 2026-05-28 BMAD code review（Blind Hunter + Edge Case Hunter + Acceptance Auditor），原始 14 条，去重并丢弃 2 条噪声后留存 12 条；2026-05-28 walkthrough 全部应用 1 条 decision-needed + 9 条 patch + 1 条 patch（截断策略升级为结构感知截断），2 条 defer 进入 deferred-work。

- [x] [Review][Decision] 超长笔记 prompt 无截断保护 → 已落地：阈值 10000 中文字符，结构感知截断（段落 / 行边界回退 + ``` 围栏对称性兜底） — `AiNoteServiceImpl.java`
- [x] [Review][Patch] catch 吞 cause 不记 log，多种故障合流 [`AiNoteServiceImpl.java:158-170`]
- [x] [Review][Patch] sanitizeMindmapMarkdown 单行围栏只剥尾不剥头 [`AiNoteServiceImpl.java:418-428`]
- [x] [Review][Patch] `MIN_MINDMAP_LENGTH` 在拼根节点之后判定，空检查永远命中不了 [`AiNoteServiceImpl.java:172-176`]
- [x] [Review][Patch] noteId 切换时 await 中的 renderMindmap 创建脏 Markmap 实例 [`NoteMindmapPanel.vue:38-58`]
- [x] [Review][Patch] `transformer.transform()` 抛异常无回退，svg 静默空白 [`NoteMindmapPanel.vue:42`]
- [x] [Review][Patch] noteId 为 0/NaN/undefined 时点击按钮静默无效 [`useNoteMindmap.ts:38-44`]
- [x] [Review][Patch] axios 全局 5s 超时让 AI 同步调用必败 [`frontend/src/api/ai.ts` 调用 `request.ts:9`]
- [x] [Review][Patch] HTTP 5xx + silentError 把英文 axios 消息直接渲染 [`useNoteMindmap.ts:67-72`]
- [x] [Review][Patch] `system-overview.md` 章节 8.5 仍标「规划中」，未同步本接口为已实现 [`docs/architecture/system-overview.md:221`]
- [x] [Review][Defer] mindmap 请求未支持 AbortSignal [`useNoteMindmap.ts` + `api/ai.ts`] — deferred, pre-existing：改造涉及 `request.ts` 公共抽象，属能力增强
- [x] [Review][Defer] 模型自带 `# 标题` 但格式偏差（缺空格 / NBSP）时被多套一层根 [`AiNoteServiceImpl.java:428-431`] — deferred, pre-existing：system prompt 强约束下罕见命中，与 F2 修复同源

## 代码入口

- 后端 AI 控制器：`backend/src/main/java/org/backend/controller/UserNoteAiController.java`
- 后端 AI 服务：`backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java`
- 前端 AI API：`frontend/src/api/ai.ts`
- 前端 AI 交互：`frontend/src/composables/useNoteAiChat.ts`
- 前端详情页：`frontend/src/views/notes/NoteDetailView.vue`
- 前端 AI 面板：`frontend/src/components/notes/NoteAiPanel.vue`
- 产品范围：`docs/product-specs/ai-chat.md`

## 验证建议

- `cd frontend; pnpm type-check`
- `cd frontend; pnpm build`
- 后端按当前环境尝试运行测试；若 `mvnw.cmd test` 或系统 Maven 仍不可用，保留失败输出作为验收记录。

## 当前对齐结论

- 2026-05-27 重新核对 `UserNoteAiController`、`AiNoteServiceImpl`、`frontend/src/api/ai.ts`、`useNoteAiChat.ts`、`NoteAiPanel.vue` 与 `NoteDetailView.vue`，确认当前代码已完成 AI 会话历史、SSE 流式问答和通过会话完成的学习总结。
- 当前代码已实现 `POST /api/user/note/{id}/ai/mindmap`，前端已通过 `NoteMindmapPanel.vue` 接入 Markmap.js 渲染，因此本 Story 已关闭为 `done`。
- Epic 6 已完成；`Story 7.2` 更丰富的后台图表和 `Story 7.3` 全局异常处理优化也已在 2026-06-14 项目收口复核中关闭为 `done`。
- 2026-05-28：本 Story 已按上述设计实现并通过 `pnpm type-check` 与 `pnpm build`。后端落地 `MindmapResponse` VO、`AiNoteService.generateMindmap()`、`AiNoteServiceImpl.generateMindmap()` + `sanitizeMindmapMarkdown()` 与 `POST /api/user/note/{id}/ai/mindmap`；前端新增 `frontend/src/composables/useNoteMindmap.ts` 与 `frontend/src/components/notes/NoteMindmapPanel.vue`，`NoteAiPanel.vue` 改造为 ElTabs 同时容纳「AI 对话 / 思维导图」两个子面板，思维导图渲染使用 `markmap-lib` + `markmap-view`，错误以面板内 `el-alert` 展示，思维导图为无状态生成不写库。`docs/references/api-contracts.md`、`_bmad-output/implementation-artifacts/sprint-status.yaml` 与本计划已同步更新；本计划完工后应移交 `docs/exec-plans/completed/`。

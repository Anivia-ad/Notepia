# 当前执行计划

## 目的
跟踪仍在推进中的实施计划，确保后续 agent 可以持续接力。

## 何时阅读
在开始较大范围工作前阅读，确认是否已有对应版本化计划。

## 事实来源
本目录用于存放当前仍在执行中的任务计划。在没有计划文件前可为空。

## 最后更新
`/docs` active 执行计划已于 2026-04-19 按当前代码进度、Sprint Plan、deferred work、文档漂移和下一个 Story 对齐。

## 当前状态
当前已存在执行计划：
- [campus-notes-mvp-epics-stories.md](./campus-notes-mvp-epics-stories.md)
- [campus-notes-mvp-epics-overview.md](./campus-notes-mvp-epics-overview.md)
- [campus-notes-mvp-story-order.md](./campus-notes-mvp-story-order.md)
- [campus-notes-mvp-sprint-plan.md](./campus-notes-mvp-sprint-plan.md)
- [story-2.2-note-list-pagination.md](./story-2.2-note-list-pagination.md)（已完成，暂留 active 作为最近完成上下文）
- [story-2.3-note-detail.md](./story-2.3-note-detail.md)（已完成，暂留 active 作为最近完成上下文）
- [story-3.1-note-publish.md](./story-3.1-note-publish.md)（后端实现已落地，并通过前后端联调验收）
- [story-3.2-note-edit-own.md](./story-3.2-note-edit-own.md)（编辑回显和编辑保存已通过前后端联调，Service 层作者归属校验已落地）
- [story-3.3-note-delete-own.md](./story-3.3-note-delete-own.md)（下一条 ready-for-dev Story，负责删除自己的笔记和删除归属校验）
- [story-3.4-note-editor-page.md](./story-3.4-note-editor-page.md)（发布页已通过前后端联调验收，编辑模式拆分到 Story 3.2）
- [story-3.5-markdown-import-editor.md](./story-3.5-markdown-import-editor.md)（Markdown 合法导入并发布主路径已通过前后端联调，异常场景手工验收已完成）

当前推荐下一个动作：
- 执行 Story 3.3：删除自己的笔记，并同步落地笔记删除归属校验。

当前待验收 Story：
- 暂无。

当前 deferred work：
- 2026-04-17 记录的 `/note/publish` 路由 / 页面缺口已关闭：正式路由、登录守卫和发布页均已落地。
- Story 3.4 的编辑模式已明确拆分到 Story 3.2，因为该能力依赖后续 `PUT /api/note/{id}` 与归属校验。
- Story 3.5 剩余 deferred work 已关闭：异常场景手工验收确认非法扩展名、空文件和读取失败提示均正常。
- Story 3.2 的编辑接口、编辑回显和编辑页直达路径已完成；应用内入口后续由个人中心 / 我的笔记承接，不阻塞当前 Story。

当前文档漂移修正：
- `GET /api/note/{id}` 已在后端递增 `view_count`；`Story 2.4` 浏览量支持按当前代码事实视为已完成，不再排在后台统计前。
- `POST /api/note` 后端发布链路已在当前 main 工作区代码中落地，包含 `NoteCreateRequest`、`NoteCreateResponse`、`NoteService.create()`、课程存在性校验和 `NoteMapper.insert()`，并已通过前后端联调验收。
- `/note/publish` 前端发布页已在当前 main 工作区代码中落地，包含课程选择、Markdown 编辑器、草稿暂存、发布提交和成功后跳转详情页，并已通过前后端联调验收。
- Markdown 文件导入已在发布页中落地，采用前端 `FileReader` 回填编辑器，不涉及后端上传或对象存储；合法导入并发布主路径已通过前后端联调。
- 2026-04-19：Story 3.5 Markdown 导入异常场景手工验收已完成，非法扩展名、空文件和读取失败提示均正常；下一条实现型 Story 明确为 Story 3.2。
- 2026-04-19：Story 3.2 编辑自己的笔记已完成，包含 `GET /api/note/{id}/edit`、`PUT /api/note/{id}`、`NoteUpdateRequest`、Service 层作者归属校验、前端 `/notes/:id/edit` 编辑页和编辑保存联调；下一条实现型 Story 明确为 Story 3.3。
- 2026-04-19：`sprint-status.yaml` 已将 `3-3-note-delete-own` 从 `backlog` 调整为 `ready-for-dev`；当前没有进行中或待验收 Story，推荐直接进入 Story 3.3。
- 2026-04-18：`pnpm build` 已通过；构建提示 Markdown 编辑器相关 chunk 偏大，后续可作为性能优化项处理。
- 2026-04-19：笔记详情页 Markdown 渲染已切换到 `md-editor-v3` `MdPreview`，并清理项目显式维护的 `markdown-it` / `markdown-it-texmath` / `katex` 直接依赖；本轮 `pnpm type-check` 通过，完整构建受当前沙箱 `spawn EPERM` 限制未复跑。
- 2026-04-19：发布页取消操作已改为清理本机草稿并重置表单 / 导入状态；本轮 `pnpm type-check` 通过，`pnpm build` 仍受当前沙箱 `spawn EPERM` 限制失败。
- 后端已接入 Flyway 基线脚本；后续 schema 变更应追加 `V2__*.sql`，不要直接扩写 `V1__init_schema.sql`。

## 使用规则
- 每个较大的任务流或功能流新增一个 Markdown 计划文件。
- 工作完成后，将计划移动到 `../completed/`。
- 决策和验收标准应写入计划文件，不要只停留在聊天记录中。

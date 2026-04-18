# 当前执行计划

## 目的
跟踪仍在推进中的实施计划，确保后续 agent 可以持续接力。

## 何时阅读
在开始较大范围工作前阅读，确认是否已有对应版本化计划。

## 事实来源
本目录用于存放当前仍在执行中的任务计划。在没有计划文件前可为空。

## 最后更新
`/docs` active 执行计划已于 2026-04-18 按当前代码进度、Sprint Plan、deferred work、文档漂移和下一个 Story 对齐。

## 当前状态
当前已存在执行计划：
- [campus-notes-mvp-epics-stories.md](./campus-notes-mvp-epics-stories.md)
- [campus-notes-mvp-epics-overview.md](./campus-notes-mvp-epics-overview.md)
- [campus-notes-mvp-story-order.md](./campus-notes-mvp-story-order.md)
- [campus-notes-mvp-sprint-plan.md](./campus-notes-mvp-sprint-plan.md)
- [story-2.2-note-list-pagination.md](./story-2.2-note-list-pagination.md)（已完成，暂留 active 作为最近完成上下文）
- [story-2.3-note-detail.md](./story-2.3-note-detail.md)（已完成，暂留 active 作为最近完成上下文）
- [story-3.1-note-publish.md](./story-3.1-note-publish.md)（后端实现已落地，review / 待验收）

当前推荐下一个动作：
- Story 3.1：发布笔记接口（`review`），先完成后端测试或手工验收。

当前下一新开发 Story：
- Story 3.4：前端笔记发布 / 编辑页面。Story 3.1 验收通过后，接通 `/note/publish` 路由、页面、课程选择、Markdown 正文编辑和提交成功跳转。

当前 deferred work：
- `App.vue` 已显示“发布笔记”入口并指向 `/note/publish`，但该路由和正式页面尚未落地；归入 Story 3.4，作为 Story 3.1 验收后的下一新开发 Story。

当前文档漂移修正：
- `GET /api/note/{id}` 已在后端递增 `view_count`；`Story 2.4` 浏览量支持按当前代码事实视为已完成，不再排在后台统计前。
- `POST /api/note` 后端发布链路已在当前 main 工作区代码中落地，包含 `NoteCreateRequest`、`NoteCreateResponse`、`NoteService.create()`、课程存在性校验和 `NoteMapper.insert()`；测试尚未完成。
- 后端已接入 Flyway 基线脚本；后续 schema 变更应追加 `V2__*.sql`，不要直接扩写 `V1__init_schema.sql`。

## 使用规则
- 每个较大的任务流或功能流新增一个 Markdown 计划文件。
- 工作完成后，将计划移动到 `../completed/`。
- 决策和验收标准应写入计划文件，不要只停留在聊天记录中。

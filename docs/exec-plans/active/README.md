# 当前执行计划

## 目的
跟踪仍在推进中的实施计划，确保后续 agent 可以持续接力。

## 何时阅读
在开始较大范围工作前阅读，确认是否已有对应版本化计划。

## 事实来源
本目录用于存放当前仍在执行中的任务计划。在没有计划文件前可为空。

## 最后更新
`/docs` active 执行计划已于 2026-04-22 按当前代码进度、Sprint Plan、deferred work、文档漂移和下一个 Story 对齐。

## 当前状态
当前已存在执行计划：
- [campus-notes-mvp-epics-stories.md](./campus-notes-mvp-epics-stories.md)
- [campus-notes-mvp-epics-overview.md](./campus-notes-mvp-epics-overview.md)
- [campus-notes-mvp-story-order.md](./campus-notes-mvp-story-order.md)
- [campus-notes-mvp-sprint-plan.md](./campus-notes-mvp-sprint-plan.md)
- [story-3.3-note-delete-own.md](./story-3.3-note-delete-own.md)（下一条 ready-for-dev Story，负责删除自己的笔记和删除归属校验）

当前推荐下一个动作：
- 执行 Story 3.3：删除自己的笔记，并同步落地笔记删除归属校验。

当前待验收 Story：
- 暂无。

当前 deferred work：
- 2026-04-17 记录的 `/note/publish` 路由 / 页面缺口已关闭：正式路由、登录守卫和发布页均已落地。
- Story 3.4 的编辑模式已明确拆分到 Story 3.2，因为该能力依赖后续 `PUT /api/note/{id}` 与归属校验。
- Story 3.5 剩余 deferred work 已关闭：异常场景手工验收确认非法扩展名、空文件和读取失败提示均正常。
- Story 3.2 的编辑接口、编辑回显和编辑页直达路径已完成；应用内入口后续由个人中心 / 我的笔记承接，不阻塞当前 Story。
- Story 3.3 的独立 Story 文件已补齐，当前可直接进入开发。
- 个人中心“我的笔记”列表已出现删除按钮占位，但当前仍只弹出“删除笔记 #id 功能开发中”，说明删除链路尚未进入可验收状态。

当前文档漂移修正：
- `GET /api/note/{id}` 已在后端递增 `view_count`；`Story 2.4` 浏览量支持按当前代码事实视为已完成，不再排在后台统计前。
- 顶部搜索已按当前代码从 `GET /api/note/search-index` + Fuse.js 本地索引，调整为 `GET /api/note/search` 后端分页搜索；`GlobalNoteSearch` 通过组合式函数请求搜索结果，下拉面板每页展示 6 条，并继续避免调用详情接口递增浏览量。
- `POST /api/note` 后端发布链路已在当前 main 工作区代码中落地，包含 `NoteCreateRequest`、`NoteCreateResponse`、`NoteService.create()`、课程存在性校验和 `NoteMapper.insert()`，并已通过前后端联调验收。
- `/note/publish` 前端发布页已在当前 main 工作区代码中落地，包含课程选择、Markdown 编辑器、草稿暂存、发布提交和成功后跳转详情页，并已通过前后端联调验收。
- Markdown 文件导入已在发布页中落地，采用前端 `FileReader` 回填编辑器，不涉及后端上传或对象存储；合法导入并发布主路径已通过前后端联调。
- 2026-04-19：Story 3.5 Markdown 导入异常场景手工验收已完成，非法扩展名、空文件和读取失败提示均正常；随后已进入并完成 Story 3.2。
- 2026-04-19：Story 3.2 编辑自己的笔记已完成，包含 `GET /api/note/{id}/edit`、`PUT /api/note/{id}`、`NoteUpdateRequest`、Service 层作者归属校验、前端 `/notes/:id/edit` 编辑页和编辑保存联调；下一条实现型 Story 明确为 Story 3.3。
- 2026-04-20：已确认 `_bmad/bmm/config.yaml` 和 `_bmad-output/implementation-artifacts/sprint-status.yaml` 均存在；Sprint 状态已与 active 计划、Sprint Plan、Story Order 和 Story 完成跟踪表重新对齐。当前没有进行中或待验收 Story，`3-3-note-delete-own` 是唯一 `ready-for-dev` Story，推荐直接进入 Story 3.3。
- 2026-04-22：重新核对个人中心代码确认 `UserNotesPanel.vue` 已为当前用户笔记渲染删除按钮，但 `PersonalCenter.vue` 的 `deleteNote()` 仍只提示“功能开发中”；因此 Story 3.3 继续保持唯一 `ready-for-dev` Story，下一推荐动作不变。
- 2026-04-18：`pnpm build` 已通过；构建提示 Markdown 编辑器相关 chunk 偏大，后续可作为性能优化项处理。
- 2026-04-19：笔记详情页 Markdown 渲染已切换到 `md-editor-v3` `MdPreview`，并清理项目显式维护的 `markdown-it` / `markdown-it-texmath` / `katex` 直接依赖；本轮 `pnpm type-check` 通过，完整构建受当前沙箱 `spawn EPERM` 限制未复跑。
- 2026-04-19：发布页取消操作已改为清理本机草稿并重置表单 / 导入状态；本轮 `pnpm type-check` 通过，`pnpm build` 仍受当前沙箱 `spawn EPERM` 限制失败。
- 后端已接入 Flyway 基线脚本；后续 schema 变更应追加 `V2__*.sql`，不要直接扩写 `V1__init_schema.sql`。

## 使用规则
- 每个较大的任务流或功能流新增一个 Markdown 计划文件。
- 工作完成后，将计划移动到 `../completed/`。
- 决策和验收标准应写入计划文件，不要只停留在聊天记录中。

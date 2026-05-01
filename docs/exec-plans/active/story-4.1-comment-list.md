# Story 4.1: 评论列表查询

Status: ready-for-dev

## Story

作为查看笔记的学生，
我希望在笔记详情页看到该笔记已有评论，
以便了解补充说明、讨论内容和他人的反馈。

## Acceptance Criteria

1. 后端提供 `GET /api/note/{noteId}/comments`。
2. 不要求登录也可查看评论列表，和笔记详情公开浏览能力保持一致。
3. 不存在或非法的 `noteId` 返回清晰失败响应，不返回伪空成功结果。
4. 响应返回评论内容、评论作者、创建时间，以及前端渲染所需的最小字段集合。
5. 评论列表按稳定顺序返回，默认使用创建时间正序，保证讨论阅读顺序可预测。
6. 评论列表查询不应修改 `note.view_count`，也不应复用会触发浏览量递增的详情查询路径。
7. 前端笔记详情页接入真实评论列表，包含加载态、空态和失败态。
8. API 契约、Sprint Plan、deferred work、Story 跟踪和 sprint-status 同步更新。

## Tasks / Subtasks

- [ ] 后端评论查询链路
  - [ ] 确认 `comment` 表字段、外键关系和当前 Flyway schema 与文档一致。
  - [ ] 新增评论列表 VO，明确返回字段边界。
  - [ ] 在 `NoteController` 或独立评论查询控制器增加 `GET /api/note/{noteId}/comments`。
  - [ ] 在 `CommentService` / `CommentMapper` 侧落地按笔记查询评论列表能力。
  - [ ] 对非法或不存在的笔记 id 返回清晰业务失败响应。
- [ ] 前端详情页接入
  - [ ] 在 `frontend/src/api` 增加评论列表请求封装。
  - [ ] 在 `frontend/src/views/notes/NoteDetailView.vue` 接入评论列表展示区域。
  - [ ] 增加加载态、空态和失败提示，避免与笔记详情主请求状态混淆。
- [ ] 文档与验收
  - [ ] 更新 `docs/references/api-contracts.md` 中评论列表接口状态和行为。
  - [ ] 更新 `docs/references/permissions-matrix.md` 中评论列表访问边界。
  - [ ] 更新 `docs/references/story-completion-tracker.md`、`docs/exec-plans/active/README.md`、`docs/exec-plans/active/campus-notes-mvp-sprint-plan.md` 和 `_bmad-output/implementation-artifacts/sprint-status.yaml`。

## Dev Notes

### Current Implementation Facts

- 当前后端尚无正式评论控制器；`LoginInterceptor` 仅预留了 `/api/comment**` 写操作登录校验范围。
- 当前前端 `NoteDetailView.vue` 已完成笔记详情 Markdown 渲染与浏览量展示，但尚未接入任何评论列表请求。
- 当前 `Story 1.4` 仍处于 `in-progress`，因为评论相关资源归属校验要随评论链路一起继续收口。
- 当前笔记详情公开可访问，因此评论列表查询默认应保持公开读取，避免先引入不必要的登录前置。

### Boundary Guidance

- 本 Story 只做评论列表读取，不实现发表评论、删除评论、回复评论或点赞能力。
- 评论列表接口应保持最小返回集，不在本 Story 中提前耦合后台管理字段或 AI 上下文拼接字段。
- 如果当前代码库尚无评论 Mapper / Service 骨架，优先按现有 `note` 查询模式补最小实现，不额外引入重框架。

### Verification

- [ ] 代码核对确认：公开请求 `GET /api/note/{noteId}/comments` 可访问，未被登录拦截误伤。
- [ ] 代码核对确认：非法或不存在的笔记 id 返回清晰失败响应。
- [ ] 代码核对确认：评论列表查询不触发 `note.view_count` 递增。
- [ ] 页面核对确认：详情页评论区具备加载态、空态和失败态。

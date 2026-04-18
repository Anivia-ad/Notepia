# Story 3.4: 前端笔记发布 / 编辑页面

Status: in-progress

## Story

作为已登录学生，
我希望在前端页面创建或编辑课程笔记，
以便把后端发布能力接入可演示的内容创作流程。

## Acceptance Criteria

1. `/note/publish` 路由已注册，并且未登录用户会跳转到登录页。
2. 发布页支持标题、课程和 Markdown 正文编辑。
3. 发布页调用 `POST /api/note`，成功后跳转到新笔记详情页。
4. 表单校验覆盖标题、课程和正文。
5. 编辑模式在 `PUT /api/note/{id}` 与归属校验落地后接入，或明确拆分到 Story 3.2。
6. 前端构建通过，并完成至少一次发布页手工验收。

## Tasks / Subtasks

- [x] 注册 `/note/publish` 路由并设置 `meta.requireAuth`。
- [x] 在导航中展示登录态“发布笔记”入口。
- [x] 新增 `NotePublishView.vue`。
- [x] 接入课程列表选择。
- [x] 接入 Markdown 编辑器。
- [x] 调用 `createNote()` 发布笔记，并成功跳转到 `/notes/{id}`。
- [x] 提供标题、课程、正文的基础表单校验。
- [x] 提供本机草稿暂存能力。
- [ ] 明确编辑模式边界：随 Story 3.2 接入，或从 Story 3.4 拆出。
- [x] 前端构建通过。
- [ ] 手工验收未登录访问跳转登录、已登录发布成功、发布后详情可读。

## Current Implementation Facts

- `frontend/src/router/index.ts` 已注册 `/note/publish`，并通过 `meta.requireAuth` 做前端登录守卫。
- `frontend/src/views/users/NotePublishView.vue` 已存在，使用 Element Plus 表单和 `md-editor-v3`。
- `frontend/src/api/note.ts` 已提供 `createNote()`，请求 `POST /api/note`。
- `frontend/src/types/note.ts` 已提供 `NoteCreateRequest` 和 `NoteCreateResponse`。
- 当前仅实现发布页；编辑页或编辑模式尚未落地。

## Verification

- 2026-04-18：`pnpm build` 通过，包含 `vue-tsc --build` 与 `vite build`。
- 构建提示：`NotePublishView` 和主 chunk 超过 500 kB，后续可考虑为 Markdown 编辑器相关依赖做更细的代码分割。
- 待手工验收：匿名访问 `/note/publish`、学生发布笔记、发布后跳转详情页。

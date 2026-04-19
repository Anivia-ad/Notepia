# Story 3.2: 编辑自己的笔记

Status: done

## Story

作为已登录学生，
我希望编辑自己已经发布过的笔记，
以便修正标题、课程归属或 Markdown 正文。

## Acceptance Criteria

1. 后端提供 `GET /api/note/{id}/edit` 用于编辑页回显，必须登录且仅作者可访问。
2. `GET /api/note/{id}/edit` 不递增 `note.view_count`。
3. 后端提供 `PUT /api/note/{id}` 用于保存编辑结果，必须登录且仅作者可编辑。
4. 编辑请求校验标题、正文和课程归属，课程不存在时返回清晰失败响应。
5. 保存成功后更新 `note.title`、`note.content`、`note.course_id` 和 `note.update_time`，不修改 `user_id`、`view_count` 或 `create_time`。
6. 前端提供 `/notes/:id/edit` 编辑页，加载原笔记内容并回填标题、课程和 Markdown 正文。
7. 前端保存成功后跳转回 `/notes/{id}`。
8. 归属校验必须落在后端 Service 层，前端入口控制不能替代后端校验。

## Tasks / Subtasks

- [x] 在 `NoteController` 增加 `GET /api/note/{id}/edit` 回显接口。
- [x] 在 `NoteController` 增加 `PUT /api/note/{id}` 更新接口。
- [x] 新增 `NoteUpdateRequest`，校验标题、正文和课程 ID。
- [x] 在 `LoginInterceptor` 中保护 `GET /api/note/{id}/edit`。
- [x] 在 `NoteServiceImpl.editDetail()` 中校验登录态和笔记作者归属。
- [x] 在 `NoteServiceImpl.update()` 中校验登录态、笔记存在性、作者归属和课程存在性。
- [x] 在 `NoteMapper` / `NoteMapper.xml` 增加作者查询和更新 SQL。
- [x] 在前端请求层增加 `put()`，并在 `frontend/src/api/note.ts` 接入编辑回显和更新接口。
- [x] 新增 `/notes/:id/edit` 路由与 `NoteEditView.vue`。
- [x] 前后端联调确认笔记回显和编辑保存均正常。
- [x] `pnpm type-check` 通过。

### Review Findings

- [x] [Review][Patch] `NoteServiceImpl.update()` 缺少 `currentUserId == null` 保护，可能在绕过拦截器或测试直接调用 Service 时触发空指针；已补充未登录业务异常。
- [x] [Review][Defer] 编辑页暂无应用内入口，当前通过 `/notes/{id}/edit` 可访问；个人中心 / 我的笔记入口后续实现。

## Current Implementation Facts

- 后端 `GET /api/note/{id}` 仍是公开详情接口，会递增浏览量。
- 后端 `GET /api/note/{id}/edit` 是作者专用回显接口，不递增浏览量。
- 后端 `PUT /api/note/{id}` 只允许当前登录用户编辑自己发布的笔记。
- 前端 `/notes/:id/edit` 会调用 `getNoteEditDetail(id)` 回显，再调用 `updateNote(id, data)` 保存。
- 编辑页当前可以通过直达 URL 或后续入口跳转访问；详情页和个人中心入口后续补齐，不阻塞当前后端安全闭环。

## Verification

- 2026-04-19：前后端联调测试确认编辑回显与编辑保存均正常。
- 2026-04-19：code review 发现 `update()` 缺少未登录空值保护，已修复。
- 2026-04-19：`pnpm type-check` 通过。
- 2026-04-19：`git diff --check` 通过。
- 后端自动化测试仍受当前环境限制：`mvnw.cmd test` 无法启动 Maven wrapper，系统 `mvn` 不可用。

## Deferred Work

- 个人中心 / 我的笔记入口与详情页作者可见编辑入口后续补齐，当前不阻塞 Story 3.2 的接口、编辑页直达路径和后端归属校验闭环。

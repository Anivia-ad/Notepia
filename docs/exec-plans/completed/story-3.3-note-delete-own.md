# Story 3.3: 笔记删除与归属校验

Status: done

## Story

作为已登录学生，
我希望删除自己发布的笔记，
以便清理错误、过期或不再希望公开的学习内容。

## Acceptance Criteria

1. 后端提供 `DELETE /api/user/note/{id}`。
2. 匿名用户删除笔记时由登录拦截返回 `401`。
3. 已登录用户只能删除自己发布的笔记；非作者删除时返回清晰无权限响应。
4. 不存在或非法的笔记 id 返回清晰失败响应。
5. 删除成功后，该笔记不再出现在 `GET /api/note` 列表，也不能再通过 `GET /api/note/{id}` 读取详情。
6. 前端仅对作者展示删除入口，并在删除前给出确认。
7. 删除成功后前端跳转到笔记列表或上一层可用页面，并给出成功提示。
8. API 契约、权限矩阵、Story 跟踪和 Sprint 计划同步更新。

## Tasks / Subtasks

- [x] 后端删除链路
  - [x] 在 `NoteController` 增加 `@DeleteMapping("/{id}")`。
  - [x] 在 `NoteService` / `NoteServiceImpl` 增加删除方法。
  - [x] 复用 `UserContextHolder.getUserId()` 读取当前用户。
  - [x] 使用 `NoteMapper.selectUserIdById(id)` 校验笔记存在和作者归属。
  - [x] 在 `NoteMapper` / `NoteMapper.xml` 增加按 id 删除笔记的方法。
- [x] 前端删除入口
  - [x] 在 `frontend/src/api/note.ts` 增加 `deleteNote(id)`。
  - [x] 在个人中心“我的笔记”列表中接入作者可见删除入口。
  - [x] 增加删除确认、成功提示和失败提示。
- [x] 文档与验收
  - [x] 更新 `docs/references/api-contracts.md` 中 `DELETE /api/user/note/{id}` 状态和行为。
  - [x] 更新 `docs/references/permissions-matrix.md` 中“删除自己的笔记”的当前代码状态。
  - [x] 更新 `docs/references/story-completion-tracker.md`、`docs/exec-plans/active/campus-notes-mvp-sprint-plan.md` 和 `docs/exec-plans/active/README.md`。

## Dev Notes

### Current Implementation Facts

- `JwtTokenUserInterceptor` 已将 `DELETE /api/user/note/**` 纳入登录校验范围。
- `NoteController` 当前已具备列表、详情、发布、编辑回显、编辑保存和删除接口。
- `NoteServiceImpl.update()` 已形成可复用的作者归属校验模式：校验 id、读取当前用户、查询笔记作者、比较作者归属。
- `NoteMapper.selectUserIdById(id)` 已存在，可直接用于删除前的存在性和归属校验。
- `note` 与 `comment` 在参考 schema 中存在外键级联关系，删除笔记前应确认当前 Flyway schema 与数据库实际行为一致。
- 个人中心“我的笔记”列表已渲染删除按钮，并通过 `UserNotesPanel` 向 `PersonalCenter.deleteNote(id)` 透传事件；当前已接入确认弹窗、真实删除请求、成功提示和列表刷新。

### Boundary Guidance

- 前端隐藏删除按钮只能改善体验，不能替代后端 Service 层归属校验。
- 学生删除自己的笔记使用 `DELETE /api/user/note/{id}`；管理员删除任意笔记仍归后续 `DELETE /api/admin/note/{id}`。
- 本 Story 不引入软删除，除非实现前先同步调整数据模型、列表查询和详情查询契约。

### Verification

- [x] 代码核对确认：匿名请求 `DELETE /api/user/note/{id}` 命中登录拦截范围，预期返回 `401`。
- [x] 代码核对确认：非作者请求会在 Service 层返回无权限业务失败。
- [x] 代码核对确认：作者请求会调用 `NoteMapper.deleteById(id)` 删除笔记。
- [x] 代码核对确认：删除成功后个人中心通过 `refreshUserNotes()` 刷新列表。
- [x] 代码核对确认：删除后详情查询将因 `selectById(id)` 为空返回“笔记不存在”。
- [x] 个人中心“我的笔记”列表已提供作者可见删除入口。
- [x] `pnpm type-check` 通过；后端测试仍受 Maven wrapper 启动失败限制，已记录。

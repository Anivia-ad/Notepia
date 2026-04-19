# Story 3.3: 删除自己的笔记

Status: ready-for-dev

## Story

作为已登录学生，
我希望删除自己已经发布过的笔记，
以便清理错误、过期或不再想公开的内容。

## Acceptance Criteria

1. 后端提供 `DELETE /api/note/{id}`，必须登录。
2. 仅笔记作者可删除自己的笔记；非作者返回清晰无权限响应。
3. 不存在的笔记返回清晰失败响应，不应误报删除成功。
4. 删除逻辑必须在 Service 层校验当前用户与笔记作者归属，前端按钮显示不能替代后端校验。
5. 删除成功后对应笔记不再出现在 `GET /api/note` 列表中，`GET /api/note/{id}` 不能继续返回详情。
6. 若数据库外键会级联删除评论，需在文档中明确删除笔记会同步删除其评论；若实现改为软删除，也需同步更新 schema / API 说明。
7. 前端为作者提供删除入口，并在删除前展示确认；删除成功后回到笔记列表或课程笔记列表。
8. API 行为变化后同步更新 `docs/references/api-contracts.md`、`docs/references/permissions-matrix.md` 和相关执行计划 / tracker。

## Tasks / Subtasks

- [ ] 后端删除接口与鉴权
  - [ ] 在 `NoteController` 增加 `DELETE /api/note/{id}`。
  - [ ] 确认 `LoginInterceptor` 会保护该写操作。
  - [ ] 在 `NoteService` / `NoteServiceImpl` 增加删除方法。
  - [ ] 在 Service 层读取当前登录用户，校验笔记存在和作者归属。
  - [ ] 在 `NoteMapper` / `NoteMapper.xml` 增加按 id 删除 SQL；如需要，复用已有作者查询方法。
- [ ] 前端删除入口
  - [ ] 在 `frontend/src/api/note.ts` 增加删除请求封装。
  - [ ] 在笔记详情页为作者显示删除按钮，非作者不显示。
  - [ ] 删除前使用确认弹窗，删除成功后跳转到 `/notes` 或保留 `courseId` 的笔记列表。
  - [ ] 删除失败时展示后端错误提示。
- [ ] 文档同步
  - [ ] 更新 API 合同中 `DELETE /api/note/{id}` 的状态、鉴权和响应。
  - [ ] 更新权限矩阵中“删除自己的笔记”的实现状态。
  - [ ] 更新 Sprint Plan、Story tracker 和技术债中删除归属校验状态。
- [ ] 验证
  - [ ] 作者删除自己的笔记成功。
  - [ ] 非作者删除返回无权限。
  - [ ] 未登录删除返回 `401`。
  - [ ] 删除后列表和详情均不再展示该笔记。
  - [ ] 前端类型检查通过。
  - [ ] 后端测试通过，或记录当前 Maven 环境限制。

## Current Implementation Facts

- 当前已实现 `POST /api/note`、`GET /api/note/{id}/edit` 和 `PUT /api/note/{id}`。
- 当前 `NoteServiceImpl.update()` 已具备作者归属校验，可作为删除归属校验的实现参考。
- 当前 `LoginInterceptor` 对 note / comment 写操作具备保护基础，删除接口落地时需确认 `DELETE /api/note/{id}` 被拦截。
- 当前数据库 schema 中 `comment.note_id` 对 `note.id` 声明 `ON DELETE CASCADE`；删除笔记预计会级联删除其评论，文档需同步说明该行为。
- 当前前端已有 `delete()` 请求封装，但 `frontend/src/api/note.ts` 尚未接入删除笔记 API。
- 当前尚未实现个人中心 / 我的笔记入口；删除入口优先放在作者访问自己的笔记详情页时展示。

## Boundary Guidance

- 本 Story 只实现学生删除自己的笔记，不实现管理员删除任意笔记；管理员删除属于 Story 5.3。
- 本 Story 不新增回收站、软删除、批量删除或恢复能力。
- 不要仅依赖前端登录态或作者判断，后端 Service 层必须重新校验归属。
- 如果实现发现当前外键级联行为不符合演示需求，先更新数据模型决策，再改 API 和文档。

## References

- `docs/exec-plans/active/campus-notes-mvp-epics-stories.md`
- `docs/exec-plans/active/campus-notes-mvp-sprint-plan.md`
- `docs/references/api-contracts.md`
- `docs/references/permissions-matrix.md`
- `docs/references/database-reference.md`
- `backend/src/main/java/org/backend/controller/NoteController.java`
- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
- `frontend/src/views/users/NoteDetailView.vue`
- `frontend/src/api/note.ts`

# Story 3.5: Markdown 文件导入

Status: review

## Story

作为已登录学生，
我希望把本地 Markdown 文件导入编辑器，
以便复用已有课堂笔记并走正常发布流程。

## Acceptance Criteria

1. 支持选择或拖入 `.md` / `.markdown` 文件。
2. 前端使用 `FileReader` 读取文本内容。
3. 导入后将内容回填到 Markdown 编辑器。
4. 文件名可在标题为空时回填为标题。
5. 对非法扩展名、空文件、读取失败和过大文件给出提示。
6. 导入后仍走正常表单校验和 `POST /api/note` 发布流程。
7. 不新增服务端 Markdown 导入接口、对象存储、附件表或文件中心能力。

## Tasks / Subtasks

- [x] 在发布页提供 Markdown 文件选择入口。
- [x] 支持拖拽导入。
- [x] 使用 `FileReader.readAsText(file, 'UTF-8')` 读取本地文件。
- [x] 校验 `.md` / `.markdown` 扩展名。
- [x] 校验文件大小不超过 2MB。
- [x] 处理空文件。
- [x] 处理读取失败。
- [x] 导入后回填编辑器，并在标题为空时从文件名生成标题。
- [x] 前端构建通过。
- [ ] 手工验收选择导入、拖拽导入、非法文件、空文件和发布提交。

## Current Implementation Facts

- Markdown 导入逻辑已在 `frontend/src/views/users/NotePublishView.vue` 中落地。
- 当前实现符合项目约束：`FileReader -> 编辑器回填 -> 正常发布流程`。
- 当前后端没有，也不需要新增 Markdown 导入接口。

## Verification

- 2026-04-18：`pnpm build` 通过，包含 `vue-tsc --build` 与 `vite build`。
- 构建提示：Markdown 编辑器相关 chunk 偏大，后续性能优化可考虑延迟加载或手动分包。
- 待手工验收：合法 Markdown 导入、非法扩展名提示、空文件提示、读取失败提示和导入后发布。

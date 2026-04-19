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

### Review Findings

- [x] [Review][Patch] Markdown 导入工具文件仍是未跟踪文件，发布页依赖这些 imports，提交或交付时必须纳入变更集 [frontend/src/views/users/NotePublishView.vue:13]
- [ ] [Review][Patch] Story 3.5 仍缺异常场景验收记录：非法扩展名、空文件和读取失败提示尚未完成 [docs/exec-plans/active/story-3.5-markdown-import-editor.md:34]

## Current Implementation Facts

- Markdown 导入逻辑已在 `frontend/src/views/users/NotePublishView.vue` 中落地。
- 当前实现符合项目约束：`FileReader -> 编辑器回填 -> 正常发布流程`。
- 当前后端没有，也不需要新增 Markdown 导入接口。

## Verification

- 2026-04-18：`pnpm build` 通过，包含 `vue-tsc --build` 与 `vite build`。
- 构建提示：Markdown 编辑器相关 chunk 偏大，后续性能优化可考虑延迟加载或手动分包。
- 2026-04-19：前后端联调测试确认合法 Markdown 文件可导入发布页，内容可回填编辑器，并可继续走 `POST /api/note` 发布到详情页。
- 2026-04-19：code review 确认非法扩展名、2MB 大小限制、空文件和 `FileReader.onerror` 均有对应提示路径；仍需在浏览器中补一次读取失败事件的实际手工验收。
- 待手工验收：读取失败提示；如需严格页面级验收，非法扩展名和空文件提示也可在浏览器中复核。

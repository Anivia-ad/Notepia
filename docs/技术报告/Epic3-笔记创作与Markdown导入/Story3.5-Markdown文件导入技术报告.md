# Story 3.5 Markdown 文件导入技术报告

## 用户视角实现流程概述

用户在发布笔记页面点击或拖拽上传区域，选择 `.md` 或 `.markdown` 文件。前端先校验文件扩展名和大小，再用浏览器 `FileReader` 按 UTF-8 读取文本内容。读取成功后，文件内容会回填到 Markdown 编辑器；如果标题为空，页面会用文件名生成默认标题。

## 后端结构

- 当前代码没有服务端 Markdown 导入接口。
- Markdown 导入不经过后端解析、不上传文件、不写对象存储。
- 导入后的内容只作为发布页表单正文，最终仍通过 `POST /api/user/note` 走普通发布接口保存。
- 后端仍只接收 `NoteCreateRequest.title/content/courseId`。

## 前端结构

- 工具：`frontend/src/utils/markdownImport.ts`
  - `MAX_MARKDOWN_FILE_SIZE = 2 * 1024 * 1024`。
  - `isMarkdownFileName(fileName)` 只接受 `.md` 和 `.markdown`。
  - `getMarkdownTitleFromFileName(fileName)` 移除扩展名作为默认标题。
  - `validateMarkdownFile(file)` 返回校验结果和错误提示。
- 页面：`frontend/src/views/notes/NotePublishView.vue`
  - 导入区域绑定点击、键盘、拖拽事件。
  - 隐藏的 `<input type="file">` 使用 `accept=".md,.markdown,text/markdown,text/plain"`。
  - `importMarkdownFile(file)` 调用 `validateMarkdownFile()`。
  - 通过 `FileReader.readAsText(file, 'UTF-8')` 读取文件。
  - 空内容提示“Markdown 文件内容为空”。
  - 读取失败提示“Markdown 文件读取失败”。
  - 读取成功后设置 `form.content` 和 `importedFileName`，标题为空时设置文件名标题。

## 数据库

- Markdown 文件导入本身不直接写数据库。
- 用户点击“发布笔记”后，导入到编辑器的 Markdown 文本会作为 `note.content` 写入 `note` 表。
- 数据库保存的是 Markdown 文本，不保存原始文件名、文件大小或导入记录。

## 接口

- 当前没有 `POST /api/.../markdown-import` 之类接口。
- 导入完成后若用户发布，复用：
  - `POST /api/user/note`
  - 请求体仍为 `{ "title": string, "content": string, "courseId": number }`
- 导入阶段的非法扩展名、文件过大、空文件和读取失败都在前端处理。

## 权限

- Markdown 导入功能位于 `/note/publish` 发布页，该路由需要登录。
- 文件读取发生在用户浏览器本地，不需要额外后端权限。
- 最终保存仍由 `POST /api/user/note` 的后端登录校验控制。

## 运行方式

- 启动前端后登录并访问 `/note/publish`。
- 点击导入区域或把 `.md` / `.markdown` 文件拖入导入区域。
- 合法文件读取后会填入编辑器；再选择课程并点击发布，才会调用后端保存。
- 文件大小超过 2MB、扩展名不符合要求、内容为空或读取失败时，页面使用 Element Plus 消息提示。

## 简化时序图

```mermaid
sequenceDiagram
    actor User as 登录用户
    participant Page as NotePublishView
    participant ImportUtil as markdownImport.ts
    participant Reader as Browser FileReader
    participant Editor as MdEditor
    participant Api as frontend/src/api/note.ts
    participant Backend as UserNoteController
    participant DB as MySQL

    User->>Page: 选择或拖入 Markdown 文件
    activate Page
    Page->>ImportUtil: validateMarkdownFile(file)
    activate ImportUtil
    ImportUtil-->>Page: valid/message
    deactivate ImportUtil
    Page->>Reader: readAsText(file, UTF-8)
    activate Reader
    Reader-->>Page: onload(content)
    deactivate Reader
    Page->>Page: 检查 content.trim()
    Page->>Editor: form.content = content
    activate Editor
    Editor-->>Page: 编辑器显示导入正文
    deactivate Editor
    Page->>Page: 标题为空则从文件名生成标题
    User->>Page: 点击发布笔记
    Page->>Api: createNote(title, content, courseId)
    activate Api
    Api->>Backend: POST /api/user/note
    activate Backend
    Backend->>DB: insert note(content=Markdown 文本)
    activate DB
    DB-->>Backend: new id
    deactivate DB
    Backend-->>Api: Result.success({id})
    deactivate Backend
    Api-->>Page: 发布成功
    deactivate Api
    deactivate Page
```

## 关键依据

- `frontend/src/utils/markdownImport.ts`
- `NotePublishView.vue`
- `frontend/src/api/note.ts`
- `UserNoteController.create()`
- `NoteServiceImpl.create()`
- `docs/references/api-contracts.md` 中 “Markdown 导入契约”

# Story 7.4 拖拽式 Markdown 导入 技术报告

## 实现状态

已实现。

当前发布笔记页面已经支持点击选择和拖拽导入 `.md`、`.markdown` 文件。导入完全在前端完成，使用 `FileReader.readAsText(file, 'UTF-8')` 读取文件内容，并回填到 Markdown 编辑器。后端没有 Markdown 导入接口，也没有文件上传、对象存储或附件中心能力。

## 用户视角实现流程概述

用户进入发布笔记页面后，可以把本地 Markdown 文件拖到导入区域，也可以点击导入区域选择文件。前端会校验文件扩展名和大小，读取成功后把 Markdown 正文写入编辑器；如果标题为空，还会用文件名自动填充标题。用户继续选择课程、调整内容后，点击发布，最终仍然走普通笔记发布接口。

## 后端结构

拖拽 Markdown 导入本身没有后端接口。

发布导入后的笔记时会复用已有发布链路：

- `backend/src/main/java/org/backend/controller/UserNoteController.java`
  - `POST /api/user/note` 发布笔记。
- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
  - 校验标题、正文、课程存在性。
  - 从 `UserContextHolder` 读取当前登录用户作为作者。
  - 写入 `note` 表。
- `backend/src/main/java/org/backend/dto/NoteCreateRequest.java`
  - 承载发布请求：`title`、`content`、`courseId`。
- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
  - `insert` 写入笔记内容。

当前没有以下后端能力：

- 没有 `POST /api/note/import`。
- 没有服务端 Markdown 解析。
- 没有 Multipart 文件上传入口。
- 没有附件表或对象存储集成。

## 前端结构

- `frontend/src/views/notes/NotePublishView.vue`
  - 页面维护 `fileInputRef`、`importing`、`isDragging`、`importedFileName` 状态。
  - 导入区域绑定 `@dragover.prevent`、`@dragleave.prevent`、`@drop.prevent`。
  - `handleDrop()` 从 `event.dataTransfer.files[0]` 取文件并调用 `importMarkdownFile(file)`。
  - `handleFileSelect()` 支持点击选择文件。
  - `importMarkdownFile()` 调用校验函数，随后用 `FileReader` 读取 UTF-8 文本。
  - 读取成功后写入 `form.content`，标题为空时调用 `getMarkdownTitleFromFileName(file.name)` 回填标题。
  - 最终发布仍调用 `createNote()`。
- `frontend/src/utils/markdownImport.ts`
  - `MAX_MARKDOWN_FILE_SIZE = 2 * 1024 * 1024`。
  - `isMarkdownFileName()` 校验 `.md` 和 `.markdown` 扩展名。
  - `getMarkdownTitleFromFileName()` 从文件名生成标题。
  - `validateMarkdownFile()` 校验扩展名和文件大小。
- `frontend/src/api/note.ts`
  - `createNote()` 调用 `POST /user/note`。
- `frontend/src/router/index.ts`
  - `/note/publish` 已注册，带 `requireAuth`。

## 数据库

拖拽导入过程不直接访问数据库。

用户点击“发布笔记”后，复用普通发布流程写入 `note` 表：

- `title`：来自表单标题，可能由 Markdown 文件名自动回填。
- `content`：来自编辑器内容，即导入后的 Markdown 文本。
- `course_id`：来自用户选择的课程。
- `user_id`：来自后端登录上下文。
- `view_count`：新建时为 `0`。
- `create_time`、`update_time`：由后端应用层写入。

当前没有保存原始文件名的字段，也没有导入记录表。

## 接口

拖拽导入本身没有接口。

最终发布使用既有接口：

| 方法 | 路径 | 权限 | 当前状态 | 说明 |
| --- | --- | --- | --- | --- |
| `POST` | `/api/user/note` | 登录用户 | 已实现 | 发布笔记，正文来自编辑器内容 |

Markdown 导入相关前端校验：

| 校验项 | 当前实现 |
| --- | --- |
| 扩展名 | 仅允许 `.md`、`.markdown` |
| 文件大小 | 最大 2MB |
| 编码读取 | `FileReader.readAsText(file, 'UTF-8')` |
| 空内容 | 读取后若正文为空，提示错误 |
| 读取失败 | `reader.onerror` 提示失败 |

## 权限

- `/note/publish` 前端路由需要普通登录态。
- `POST /api/user/note` 属于 `/api/user/**`，由 `JwtTokenUserInterceptor` 强制登录校验。
- 导入本地 Markdown 文件发生在浏览器内，不经过后端权限判断。
- 笔记作者不由前端传入，后端从 `UserContextHolder` 读取当前用户。

## 运行方式

后端：

```powershell
cd backend
./mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=dev
```

前端：

```powershell
cd frontend
pnpm install
pnpm dev
```

验证时需要先登录普通用户，然后访问 `/note/publish`，拖入 `.md` 或 `.markdown` 文件，确认正文被写入编辑器，再发布笔记。

## 简化时序图

```mermaid
sequenceDiagram
    autonumber
    actor Student as 登录用户
    participant Page as NotePublishView
    participant ImportUtil as markdownImport.ts
    participant Reader as FileReader
    participant Editor as MdEditor
    participant Api as note.ts/request.ts
    participant Interceptor as JwtTokenUserInterceptor
    participant Controller as UserNoteController
    participant Service as NoteServiceImpl
    participant DB as MySQL

    Student->>Page: 拖入 Markdown 文件
    activate Page
    Page->>ImportUtil: validateMarkdownFile(file)
    activate ImportUtil
    ImportUtil-->>Page: 校验结果
    deactivate ImportUtil
    alt 文件非法
        Page-->>Student: 显示扩展名或大小错误
    else 文件合法
        Page->>Reader: readAsText(file, "UTF-8")
        activate Reader
        Reader-->>Page: Markdown 文本
        deactivate Reader
        Page->>Editor: 回填 form.content
        activate Editor
        Editor-->>Page: 编辑器显示正文
        deactivate Editor
        Page-->>Student: 提示导入成功
        Student->>Page: 选择课程并点击发布
        Page->>Api: createNote(title, content, courseId)
        activate Api
        Api->>Interceptor: POST /api/user/note
        activate Interceptor
        alt 未登录或 Token 无效
            Interceptor-->>Api: 401
            Api-->>Page: 跳转登录
        else 登录校验通过
            Interceptor->>Controller: 放行请求
            activate Controller
            Controller->>Service: create(request)
            activate Service
            Service->>DB: insert into note
            activate DB
            DB-->>Service: 新笔记 id
            deactivate DB
            Service-->>Controller: NoteCreateResponse
            deactivate Service
            Controller-->>Api: Result.success(id)
            deactivate Controller
            Api-->>Page: 发布结果
        end
        deactivate Interceptor
        deactivate Api
        Page-->>Student: 跳转笔记详情页
    end
    deactivate Page
```

## 关键依据

- `frontend/src/views/notes/NotePublishView.vue`
- `frontend/src/utils/markdownImport.ts`
- `frontend/src/api/note.ts`
- `frontend/src/router/index.ts`
- `backend/src/main/java/org/backend/controller/UserNoteController.java`
- `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
- `backend/src/main/java/org/backend/dto/NoteCreateRequest.java`
- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
- `docs/product-specs/markdown-import.md`
- `docs/references/api-contracts.md`

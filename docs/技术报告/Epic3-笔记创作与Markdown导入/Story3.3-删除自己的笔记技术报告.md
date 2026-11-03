# Story 3.3 删除自己的笔记技术报告

## 用户视角实现流程概述

用户进入个人中心，在“我的笔记”列表中找到自己发布的笔记并点击“删除”。页面弹出确认框，用户确认后前端调用删除接口。后端校验登录态和作者归属，删除成功后个人中心刷新笔记列表和统计数据。

## 后端结构

- 控制器：`backend/src/main/java/org/backend/controller/UserNoteController.java`
  - `DELETE /api/user/note/{id}` 对应 `delete(@PathVariable Integer id)`。
- 服务层：`backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java`
  - `delete(id)` 校验 id 必须为正数。
  - 通过 `UserContextHolder.getUserId()` 获取当前登录用户。
  - 调用 `noteMapper.selectUserIdById(id)` 判断笔记是否存在并取得作者 ID。
  - 当前用户不是作者时抛出“无权限删除该笔记”。
  - 调用 `noteMapper.deleteById(id)` 执行删除。
  - 使用事务并清理笔记列表、搜索、评论、后台统计、个人统计、个人笔记、合集和后台评论相关缓存。
- Mapper：`backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
  - `deleteById` 执行 `delete from note where id = #{id}`。

## 前端结构

- 页面：`frontend/src/views/user/PersonalCenter.vue`
  - 监听 `UserNotesPanel` 发出的 `delete-note` 事件。
  - `deleteNote(id)` 通过 `ElMessageBox.confirm()` 要求用户确认。
  - 确认后调用 `deleteNoteApi(id)`，成功后提示“笔记删除成功”并调用 `refreshUserNotes()`。
- 组件：`frontend/src/components/personal/UserNotesPanel.vue`
  - 我的笔记卡片渲染“编辑”和“删除”按钮。
  - 删除按钮使用 `.stop` 阻止触发卡片详情跳转。
- 组合逻辑：`frontend/src/composables/usePersonalCenter.ts`
  - `refreshUserNotes()` 重新加载 `getUserNotes()` 和 `getUserStats()`。
- API：`frontend/src/api/note.ts`
  - `deleteNote(id)` 调用 `del<void>(/user/note/{id})`。
- 路由：`frontend/src/router/index.ts`
  - `/user/personal-center` 需要 `meta.requireAuth = true`。

## 数据库

- 删除目标表：`note`。
- 删除前通过 `select user_id from note where id = #{id}` 进行存在性和作者归属判断。
- `comment` 表对 `note_id` 外键设置 `ON DELETE CASCADE`，删除笔记时数据库会级联删除该笔记评论。
- `note` 对 `user` 和 `course` 是 `ON DELETE RESTRICT`，不影响本 Story 的按笔记主键删除。

## 接口

- `DELETE /api/user/note/{id}`
  - 成功响应：`Result.success()`。
  - 未登录：由用户 JWT 拦截器返回 `401`。
  - 非法 id 或不存在：返回“笔记不存在”。
  - 非作者：返回“无权限删除该笔记”。
  - 删除失败：返回“删除笔记失败”。

## 权限

- 接口位于 `/api/user/**` 下，必须登录。
- 后端 Service 层强制校验当前用户与笔记作者一致。
- 前端个人中心只展示当前用户自己的笔记，所以删除入口按当前页面数据天然只面向作者，但这不是安全边界。

## 运行方式

- 后端服务启动后，删除请求需要携带有效 JWT。
- 前端登录后进入 `/user/personal-center`，在“我的笔记”卡片上执行删除。
- 删除成功后无需手动刷新浏览器，页面会重新拉取个人笔记和统计。

## 简化时序图

```mermaid
sequenceDiagram
    actor User as 登录用户
    participant Panel as UserNotesPanel
    participant Center as PersonalCenter
    participant Api as frontend/src/api/note.ts
    participant Controller as UserNoteController
    participant Service as NoteServiceImpl
    participant NoteMapper as NoteMapper.xml
    participant DB as MySQL

    User->>Panel: 点击我的笔记「删除」
    activate Panel
    Panel->>Center: emit delete-note(id)
    deactivate Panel
    activate Center
    Center->>User: 弹出确认框
    User-->>Center: 确认删除
    Center->>Api: deleteNote(id)
    activate Api
    Api->>Controller: DELETE /api/user/note/{id}
    activate Controller
    Controller->>Service: delete(id)
    activate Service
    Service->>Service: 校验 id 并读取当前 userId
    Service->>NoteMapper: selectUserIdById(id)
    activate NoteMapper
    NoteMapper->>DB: select user_id from note where id = ?
    activate DB
    DB-->>NoteMapper: authorId/null
    deactivate DB
    NoteMapper-->>Service: authorId
    deactivate NoteMapper
    Service->>Service: 比较当前 userId 与 authorId
    Service->>NoteMapper: deleteById(id)
    activate NoteMapper
    NoteMapper->>DB: delete from note where id = ?
    activate DB
    DB-->>NoteMapper: affectedRows
    deactivate DB
    NoteMapper-->>Service: affectedRows
    deactivate NoteMapper
    Service-->>Controller: void
    deactivate Service
    Controller-->>Api: Result.success()
    deactivate Controller
    Api-->>Center: 删除成功
    deactivate Api
    Center->>Center: refreshUserNotes()
    deactivate Center
```

## 关键依据

- `UserNoteController.delete()`
- `NoteServiceImpl.delete()`
- `NoteMapper.selectUserIdById()`、`deleteById()`
- `PersonalCenter.vue`
- `UserNotesPanel.vue`
- `usePersonalCenter.ts`
- `frontend/src/api/note.ts`
- `V1__init_schema.sql`

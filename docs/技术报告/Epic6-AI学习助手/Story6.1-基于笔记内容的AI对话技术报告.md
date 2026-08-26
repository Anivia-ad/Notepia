# Story 6.1 基于笔记内容的 AI 对话技术报告

## 用户视角实现流程概述

学生在笔记详情页右下角看到 AI 学习助手浮窗，登录后点击「新对话」就能开一个绑定当前笔记的会话。会话面板从左到右依次是「会话列表 / 历史消息 / 输入框」，输入问题后点击发送或按 `Ctrl+Enter`，回答会以打字机效果逐字流出。同一笔记下可以创建多个会话；切换会话会立即加载该会话的历史消息；删除会话会连同其下所有消息一起清空。匿名访问浮窗会显示「登录后可使用」的提示，所有 AI 请求都被 `JwtTokenUserInterceptor` 强制保护。

## 后端结构

- `backend/src/main/java/org/backend/controller/UserNoteAiController.java` 提供笔记维度的 AI 会话与流式问答接口，全部位于 `/api/user/note/{noteId}/ai/**` 命名空间下。
- `POST /api/user/note/{noteId}/ai/sessions` 调用 `AiNoteService.createSession(noteId)` 新建会话。
- `GET /api/user/note/{noteId}/ai/sessions` 调用 `AiNoteService.listSessions(noteId)` 列出当前用户在该笔记下的所有会话。
- `GET /api/user/note/{noteId}/ai/sessions/{sessionId}/messages` 调用 `AiNoteService.listMessages` 拉取会话内消息历史。
- `DELETE /api/user/note/{noteId}/ai/sessions/{sessionId}` 调用 `AiNoteService.deleteSession` 删除会话。
- `POST /api/user/note/{noteId}/ai/sessions/{sessionId}/chat` 是流式 SSE 接口，返回 `Flux<ServerSentEvent<String>>`，对应 `AiNoteService.chat(noteId, sessionId, request)`。
- `backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java` 负责 Spring AI 编排、会话归属校验、消息持久化、最近上下文记忆和 SSE 错误兜底。
- `AiNoteServiceImpl.doChat()` 先校验会话归属，再读取最近 12 条 `success` 状态消息作为短期记忆，落库用户消息后调用 `ChatClient.prompt().system(...).user(...).stream().content()`，每个 chunk 拼接到 `StringBuilder` 并以 `event: chunk` 推给前端，结束时通过 `concatWith` 落库 assistant 消息并下发 `event: done`，异常路径走 `onErrorResume` 写入 `failed` 状态消息后下发 `event: error`。
- `AiNoteServiceImpl.SYSTEM_PROMPT` 把模型限制在「校园 Markdown 笔记学习助手」角色，并强制以当前笔记 Markdown 为上下文，避免开放域闲聊。
- `backend/src/main/resources/org/backend/mapper/AiChatSessionMapper.xml` 与 `AiChatMessageMapper.xml` 提供会话与消息的全部 CRUD SQL。

## 前端结构

- `frontend/src/components/notes/NoteAiPanel.vue` 是 AI 学习助手浮窗，使用 `el-tabs` 同时承载「AI 对话」和「思维导图」两个子面板，并维护最小化状态（`Ctrl+B` 快捷键切换）。
- `frontend/src/composables/useNoteAiChat.ts` 封装会话生命周期、消息加载、发送问题、流式累积、并发竞态防护（`sessionsRequestId` / `messagesRequestId` / `streamRequestId`）和 `AbortController` 取消逻辑。
- `frontend/src/components/notes/NoteAiSessionList.vue` 渲染会话列表，支持选中、删除（带 `ElMessageBox` 二次确认）和 `streaming` 期间锁定。
- `frontend/src/components/notes/NoteAiMessageList.vue` 渲染消息流，区分用户气泡、AI 气泡、`pending` 流式占位和 `failed` 错误样式。
- `frontend/src/api/ai.ts` 中 `createAiChatSession / listAiChatSessions / listAiChatMessages / deleteAiChatSession` 走通用 axios 封装；`streamAiChat` 直接用原生 `fetch` + `ReadableStream` 读 SSE，并自行解析 `event:` / `data:` 帧调用 `onChunk / onDone / onError` 回调；这是因为全局 axios 不适合处理流式 chunk。

## 数据库

- AI 会话存储在 `ai_chat_session` 表，AI 消息存储在 `ai_chat_message` 表，迁移脚本是 `V5__add_ai_chat_session_tables.sql`。
- `ai_chat_session` 字段包含 `id`、`user_id`、`note_id`、`title`、`message_count`、`last_message_at`、`create_time`、`update_time`，并通过外键 `fk_ai_chat_session_user` 与 `fk_ai_chat_session_note` 级联到 `user` 和 `note`，保证用户注销或笔记删除时会话自动清空。
- 复合索引 `idx_ai_chat_session_user_note_time(user_id, note_id, last_message_at, id)` 支撑「按用户 + 笔记列出会话并按最近活跃倒序」的主查询。
- `ai_chat_message` 字段包含 `id`、`session_id`、`role`（`user/assistant`）、`content`（`longtext`）、`status`（`success/failed`）、`create_time`，外键 `fk_ai_chat_message_session` 级联到 `ai_chat_session`。
- 复合索引 `idx_ai_chat_message_session_time(session_id, create_time, id)` 同时服务「会话内全量消息按时间正序」和「最近 N 条 success 消息」两类查询。
- 创建会话执行 `insert into ai_chat_session (...) values (...)`，初始 `message_count = 0`、`last_message_at = NULL`。
- 列出会话执行 `select id, note_id, title, message_count, last_message_at, create_time, update_time from ai_chat_session where note_id = ? and user_id = ? order by last_message_at desc, id desc`，结果直接填到 `AiChatSessionVO` 列表里。
- 会话归属校验执行 `select ... from ai_chat_session where id = ? and note_id = ? and user_id = ?`，三元条件确保任何写操作只能命中本人在本笔记下的会话；命中失败统一抛 `BusinessException("AI会话不存在")`。
- 消息持久化执行 `insert into ai_chat_message (session_id, role, content, status, create_time) values (...)`，`useGeneratedKeys` 回填新消息 ID。
- 每条用户消息或 assistant 消息落库后，会执行 `update ai_chat_session set [title = ?,] message_count = message_count + 1, last_message_at = ?, update_time = ? where id = ?` 维护会话计数与活跃时间；XML 用 `<if>` 做 `title` 可选更新，仅在第一次发问且当前 `title = '新对话'` 时把问题前 30 字截作标题。
- SSE 流式问答前会执行 `selectRecentSuccessful`，对应 SQL 用子查询先 `order by create_time desc, id desc limit ?` 拿最近 12 条 `success` 消息，再外层 `order by create_time asc, id asc` 翻回正序，避免把失败消息或正在 pending 的占位回灌给模型。
- 删除会话执行 `delete from ai_chat_session where id = ? and note_id = ? and user_id = ?`；由于外键 `ON DELETE CASCADE`，所属消息会被 InnoDB 自动级联删除，Service 层不需要再显式 `delete from ai_chat_message`。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` | `/api/user/note/{noteId}/ai/sessions` | 创建当前笔记下的 AI 会话 |
| `GET` | `/api/user/note/{noteId}/ai/sessions` | 列出当前用户在该笔记下的全部会话 |
| `GET` | `/api/user/note/{noteId}/ai/sessions/{sessionId}/messages` | 加载会话内全部消息 |
| `DELETE` | `/api/user/note/{noteId}/ai/sessions/{sessionId}` | 删除会话并级联清空消息 |
| `POST` | `/api/user/note/{noteId}/ai/sessions/{sessionId}/chat` | SSE 流式问答，返回 `chunk` / `done` / `error` 事件 |

`chat` 接口的响应体不是 `Result<T>`，而是 `text/event-stream` 流，前端必须按 SSE 协议解析；其余接口返回 `Result<T>`。

## 权限

- 所有 `/api/user/note/{noteId}/ai/**` 接口都被 `JwtTokenUserInterceptor` 拦截，匿名访问返回 `401`。
- 在 Service 层，`requireSession` 通过 `selectByIdForUser` 把 `userId` + `noteId` + `sessionId` 三元组合作为归属校验，跨用户、跨笔记访问都会抛 `BusinessException("AI会话不存在")`。
- 删除接口同样走三元 where，越权删除直接 `affectedRows = 0` 走「会话不存在」分支，不会误删他人会话。
- 思维导图接口在本 Story 不在范围内，由 `Story 6.3` 落地。

## 运行方式

- 后端启动前需要在 `application.yml` / 本地配置中提供可用的 Spring AI `chat-client` 配置（如 OpenAI 或兼容服务）；`AiNoteServiceImpl` 通过 `ChatClient.Builder` 注入，构造期就会校验配置。
- 前端启动后，登录用户进入任意笔记详情页（`/notes/:id`），右下角浮窗会自动调用 `GET /api/user/note/{id}/ai/sessions`。
- 第一次发问时，前端会按需调用 `POST /api/user/note/{id}/ai/sessions` 自动建会话，再开 `POST /api/user/note/{id}/ai/sessions/{sessionId}/chat` 流。

## 简化时序图

```mermaid
sequenceDiagram
    actor User as 学生
    participant Panel as NoteAiPanel
    participant Composable as useNoteAiChat
    participant AiApi as ai.ts
    participant Fetch as fetch+SSE
    participant Interceptor as JwtTokenUserInterceptor
    participant Controller as UserNoteAiController
    participant Service as AiNoteServiceImpl
    participant SessionMapper as AiChatSessionMapper.xml
    participant MessageMapper as AiChatMessageMapper.xml
    participant NoteMapper as NoteMapper
    participant DB as MySQL
    participant ChatClient as Spring AI ChatClient

    User->>Panel: 在笔记详情页打开 AI 浮窗
    activate Panel
    Panel->>Composable: useNoteAiChat(noteId, enabled=true)
    activate Composable
    Composable->>AiApi: listAiChatSessions(noteId)
    activate AiApi
    AiApi->>Interceptor: GET /user/note/{noteId}/ai/sessions
    activate Interceptor
    Interceptor->>Interceptor: 校验 user JWT
    Interceptor->>Controller: 放行
    activate Controller
    Controller->>Service: listSessions(noteId)
    activate Service
    Service->>NoteMapper: selectById(noteId)
    NoteMapper->>DB: 查询笔记是否存在
    activate DB
    DB-->>NoteMapper: NoteDetailVO
    deactivate DB
    Service->>SessionMapper: listByNoteAndUser(noteId, userId)
    SessionMapper->>DB: select ... order by last_message_at desc
    activate DB
    DB-->>SessionMapper: List<AiChatSessionVO>
    deactivate DB
    SessionMapper-->>Service: 会话列表
    Service-->>Controller: List<AiChatSessionVO>
    deactivate Service
    Controller-->>Interceptor: Result.success(list)
    deactivate Controller
    Interceptor-->>AiApi: 响应完成
    deactivate Interceptor
    AiApi-->>Composable: sessions
    deactivate AiApi
    Composable-->>Panel: 渲染会话列表
    deactivate Composable

    User->>Panel: 输入问题并发送
    activate Panel
    Panel->>Composable: sendQuestion()
    activate Composable
    Composable->>AiApi: streamAiChat(noteId, sessionId, {question})
    activate AiApi
    AiApi->>Fetch: fetch(...) with Authorization
    activate Fetch
    Fetch->>Interceptor: POST /user/note/{}/ai/sessions/{}/chat
    activate Interceptor
    Interceptor->>Controller: 放行
    activate Controller
    Controller->>Service: chat(noteId, sessionId, request)
    activate Service
    Service->>SessionMapper: selectByIdForUser(sessionId, noteId, userId)
    SessionMapper->>DB: 校验会话归属
    activate DB
    DB-->>SessionMapper: AiChatSession
    deactivate DB
    Service->>MessageMapper: selectRecentSuccessful(sessionId, 12)
    MessageMapper->>DB: 子查询取最近 success 消息
    activate DB
    DB-->>MessageMapper: 最近上下文
    deactivate DB
    Service->>MessageMapper: insert(user message)
    MessageMapper->>DB: insert ai_chat_message role=user
    activate DB
    DB-->>MessageMapper: id
    deactivate DB
    Service->>SessionMapper: updateAfterMessage(sessionId, title?, lastMessageAt)
    SessionMapper->>DB: update message_count+1, last_message_at
    activate DB
    DB-->>SessionMapper: affectedRows
    deactivate DB
    Service->>ChatClient: prompt().system(...).user(...).stream().content()
    activate ChatClient
    loop 模型流式输出
        ChatClient-->>Service: chunk
        Service-->>Controller: ServerSentEvent(event=chunk)
        Controller-->>Fetch: data: "..."
        Fetch-->>AiApi: SSE chunk
        AiApi->>Composable: onChunk(text)
        Composable-->>Panel: 累积渲染气泡
    end
    ChatClient-->>Service: 流结束
    deactivate ChatClient
    Service->>MessageMapper: insert(assistant success message)
    MessageMapper->>DB: insert ai_chat_message role=assistant
    activate DB
    DB-->>MessageMapper: id
    deactivate DB
    Service->>SessionMapper: updateAfterMessage(sessionId, null, doneTime)
    SessionMapper->>DB: update message_count+1
    activate DB
    DB-->>SessionMapper: affectedRows
    deactivate DB
    Service-->>Controller: ServerSentEvent(event=done)
    deactivate Service
    Controller-->>Fetch: data: {messageId}
    Fetch-->>AiApi: SSE done
    AiApi->>Composable: onDone(event)
    Composable-->>Panel: 标记 pending=false
    deactivate Composable
    deactivate AiApi
    deactivate Controller
    deactivate Interceptor
    deactivate Fetch
    Panel-->>User: 完整回答呈现
    deactivate Panel
```

## 关键依据

- `backend/src/main/java/org/backend/controller/UserNoteAiController.java`
- `backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java`
- `backend/src/main/java/org/backend/mapper/AiChatSessionMapper.java`
- `backend/src/main/java/org/backend/mapper/AiChatMessageMapper.java`
- `backend/src/main/resources/org/backend/mapper/AiChatSessionMapper.xml`
- `backend/src/main/resources/org/backend/mapper/AiChatMessageMapper.xml`
- `backend/src/main/resources/db/migration/V5__add_ai_chat_session_tables.sql`
- `frontend/src/components/notes/NoteAiPanel.vue`
- `frontend/src/components/notes/NoteAiSessionList.vue`
- `frontend/src/components/notes/NoteAiMessageList.vue`
- `frontend/src/composables/useNoteAiChat.ts`
- `frontend/src/api/ai.ts`
- `docs/exec-plans/completed/story-6.1-note-ai-chat.md`
- `docs/references/api-contracts.md`

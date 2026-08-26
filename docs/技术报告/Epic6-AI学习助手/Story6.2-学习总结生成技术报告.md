# Story 6.2 学习总结生成技术报告

## 用户视角实现流程概述

学生想让 AI 帮自己总结当前笔记时，不需要进入新页面，也不需要点专门的「总结」按钮。在 AI 学习助手浮窗里直接打字「请帮我总结这篇笔记的要点」或类似措辞，发送后即可拿到一段聚焦当前笔记的中文总结。整个交互复用 Story 6.1 已经落地的会话面板、流式问答和登录约束；总结结果就是会话里的一条 `assistant` 消息，会和后续追问一起留在历史里。

> 该 Story 当前的验收口径来自 `docs/exec-plans/completed/story-6.1-note-ai-chat.md` 的「当前对齐结论」与 `docs/exec-plans/active/README.md` 2026-05-27 条目：用户确认「在同一 AI 会话中直接要求总结当前笔记」即满足学习总结生成需求；本 Story 因此关闭为 `done`，且不再单独建一个总结接口或独立总结视图。

## 后端结构

- 没有新增 `/summary` 控制器、Service 或 Mapper。所有总结调用走的是 Story 6.1 已经落地的 `POST /api/user/note/{noteId}/ai/sessions/{sessionId}/chat`。
- `AiNoteServiceImpl.SYSTEM_PROMPT` 把模型限定在「校园 Markdown 笔记学习助手」角色，并要求只依据当前笔记内容回答，回答尽量与笔记内容相联系；这条系统提示词是总结质量的关键护栏。
- `AiNoteServiceImpl.buildUserPrompt(note, memoryMessages, question)` 在用户提交「请帮我总结这篇笔记」时，会把笔记标题、所属课程、Markdown 全文、最近 12 条 success 消息和当前问题一起组装成上下文 prompt，模型据此生成总结。
- 没有为总结结果引入新的字段或新的状态：总结消息和普通问答消息一样以 `role = assistant`、`status = success` 落库 `ai_chat_message`。
- 没有引入 `AiSummaryService` / `AiSummaryMapper` / `ai_note_summary` 等独立资源，避免和已有的会话存储重复。

## 前端结构

- 没有新增「总结」入口组件，也没有新增 `summarizeNote` API。复用 `frontend/src/components/notes/NoteAiPanel.vue` 的「AI 对话」Tab、`frontend/src/composables/useNoteAiChat.ts` 的 `sendQuestion` 流程、`frontend/src/api/ai.ts` 的 `streamAiChat`。
- 用户输入的「请总结当前笔记」问题在前端层面没有任何特殊分支：和普通追问走同一条 `streamAiChat` SSE 通路，逐字累积到 assistant 气泡里，结束时通过 `event: done` 把 `pending` 状态翻为 `false`。

## 数据库

- 不新增任何表与字段。总结消息的全部数据库行为完全等同于一条 assistant 消息：
  - `ai_chat_message` 落 `role = 'assistant'`、`status = 'success'`、`content = 模型生成的总结文本`、`create_time = 当前时间`；这与 `Story 6.1` 普通回答的 SQL 一致。
  - `ai_chat_session.message_count` 通过 `update ai_chat_session set message_count = message_count + 1, last_message_at = ?, update_time = ? where id = ?` 自增；`title` 仅在首次发问且 `title = '新对话'` 时被截取为前 30 字。
  - `selectRecentSuccessful` 在用户继续追问总结后续细节时，依旧能把这条总结消息当作上下文回灌给模型；因此 Story 6.2 的「记忆能力」直接吃 Story 6.1 的索引 `idx_ai_chat_message_session_time(session_id, create_time, id)`。
- 没有引入「总结快照表」或「最近一次总结缓存表」。同一笔记任意时刻的最新总结都是「该会话最近一条 assistant 成功消息」，由 `ai_chat_message` 自然时序保证。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` | `/api/user/note/{noteId}/ai/sessions/{sessionId}/chat` | 复用 Story 6.1 SSE 流式问答；问题文本含「总结 / 概括」类语义即可触发学习总结 |

本 Story 不引入新的独立接口；Story 6.1 已落地的会话 CRUD 接口（创建 / 列出 / 删除 / 拉历史）与权限边界对总结使用同样适用。

## 权限

- 由 `JwtTokenUserInterceptor` 强制保护 `/api/user/note/{noteId}/ai/**` 全集，匿名访问 `401`。
- `AiNoteServiceImpl.requireSession` 通过 `selectByIdForUser(sessionId, noteId, userId)` 三元归属校验：A 用户无法借 B 用户的会话拿到 B 笔记的总结。
- 学生在自己的笔记和他人公开的笔记上，都可以走总结链路；本 Story 没有改变 Story 6.1 已经定义的权限矩阵。

## 运行方式

- 前置条件：Story 6.1 已实现 Spring AI、`ai_chat_session` / `ai_chat_message` 表、详情页 AI 浮窗。
- 学生登录后进入 `/notes/:id`，打开 AI 浮窗，新建或选中一个会话，发送「请帮我总结这篇笔记」即可。
- 没有数据迁移、没有新表初始化要求。

## 简化时序图

```mermaid
sequenceDiagram
    actor User as 学生
    participant Panel as NoteAiPanel
    participant Composable as useNoteAiChat
    participant AiApi as streamAiChat
    participant Interceptor as JwtTokenUserInterceptor
    participant Controller as UserNoteAiController
    participant Service as AiNoteServiceImpl
    participant SessionMapper as AiChatSessionMapper.xml
    participant MessageMapper as AiChatMessageMapper.xml
    participant DB as MySQL
    participant ChatClient as Spring AI ChatClient

    User->>Panel: 在 AI 浮窗输入「请总结这篇笔记的要点」
    activate Panel
    Panel->>Composable: sendQuestion()
    activate Composable
    Composable->>AiApi: fetch SSE /chat with question
    activate AiApi
    AiApi->>Interceptor: POST /user/note/{}/ai/sessions/{}/chat
    activate Interceptor
    Interceptor->>Interceptor: 校验 user JWT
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
    MessageMapper->>DB: 取最近 success 消息作为短期记忆
    activate DB
    DB-->>MessageMapper: 上下文消息
    deactivate DB
    Service->>MessageMapper: insert(user 总结请求)
    MessageMapper->>DB: insert ai_chat_message role=user
    activate DB
    DB-->>MessageMapper: id
    deactivate DB
    Service->>SessionMapper: updateAfterMessage(sessionId, title?, now)
    SessionMapper->>DB: update message_count+1
    activate DB
    DB-->>SessionMapper: 1
    deactivate DB
    Service->>Service: buildUserPrompt(note, memory, question)
    Note over Service: SYSTEM_PROMPT 把模型框定在<br/>「依据当前笔记回答」的角色
    Service->>ChatClient: prompt().system(SYSTEM_PROMPT).user(prompt).stream().content()
    activate ChatClient
    loop 模型流式输出总结
        ChatClient-->>Service: chunk
        Service-->>Controller: ServerSentEvent(event=chunk)
        Controller-->>AiApi: data: "..."
        AiApi->>Composable: onChunk(text)
        Composable-->>Panel: 增量渲染总结气泡
    end
    ChatClient-->>Service: 流结束
    deactivate ChatClient
    Service->>MessageMapper: insert(assistant 总结结果, status=success)
    MessageMapper->>DB: insert ai_chat_message role=assistant
    activate DB
    DB-->>MessageMapper: id
    deactivate DB
    Service->>SessionMapper: updateAfterMessage(sessionId, null, doneTime)
    SessionMapper->>DB: update message_count+1, last_message_at
    activate DB
    DB-->>SessionMapper: 1
    deactivate DB
    Service-->>Controller: ServerSentEvent(event=done)
    deactivate Service
    Controller-->>AiApi: data: {messageId}
    AiApi->>Composable: onDone(event)
    Composable-->>Panel: 标记 pending=false
    deactivate Composable
    deactivate AiApi
    deactivate Controller
    deactivate Interceptor
    Panel-->>User: 总结呈现并保留在会话历史里
    deactivate Panel
```

## 关键依据

- `docs/exec-plans/completed/story-6.1-note-ai-chat.md`（同 Story 内附带说明 6.2 的关闭口径）
- `docs/exec-plans/active/README.md` 2026-05-27 关于 6.2 = done 的对齐条目
- `docs/exec-plans/active/campus-notes-mvp-epics-overview.md` Epic 6 「Story 6.2 学习总结生成已按当前实现口径完成」一节
- `backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java`（`SYSTEM_PROMPT` / `buildUserPrompt` / `doChat`）
- `backend/src/main/resources/org/backend/mapper/AiChatMessageMapper.xml`（`insert` 与 `selectRecentSuccessful`）
- `backend/src/main/resources/org/backend/mapper/AiChatSessionMapper.xml`（`updateAfterMessage`）
- `frontend/src/composables/useNoteAiChat.ts`、`frontend/src/components/notes/NoteAiPanel.vue`
- `docs/product-specs/ai-chat.md`（产品范围说明）

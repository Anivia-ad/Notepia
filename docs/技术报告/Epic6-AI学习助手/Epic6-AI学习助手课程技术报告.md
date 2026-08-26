# Epic 6 AI 学习助手课程技术报告

## 摘要

本报告基于校园 Markdown 笔记社区当前真实代码，整理 Epic 6「AI 学习助手」的设计与实现。该 Epic 面向登录用户在「笔记详情页」内提供围绕当前笔记的 AI 能力：基于笔记内容的对话问答、复用同一会话的学习总结，以及一键生成 Markmap 思维导图。

当前代码已经实现：
- 笔记维度的 AI 会话 CRUD 与 SSE 流式问答（Story 6.1）：`POST /api/user/note/{noteId}/ai/sessions`、`GET /sessions`、`GET /sessions/{sessionId}/messages`、`DELETE /sessions/{sessionId}`、`POST /sessions/{sessionId}/chat`。
- 学习总结生成（Story 6.2）：不新增独立接口，复用 6.1 同一会话能力，通过 `SYSTEM_PROMPT` 把模型限定在「依据当前笔记回答」的角色，用户在会话里直接要求总结即可。
- 笔记思维导图同步生成（Story 6.3）：`POST /api/user/note/{noteId}/ai/mindmap`，前端用 Markmap.js 渲染 SVG，结果以 `localStorage` 缓存到本设备。

所有 AI 能力都嵌在已有 Vue 工程的笔记详情页 `frontend/src/views/notes/NoteDetailView.vue` + 浮窗组件 `NoteAiPanel.vue`，没有独立 AI 工程，也没有开放域聊天入口。

## 需求分析

### 功能需求

1. 登录用户可以在笔记详情页打开 AI 学习助手浮窗，并以「会话」为单位向 AI 提问。
2. 同一笔记下可以创建多个 AI 会话，会话彼此独立，按最近活跃时间倒序展示。
3. AI 回答必须基于当前笔记 Markdown 内容；脱离笔记的开放域回答应被系统提示词约束。
4. 提问应支持流式输出，让用户感知到模型正在生成。
5. 同一会话内最近若干条 success 消息应作为短期记忆回灌给模型，形成可追问的体验。
6. 删除会话应同步清空其下全部消息历史。
7. 用户在同一会话里直接要求 AI 总结当前笔记时，应能拿到聚焦本笔记的总结结果。
8. 用户可以一键基于当前笔记生成思维导图，结构稳定可被 Markmap.js 渲染。
9. 思维导图应处理空内容、模型失败、过长笔记、围栏不闭合等异常场景。
10. 同设备同浏览器下，思维导图最近一次结果应在重新进入页面时自动复显。

### 非功能需求

- 必须复用现有 Vue 前端项目，不单独创建 AI 子工程。
- `/api/user/note/{noteId}/ai/**` 必须由 `JwtTokenUserInterceptor` 强制保护，匿名访问返回 `401`。
- AI 编排应使用 Spring AI，避免引入额外重型对话框架。
- 思维导图渲染使用 Markmap.js，保留前端 `markmap-lib` + `markmap-view` 渲染管线。
- AI 会话与消息表必须支持笔记或用户级联清理（外键 `ON DELETE CASCADE`）。
- 思维导图为辅助复习视图，不强制后端持久化，避免污染 6.1 短期记忆与后台治理面。
- 同步生成接口超时不应被全局 axios 5s 限制误杀。

## 总体设计

Epic 6 采用「笔记详情页浮窗 + 用户拦截器 + AiNoteService 单一入口 + Spring AI ChatClient + 选择性持久化」的结构。前端通过 `/notes/:id` 详情页内的 AI 浮窗承载所有 AI 交互，后端接口统一位于 `/api/user/note/{noteId}/ai/**`。后端使用 `JwtTokenUserInterceptor` 校验用户 Token 和登录态，Service 层再执行笔记内容读取、会话归属校验、Spring AI 模型调用和消息持久化。会话与消息走 MySQL（`ai_chat_session` / `ai_chat_message`）；思维导图无状态，仅在浏览器 `localStorage` 缓存。

表 6-1 数据库操作功能总览

| Epic | Story | 数据库操作重点 |
| --- | --- | --- |
| Epic6 | Story 6.1 基于笔记内容的 AI 对话 | 创建会话 insert `ai_chat_session`，列出会话 select by `user_id + note_id`，三元归属校验 select by `id + note_id + user_id`，落库用户/assistant 消息 insert `ai_chat_message`，更新会话计数 update `message_count + 1`，拉取最近 12 条 success 消息子查询，删除会话 delete `ai_chat_session`（CASCADE 级联删消息） |
| Epic6 | Story 6.2 学习总结生成 | 无新增数据库操作，复用 Story 6.1 同一会话链路：insert `ai_chat_message` role=assistant + update `ai_chat_session` message_count |
| Epic6 | Story 6.3 笔记思维导图渲染 | 仅读取 `note` 表（select by id 获取 title、courseName、content），不写入任何 AI 相关表，思维导图结果不落库 |

```mermaid
flowchart LR
    A["/notes/:id 笔记详情页"] --> B["NoteAiPanel (el-tabs)"]
    B --> C["AI 对话 Tab"]
    B --> D["思维导图 Tab"]
    C --> E["useNoteAiChat"]
    D --> F["useNoteMindmap"]
    E --> G["ai.ts: createSession / list / messages / delete / streamAiChat (fetch+SSE)"]
    F --> H["ai.ts: requestNoteMindmap (axios, silentError, 60s)"]
    G --> I["UserNoteAiController"]
    H --> I
    I --> J["JwtTokenUserInterceptor"]
    I --> K["AiNoteServiceImpl"]
    K --> L["AiChatSessionMapper"]
    K --> M["AiChatMessageMapper"]
    K --> N["NoteMapper.selectById"]
    K --> O["Spring AI ChatClient"]
    L --> P["MySQL ai_chat_session"]
    M --> Q["MySQL ai_chat_message"]
    F --> R["localStorage notepia:mindmap:{noteId}"]
```

### Epic 6 用户登录与笔记上下文校验时序图

```mermaid
sequenceDiagram
    actor User as 学生
    participant Page as 笔记详情页
    participant Request as request.ts / fetch
    participant Interceptor as JwtTokenUserInterceptor
    participant Controller as UserNoteAiController
    participant Service as AiNoteServiceImpl
    participant NoteMapper as NoteMapper
    participant SessionMapper as AiChatSessionMapper
    participant DB as MySQL

    User->>Page: 在 /notes/:id 打开 AI 浮窗或思维导图 Tab
    Page->>Request: 携带 user Bearer Token 调用 /api/user/note/{noteId}/ai/**
    Request->>Interceptor: Authorization: Bearer userToken
    alt 未登录或 token 无效
        Interceptor-->>Request: HTTP 401
        Request-->>Page: 清理登录态并提示登录
    else 用户校验通过
        Interceptor->>Controller: 放行请求
        Controller->>Service: 进入对应方法
        Service->>NoteMapper: selectById(noteId)
        NoteMapper->>DB: select ... from note where id = ?
        DB-->>NoteMapper: NoteDetailVO
        alt 笔记不存在或 content 为空
            Service-->>Controller: BusinessException
            Controller-->>Request: Result.error(...)
            Request-->>Page: 面板内 el-alert 展示
        else 笔记可用
            opt 会话类接口
                Service->>SessionMapper: selectByIdForUser(sessionId, noteId, userId)
                SessionMapper->>DB: 三元归属校验
                DB-->>SessionMapper: AiChatSession
            end
            Service-->>Controller: 业务结果
            Controller-->>Request: Result.success(...) 或 SSE 流
            Request-->>Page: 渲染消息流 / 思维导图
        end
    end
```

## 数据库设计

### ai_chat_session 表

| 字段 | 说明 |
| --- | --- |
| `id` | AI 会话主键 |
| `user_id` | 会话所属用户 ID（外键到 `user.id`，CASCADE） |
| `note_id` | 关联笔记 ID（外键到 `note.id`，CASCADE） |
| `title` | 会话标题，初始为「新对话」，首次发问时截取问题前 30 字 |
| `message_count` | 会话内消息数，每次落消息后 +1 |
| `last_message_at` | 最近一条消息时间，会话列表的主排序键 |
| `create_time` | 创建时间 |
| `update_time` | 更新时间 |

复合索引 `idx_ai_chat_session_user_note_time(user_id, note_id, last_message_at, id)` 支撑「按用户 + 笔记列出会话并按最近活跃倒序」的主查询；`idx_ai_chat_session_note(note_id)` 服务笔记被删除时的级联清理。

### ai_chat_message 表

| 字段 | 说明 |
| --- | --- |
| `id` | AI 消息主键 |
| `session_id` | AI 会话 ID（外键到 `ai_chat_session.id`，CASCADE） |
| `role` | 消息角色，`user` 或 `assistant` |
| `content` | 消息内容，`longtext` |
| `status` | 消息状态，`success` 或 `failed` |
| `create_time` | 创建时间 |

复合索引 `idx_ai_chat_message_session_time(session_id, create_time, id)` 同时支撑「会话内全量消息按时间正序」与「最近 N 条 success 消息」两类查询。

### note 表（仅复用读取）

Epic 6 不修改 `note` 表结构，只通过 `NoteMapper.selectById(noteId)` 读取 `title`、`courseName`、`content`，用于组装 AI 提示词与思维导图 prompt。

### 思维导图缓存

不在数据库或 Redis 缓存；改用浏览器 `localStorage`：
- 键：`notepia:mindmap:{noteId}`
- 值：`{ v: 1, markdown: "..." }`
- 生命周期：浏览器持久化层管理，模型失败或前端渲染失败会主动清理。

## 详细设计

### Story 6.1 基于笔记内容的 AI 对话

后端 `UserNoteAiController` 暴露会话 CRUD 与 SSE 流式问答接口。`AiNoteServiceImpl` 负责会话创建（落库初始 `message_count = 0`、`last_message_at = NULL`）、列表查询（按 `user_id + note_id` 过滤、`last_message_at desc, id desc` 排序）、消息历史拉取、流式问答与失败兜底。

流式问答的关键步骤：先用 `selectByIdForUser` 三元校验、`selectRecentSuccessful` 用子查询取最近 12 条 success 消息正序回灌、`insert` 用户消息并 `updateAfterMessage` 累加计数；随后 `ChatClient.stream().content()` 逐 chunk 推 SSE，结束时 `concatWith` 落 assistant `success` 消息并下发 `event: done`，异常路径走 `onErrorResume` 落 `failed` 消息并下发 `event: error`。

前端 `NoteAiPanel.vue` 用 `el-tabs` 同时承载 chat 与 mindmap 两个 Tab；`useNoteAiChat.ts` 用 `sessionsRequestId` / `messagesRequestId` / `streamRequestId` 三组请求序号防并发竞态；`streamAiChat` 用原生 `fetch` + `ReadableStream` 解析 `event:` / `data:` 帧分发 `onChunk` / `onDone` / `onError`，因为 axios 不适合处理 SSE chunk。

### Story 6.2 学习总结生成

不新增 controller、不新增 service 方法、不新增表。学习总结的实现口径来自 `docs/exec-plans/active/README.md` 2026-05-27 条目：用户在同一 AI 会话内直接要求「请总结这篇笔记」即满足验收。

`AiNoteServiceImpl.SYSTEM_PROMPT` 是关键：模型被框定在「校园 Markdown 笔记学习助手」角色，回答尽量与笔记内容相联系。`buildUserPrompt` 把笔记 Markdown 全文 + 最近 12 条 success 上下文 + 当前问题打包成 user prompt，确保总结聚焦本笔记。

数据库行为完全等同于一条 `role = 'assistant'`、`status = 'success'` 的消息插入；`ai_chat_session.message_count`、`last_message_at` 与普通问答同步维护。

### Story 6.3 笔记思维导图渲染

后端 `UserNoteAiController.generateMindmap` → `AiNoteServiceImpl.generateMindmap`：
- `requireCurrentUserId` + `requireNote`（笔记空内容直接抛业务异常）。
- 内容 > 10000 字符时进入 `truncateMarkdownForPrompt`：先按 hard limit 12000 切，再向前 1500 字符的 lookback 窗口内回退到段落空行 / 行边界，最后用 `countOccurrences` 检查 ``` 围栏对称性，奇数则补一个闭合。
- `MINDMAP_SYSTEM_PROMPT` 把输出契约写得很死：只输出层级 Markdown，首行必须是 `# `，最多 4 层标题，不准编造、不准输出表格 / HTML / 图片 / 链接。
- 模型异常包成 `BusinessException("思维导图生成失败，请稍后重试", e)` 并 `log.warn(... noteId, e)`。
- `sanitizeMindmapMarkdown` 剥掉 ```` ```markdown ... ``` ```` 单行 / 多行围栏并 trim；空输出或长度 < 4 抛「内容不足以生成思维导图」；首行非 `# ` 时前置一行 `# 笔记大纲` 兜底，避免 Markmap 渲染空白。

前端 `NoteMindmapPanel.vue` 用 `markmap-lib` 的 `Transformer` 把返回 Markdown 转节点树，`Markmap.create(svgRef, undefined, root)` 创建实例并 `fit`；重新生成走 `setData` 复用实例。`renderSeq` 单调序号 + `currentSeq !== renderSeq` 判定避免快速切换的脏渲染。`useNoteMindmap.ts` 用 localStorage 缓存最近一次结果，noteId 切换时优先复显缓存。

`requestNoteMindmap` 在 `ai.ts` 里显式 `silentError: true` + `timeout: 60000`：错误以面板内 `el-alert` 展示而非全局 toast；超时覆盖 axios 全局 5s。

## 关键代码

### 思维导图同步生成核心

```java
@Override
public MindmapResponse generateMindmap(Integer noteId) {
    requireCurrentUserId();
    NoteDetailVO note = requireNote(noteId);

    String content = note.getContent() == null ? "" : note.getContent();
    String suffix = "";
    if (content.length() > MINDMAP_NOTE_CONTENT_SOFT_LIMIT) {
        content = truncateMarkdownForPrompt(content);
        suffix = MINDMAP_TRUNCATION_NOTICE;
    }

    String userPrompt = MINDMAP_USER_PROMPT_TEMPLATE.formatted(
            note.getTitle(),
            note.getCourseName(),
            content
    ) + suffix;

    String rawOutput;
    try {
        rawOutput = chatClient.prompt()
                .system(MINDMAP_SYSTEM_PROMPT)
                .user(userPrompt)
                .call()
                .content();
    } catch (Exception e) {
        log.warn("生成思维导图失败：noteId={}", noteId, e);
        throw new BusinessException(MINDMAP_FAILED_MESSAGE, e);
    }

    String sanitized = sanitizeMindmapMarkdown(rawOutput);
    if (StrUtil.isBlank(sanitized) || sanitized.length() < MIN_MINDMAP_LENGTH) {
        throw new BusinessException(MINDMAP_EMPTY_MESSAGE);
    }

    if (!sanitized.startsWith("# ")) {
        sanitized = "# 笔记大纲\n" + sanitized;
    }
    return new MindmapResponse(sanitized);
}
```

### SSE 流式问答主链路

```java
public Flux<ServerSentEvent<String>> chat(Integer noteId, Integer sessionId, AiChatRequest request) {
    return Flux.defer(() -> doChat(noteId, sessionId, request))
            .onErrorResume(BusinessException.class, ex -> Flux.just(errorEvent(ex.getMessage())));
}

private Flux<ServerSentEvent<String>> doChat(Integer noteId, Integer sessionId, AiChatRequest request) {
    AiChatSession session = requireSession(noteId, sessionId);
    NoteDetailVO note = requireNote(noteId);
    // ...省略校验、记忆拉取、用户消息落库...
    return chatClient.prompt()
            .system(SYSTEM_PROMPT)
            .user(prompt)
            .stream()
            .content()
            .map(chunk -> {
                assistantAnswer.append(chunk);
                return chunkEvent(chunk);
            })
            .concatWith(Mono.fromSupplier(() -> saveAssistantDoneEvent(session.getId(), assistantAnswer)))
            .onErrorResume(ex -> Flux.just(saveAssistantFailedEvent(session.getId(), MODEL_ERROR_MESSAGE)));
}
```

### 会话级 message_count 增量更新

```xml
<update id="updateAfterMessage">
    update ai_chat_session
    set
    <if test="title != null and title != ''">
        title = #{title},
    </if>
        message_count = message_count + 1,
        last_message_at = #{lastMessageAt},
        update_time = #{updateTime}
    where id = #{id}
</update>
```

### 最近 N 条 success 消息（双层排序）

```xml
<select id="selectRecentSuccessful" resultType="org.backend.vo.AiChatMessageVO">
    select id, session_id, role, content, status, create_time
    from (
        select id, session_id, role, content, status, create_time
        from ai_chat_message
        where session_id = #{sessionId}
          and status = 'success'
        order by create_time desc, id desc
        limit #{limit}
    ) recent_messages
    order by create_time asc, id asc
</select>
```

### 前端 fetch + SSE 流式读取

```ts
const response = await fetch(`/api/user/note/${noteId}/ai/sessions/${sessionId}/chat`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    ...(loginUser?.token ? { Authorization: `Bearer ${loginUser.token}` } : {}),
  },
  body: JSON.stringify(data),
  signal: handlers.signal,
})

const reader = response.body!.getReader()
const decoder = new TextDecoder('utf-8')
let buffer = ''
while (true) {
  const { done, value } = await reader.read()
  if (done) break
  buffer += decoder.decode(value, { stream: true })
  buffer = consumeSseBuffer(buffer, handlers)  // 分发 chunk / done / error
}
```

### 思维导图请求的两个非默认配置

```ts
export const requestNoteMindmap = (noteId: number) =>
  post<MindmapResponse>(`/user/note/${noteId}/ai/mindmap`, undefined, {
    silentError: true,    // 错误改由面板内 el-alert 展示
    timeout: 60000,       // 覆盖全局 5s 超时
  })
```

## 测试与总结

### 测试建议

| 场景 | 预期结果 |
| --- | --- |
| 匿名访问 `/api/user/note/{id}/ai/sessions` | 返回 `401`，前端提示登录 |
| A 用户用 B 用户的 `sessionId` 发问 | `selectByIdForUser` 命中失败，返回「AI 会话不存在」 |
| 笔记 `content` 为空时打开 AI 浮窗 | Service 层抛「当前笔记内容为空，无法使用AI学习助手」 |
| 同一会话连续多轮追问 | 模型能基于最近 12 条 success 消息保持上下文 |
| 流式问答中途断网 | `onErrorResume` 落一条 `failed` assistant 消息并下发 `event: error` |
| 删除会话 | 会话与其下消息通过外键 CASCADE 一起删除 |
| 同一笔记内创建多个会话 | 列表按 `last_message_at desc, id desc` 排序展示 |
| 在会话内要求总结当前笔记 | `assistant` 消息正常落库，与其他回答一致 |
| 笔记内容超 10000 字符生成思维导图 | 触发结构感知截断，``` 围栏奇数时自动补闭合 |
| 模型返回带 ```` ```markdown ... ``` ```` 围栏 | `sanitizeMindmapMarkdown` 剥掉围栏后再返回 |
| 模型返回首行非 `# ` | 后端兜底前置 `# 笔记大纲` |
| 思维导图生成超过 5s | 不被全局 axios 超时误杀，最长 60s |
| 同设备重新进入同一笔记的思维导图 Tab | localStorage 命中，直接显示最近一次结果 |
| 渲染层 `transformer.transform` 抛错 | `markRenderError` 写错误并清缓存 |

### 总结

Epic 6 把 AI 学习助手收敛在「单篇笔记」上下文里：会话与消息走 MySQL 落库以支持多轮记忆和历史回放，思维导图走「同步生成 + localStorage 缓存」的轻量路径以避免污染会话短期记忆面与后台治理面。学习总结不再单独立接口，是当前实现口径下的有意识收敛，让 6.1 的 system prompt + 短期记忆同时成为总结能力的载体。

后续可继续补强的方向：思维导图请求接入 `AbortSignal` 取消（已在 Story 6.3 deferred-work 中识别）、模型自带 `# ` 但格式偏差时的根节点处理、会话标题的智能命名、对长会话的滑动窗口策略，以及「按笔记总结一段时间内的多条会话」这类跨会话能力。这些都属于课程 MVP 之外的进一步增强。

## 关键依据

- `backend/src/main/java/org/backend/controller/UserNoteAiController.java`
- `backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java`
- `backend/src/main/java/org/backend/mapper/AiChatSessionMapper.java`、`AiChatMessageMapper.java`
- `backend/src/main/resources/org/backend/mapper/AiChatSessionMapper.xml`、`AiChatMessageMapper.xml`
- `backend/src/main/resources/db/migration/V5__add_ai_chat_session_tables.sql`
- `backend/src/main/java/org/backend/vo/MindmapResponse.java`
- `frontend/src/components/notes/NoteAiPanel.vue`、`NoteAiSessionList.vue`、`NoteAiMessageList.vue`、`NoteMindmapPanel.vue`
- `frontend/src/composables/useNoteAiChat.ts`、`useNoteMindmap.ts`
- `frontend/src/api/ai.ts`
- `frontend/src/utils/request.ts`（`extractErrorMessage` / `silentError` / `timeout`）
- `docs/exec-plans/completed/story-6.1-note-ai-chat.md`、`docs/exec-plans/completed/story-6.3-note-mindmap.md`
- `docs/exec-plans/active/README.md`（2026-05-27 / 2026-05-28 关于 6.2 与 6.3 的对齐条目）
- `docs/product-specs/ai-chat.md`、`docs/references/api-contracts.md`

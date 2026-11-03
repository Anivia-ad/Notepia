# Story 6.1 AI 学习助手 — 技术调查报告

> **2026-06-14 状态校正：** 本报告是 2026-05-27 针对 Story 6.1 的历史调查快照。后续 `Story 6.2` 已通过同一 AI 会话能力完成学习总结验收，`Story 6.3` 已新增 `POST /api/user/note/{id}/ai/mindmap` 并通过前端 Markmap 面板渲染落地。当前 Sprint 主状态以 `docs/exec-plans/active/README.md`、Sprint Plan、Story Order 与 Story 完成跟踪表为准。

> **调查类型：** 代码探索（Area Exploration）  
> **调查范围：** Story 6.1 — 基于笔记内容的 AI 对话  
> **调查日期：** 2026-05-27  
> **置信度：** 🟢 High — 所有核心发现均有源码路径佐证  
> **案例状态：** Concluded

---

## Hand-off Brief

Notepia 项目已全面实现 Story 6.1 的 AI 学习助手功能，**且超出了原始 Story 边界**（多轮会话持久化与 SSE 流式输出）。后端基于 Spring AI + OpenAI-compatible API（默认指向阿里 DashScope Qwen 模型）构建，通过 Reactor Flux 实现 SSE 流式推送；前端以 Vue 3 Composition API 封装了完整的会话管理、流式接收与 Markdown 渲染。整体架构遵循项目既有的 Controller → Service → Mapper 三层模式，代码质量良好，安全边界清晰。

---

## 目录

1. [案例概览](#1-案例概览)
2. [技术架构总览](#2-技术架构总览)
3. [后端实现分析](#3-后端实现分析)
4. [前端实现分析](#4-前端实现分析)
5. [数据库设计](#5-数据库设计)
6. [SSE 流式通信协议](#6-sse-流式通信协议)
7. [Prompt 工程策略](#7-prompt-工程策略)
8. [安全模型](#8-安全模型)
9. [文件清单](#9-文件清单)
10. [发现与风险](#10-发现与风险)
11. [结论与建议](#11-结论与建议)

---

## 1. 案例概览

### 1.1 Story 定义

**来源：** [story-6.1-note-ai-chat.md](file:///d:/Project/Java/springboot-quickstart/SaaS/docs/exec-plans/active/story-6.1-note-ai-chat.md)

| 属性 | 内容 |
|------|------|
| **目标** | 在笔记详情页补齐 AI 学习助手主入口 |
| **Story 状态** | `done`（2026-06-14 状态校正；本报告正文保留 2026-05-27 调查语境） |
| **包含** | 笔记内容读取、AI 提问接口、请求 DTO/响应 VO、Spring AI 编排、约束性回答、前端 AI 入口 |
| **明确排除** | ~~多轮会话持久化~~、~~流式输出~~、用量统计、跨笔记检索、思维导图、总结接口 |

> [!IMPORTANT]
> **范围偏差已确认：** 实际实现包含了 Story 明确排除的"多轮会话持久化"和"流式输出"两项能力，属于主动超前交付。

### 1.2 验收标准对照

| # | 验收标准 | 状态 | 证据 |
|---|---------|------|------|
| 1 | `POST /api/user/note/{id}/ai/chat` 匿名 → 401，登录可用 | ✅ Confirmed | [UserNoteAiController.java:58](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/controller/UserNoteAiController.java#L58)，路径 `/api/user/**` 受 JWT 拦截 |
| 2 | AI 上下文来自当前笔记 Markdown + 用户问题 | ✅ Confirmed | [AiNoteServiceImpl.java:244-264](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java#L244-L264) |
| 3 | 笔记不足时返回约束性回答 | ✅ Confirmed | [AiNoteServiceImpl.java:40-46](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java#L40-L46) 系统提示词约束 |
| 4 | 使用 Spring AI，不引入重型框架 | ✅ Confirmed | `spring-ai-starter-model-openai` 依赖，无额外框架 |
| 5 | 前端在 NoteDetailView.vue 提供 AI 入口 | ✅ Confirmed | [NoteAiPanel.vue](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/components/notes/NoteAiPanel.vue) 集成于详情页 |
| 6 | 文档同步更新 | ⚠️ Partial | API 契约已更新，但架构文档（backend.md、data-model.md 等）未同步 |

---

## 2. 技术架构总览

### 2.1 技术栈

| 层 | 技术 | 版本 |
|----|------|------|
| **运行时** | Java | 21 |
| **后端框架** | Spring Boot | 4.0.3 |
| **AI 框架** | Spring AI (OpenAI starter) | 2.0.0-M6 |
| **响应式支持** | Spring WebFlux (Reactor) | 随 Boot 版本 |
| **持久层** | MyBatis (XML mapper) | 项目统一 |
| **数据库** | MySQL (utf8mb4) | — |
| **DB 迁移** | Flyway | V5 |
| **前端框架** | Vue 3 + TypeScript | — |
| **UI 库** | Element Plus | — |
| **Markdown 渲染** | md-editor-v3 (MdPreview) | — |
| **AI 模型** | Alibaba Qwen (DashScope) | qwen-plus |

### 2.2 架构图

```mermaid
graph TB
    subgraph Frontend["前端 (Vue 3 + TypeScript)"]
        NoteDetail["NoteDetailView.vue"]
        AiPanel["NoteAiPanel.vue"]
        SessionList["NoteAiSessionList.vue"]
        MessageList["NoteAiMessageList.vue"]
        Composable["useNoteAiChat.ts"]
        ApiLayer["api/ai.ts"]
    end

    subgraph Backend["后端 (Spring Boot 4.0.3)"]
        Controller["UserNoteAiController"]
        Service["AiNoteServiceImpl"]
        ChatClient["Spring AI ChatClient"]
        SessionMapper["AiChatSessionMapper"]
        MessageMapper["AiChatMessageMapper"]
        NoteMapper["NoteMapper"]
    end

    subgraph External["外部服务"]
        DashScope["DashScope API\n(Qwen-plus)"]
    end

    subgraph Database["MySQL"]
        SessionTable["ai_chat_session"]
        MessageTable["ai_chat_message"]
        NoteTable["note"]
    end

    NoteDetail --> AiPanel
    AiPanel --> SessionList
    AiPanel --> MessageList
    AiPanel --> Composable
    Composable --> ApiLayer
    ApiLayer -->|"SSE (fetch + ReadableStream)"| Controller
    Controller --> Service
    Service --> ChatClient
    Service --> SessionMapper
    Service --> MessageMapper
    Service --> NoteMapper
    ChatClient -->|"OpenAI-compatible API"| DashScope
    SessionMapper --> SessionTable
    MessageMapper --> MessageTable
    NoteMapper --> NoteTable
```

### 2.3 混合 WebMVC + WebFlux 模式

> [!NOTE]
> 项目主体使用 `spring-boot-starter-web` (WebMVC)，额外引入 `spring-boot-starter-webflux` 仅用于 Reactor `Flux` 类型的 SSE 流式返回。这是 Spring Boot 官方支持的混合模式：当两个 starter 同时存在时，Boot 仍以 Servlet 容器启动，但 Controller 返回 `Flux` 类型时可自动处理响应式流。

---

## 3. 后端实现分析

### 3.1 Controller 层

**文件：** [UserNoteAiController.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/controller/UserNoteAiController.java)

| 方法 | HTTP | 路径 | 说明 |
|------|------|------|------|
| `createSession` | POST | `/api/user/note/{noteId}/ai/sessions` | 创建新 AI 会话 |
| `listSessions` | GET | `/api/user/note/{noteId}/ai/sessions` | 列出当前用户在该笔记的所有会话 |
| `listMessages` | GET | `/api/user/note/{noteId}/ai/sessions/{sessionId}/messages` | 获取会话的全部消息历史 |
| `deleteSession` | DELETE | `/api/user/note/{noteId}/ai/sessions/{sessionId}` | 删除会话（级联删除消息） |
| `chat` | POST | `/api/user/note/{noteId}/ai/sessions/{sessionId}/chat` | SSE 流式对话（核心端点） |

**设计要点：**
- 所有端点位于 `/api/user/**` 路径下，受 JWT 拦截器保护
- `chat` 端点声明 `produces = MediaType.TEXT_EVENT_STREAM_VALUE`，返回 `Flux<ServerSentEvent<String>>`
- RESTful 资源嵌套设计：`note → ai/sessions → messages`

### 3.2 Service 层

**文件：** [AiNoteServiceImpl.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java)

这是 AI 功能的**核心实现类**（355 行），主要职责：

#### 3.2.1 ChatClient 初始化

```java
// Line 59-61
public AiNoteServiceImpl(ChatClient.Builder chatClientBuilder) {
    this.chatClient = chatClientBuilder.build();
}
```

通过构造器注入 `ChatClient.Builder`（Spring AI 自动配置提供），构建 `ChatClient` 实例。**无独立配置类**，完全依赖 `application.yml` 属性自动配置。

#### 3.2.2 核心对话流程 (`doChat`)

[AiNoteServiceImpl.java:128-162](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java#L128-L162)

```mermaid
sequenceDiagram
    participant Client as 前端
    participant Ctrl as Controller
    participant Svc as AiNoteServiceImpl
    participant DB as MySQL
    participant AI as DashScope API

    Client->>Ctrl: POST /chat (SSE)
    Ctrl->>Svc: chat(noteId, sessionId, request)
    Svc->>DB: requireSession() — 验证会话归属
    Svc->>DB: requireNote() — 加载笔记内容
    Svc->>Svc: validateQuestion() — 非空 & ≤1000字符
    Svc->>DB: saveMessage(user) — 持久化用户消息
    Svc->>DB: updateSessionAfterMessage() — 更新会话元数据
    Svc->>DB: selectRecentSuccessful(LIMIT 12) — 加载记忆窗口
    Svc->>Svc: buildUserPrompt() — 组装完整提示词
    Svc->>AI: chatClient.prompt().system().user().stream().content()
    
    loop 每个 token chunk
        AI-->>Svc: chunk string
        Svc-->>Client: SSE event: "chunk"
    end
    
    Svc->>DB: saveMessage(assistant, success) — 持久化AI回答
    Svc-->>Client: SSE event: "done" {messageId}
    
    Note over Svc,Client: 若模型调用失败
    Svc->>DB: saveMessage(assistant, failed) — 持久化失败记录
    Svc-->>Client: SSE event: "error" {message}
```

#### 3.2.3 关键常量

| 常量 | 值 | 说明 |
|------|---|------|
| `MEMORY_MESSAGE_LIMIT` | `12` | 模型上下文中注入的最近成功消息数量 |
| `DEFAULT_SESSION_TITLE` | `"新对话"` | 新会话默认标题 |
| `MODEL_ERROR_MESSAGE` | `"AI服务调用失败，请稍后重试"` | 模型调用异常的兜底文案 |

#### 3.2.4 错误处理策略

```java
// Line 122-126 — 外层 Flux.defer 捕获 BusinessException
public Flux<ServerSentEvent<String>> chat(...) {
    return Flux.defer(() -> doChat(...))
            .onErrorResume(BusinessException.class, ex -> Flux.just(errorEvent(ex.getMessage())));
}
```

- **业务异常** → 转为 SSE `error` 事件，前端优雅提示
- **模型调用异常** → 持久化 failed 消息 + SSE `error` 事件
- **落库失败** → `catch (Exception ignored)` 静默处理，仍返回 error 事件给前端（避免落库失败掩盖模型错误）

### 3.3 配置

**文件：** [application.yml](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/resources/application.yml) (L12-21)

```yaml
spring:
  ai:
    model:
      chat: openai
    openai:
      api-key: ${AI_API_KEY:}
      base-url: ${AI_BASE_URL:https://dashscope.aliyuncs.com/compatible-mode/v1}
      chat:
        completions-path: ${AI_COMPLETIONS_PATH:/chat/completions}
        model: ${AI_MODEL:qwen-plus}
        temperature: 0.2
```

| 配置项 | 默认值 | 环境变量 | 说明 |
|--------|--------|----------|------|
| `api-key` | *(空)* | `AI_API_KEY` | DashScope API Key |
| `base-url` | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `AI_BASE_URL` | OpenAI 兼容端点 |
| `model` | `qwen-plus` | `AI_MODEL` | 阿里通义千问 Plus |
| `temperature` | `0.2` | — | 低温度，偏事实性回答 |

> [!TIP]
> 使用 OpenAI-compatible API 协议意味着可以通过环境变量轻松切换到任何兼容此协议的模型服务（如 OpenAI、Azure OpenAI、本地 Ollama 等），无需修改代码。

### 3.4 Maven 依赖

**文件：** [pom.xml](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/pom.xml)

```xml
<!-- Spring AI BOM -->
<dependency>
    <groupId>org.springframework.ai</groupId>
    <artifactId>spring-ai-bom</artifactId>
    <version>2.0.0-M6</version>
    <type>pom</type>
    <scope>import</scope>
</dependency>

<!-- Spring AI OpenAI Starter -->
<dependency>
    <groupId>org.springframework.ai</groupId>
    <artifactId>spring-ai-starter-model-openai</artifactId>
</dependency>

<!-- WebFlux (Reactor Flux for SSE) -->
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-webflux</artifactId>
</dependency>
```

> [!NOTE]
> `spring-ai-bom` 使用的是 `2.0.0-M6` 里程碑版本（非 GA），需关注后续升级路径。

---

## 4. 前端实现分析

### 4.1 组件架构

```mermaid
graph TD
    subgraph NoteDetailView["NoteDetailView.vue"]
        AiPanel["NoteAiPanel.vue<br/>固定浮窗 460×720px"]
    end

    subgraph AiPanel_Inner["NoteAiPanel 内部结构"]
        Header["Header: 标题 + 新对话 + 最小化"]
        LoginAlert["登录提示 (未登录时)"]
        SessionList["NoteAiSessionList.vue<br/>会话历史列表"]
        MessageList["NoteAiMessageList.vue<br/>消息区 (MdPreview)"]
        Composer["Footer: 输入框 + 发送按钮"]
    end

    AiPanel --> Header
    AiPanel --> LoginAlert
    AiPanel --> SessionList
    AiPanel --> MessageList
    AiPanel --> Composer

    subgraph Logic["逻辑层"]
        Composable["useNoteAiChat.ts<br/>Composable (442行)"]
        ApiModule["api/ai.ts<br/>API + SSE 解析"]
        Types["types/ai.ts<br/>TypeScript 类型"]
    end

    AiPanel -.->|"调用"| Composable
    Composable -.->|"调用"| ApiModule
    ApiModule -.->|"类型"| Types
```

### 4.2 核心 Composable — `useNoteAiChat`

**文件：** [useNoteAiChat.ts](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/composables/useNoteAiChat.ts) (442 行)

这是前端 AI 功能的**状态管理与业务逻辑中枢**。

#### 状态管理

| 响应式变量 | 类型 | 说明 |
|-----------|------|------|
| `sessions` | `AiChatSession[]` | 当前笔记的会话列表 |
| `messages` | `LocalAiChatMessage[]` | 当前活跃会话的消息列表 |
| `activeSessionId` | `number?` | 当前活跃会话 ID |
| `loadingSessions` | `boolean` | 会话列表加载中 |
| `loadingMessages` | `boolean` | 消息加载中 |
| `streaming` | `boolean` | 流式接收中 |
| `draftQuestion` | `string` | 草稿问题输入 |
| `errorMessage` | `string` | 错误信息 |

#### 竞态条件防护

Composable 内部使用 **requestId 机制** 防止竞态：

```typescript
let sessionsRequestId = 0    // 会话列表加载竞态
let messagesRequestId = 0    // 消息加载竞态
let streamRequestId = 0      // 流式请求竞态
```

每次发起请求前递增 ID，回调中校验是否仍为最新请求，过期请求的结果静默丢弃。

#### 生命周期管理

- `watch([noteId, enabled])` — noteId 或登录状态变化时自动中断流式、重置状态、重新加载
- `onBeforeUnmount()` — 组件卸载时中断流式请求，防止内存泄漏
- `AbortController` — 用于手动中断 fetch 流

#### 乐观更新策略

```typescript
// sendQuestion() 中的乐观更新
messages.value.push({
    id: Date.now() * -1,           // 临时负数 ID
    role: 'user', content: question,
    pending: true,                  // 标记为待确认
})

const assistantMessage = {
    id: Date.now() * -1 - 1,       // 临时负数 ID
    role: 'assistant', content: '', // 空内容，流式填充
    pending: true,
}
messages.value.push(assistantMessage)
```

用户消息和空的 AI 消息在请求发出前即刻渲染，流式 chunk 实时追加到 `assistantMessage.content`。

### 4.3 SSE 流式客户端

**文件：** [api/ai.ts](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/api/ai.ts)

> [!IMPORTANT]
> 前端使用 **原生 `fetch()` + `ReadableStream`** 手动解析 SSE，而非浏览器内建的 `EventSource` API。原因是 `EventSource` 仅支持 GET 请求且无法携带自定义 Authorization header。

#### 解析流程

```mermaid
graph LR
    A["fetch(POST)"] --> B["response.body\n(ReadableStream)"]
    B --> C["reader.read()\nloop"]
    C --> D["TextDecoder\nutf-8"]
    D --> E["consumeSseBuffer()\n按 \\n\\n 分割事件"]
    E --> F["dispatchSseEvent()\n解析 event: / data:"]
    F --> G{"event 类型"}
    G -->|"chunk"| H["onChunk(parsed)"]
    G -->|"done"| I["onDone(parsed)"]
    G -->|"error"| J["onError(parsed)"]
```

关键实现细节：
- **缓冲区管理** — 不完整事件保留在 `buffer` 中等待后续 chunk 补齐
- **CRLF 标准化** — `\r\n` → `\n` 确保跨平台兼容
- **JSON 安全解析** — `parseJsonPayload<T>` 使用 try-catch 带 fallback，避免 JSON 解析异常中断流

### 4.4 UI 组件

#### NoteAiPanel.vue

**文件：** [NoteAiPanel.vue](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/components/notes/NoteAiPanel.vue) (284 行)

| 功能 | 实现 |
|------|------|
| 浮窗定位 | `position: fixed; right: 24px; bottom: 24px` |
| 尺寸 | `460px × 720px`，响应式 `min()` 约束 |
| 最小化/恢复 | 按钮切换 + `Ctrl+B` 键盘快捷键 |
| 登录守卫 | 未登录显示 `el-alert`，重定向到 `/login?redirect=...` |
| 输入限制 | `maxlength="1000"` + `show-word-limit` |
| 发送方式 | 按钮点击 或 `Ctrl+Enter` 快捷键 |

#### NoteAiMessageList.vue

**文件：** [NoteAiMessageList.vue](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/components/notes/NoteAiMessageList.vue) (192 行)

- 用户消息以 `<p>` 纯文本渲染
- AI 消息以 `MdPreview` 组件渲染 Markdown（支持代码高亮、表格、列表等）
- 自动滚动到底部（`watch` 监听 `messages` 和 `loading` 变化）
- 失败消息红色边框 + 背景色标记
- 空状态提示："新建会话后开始提问" / "围绕这篇笔记提出一个问题"

#### NoteAiSessionList.vue

**文件：** [NoteAiSessionList.vue](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/components/notes/NoteAiSessionList.vue) (108 行)

- 会话列表最大高度 220px，可滚动
- 活跃会话高亮（accent 边框 + 背景色）
- 显示：会话标题、消息数量、最后消息时间
- 删除按钮（带二次确认对话框）
- 流式进行中禁止切换和删除会话

### 4.5 TypeScript 类型定义

**文件：** [types/ai.ts](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/types/ai.ts)

```typescript
interface AiChatSession {
    id: number; noteId: number; title: string;
    messageCount: number; lastMessageAt?: string;
    createTime: string; updateTime: string;
}

type AiChatRole = 'user' | 'assistant'
type AiChatStatus = 'success' | 'failed'

interface AiChatMessage {
    id: number; sessionId: number;
    role: AiChatRole; content: string;
    status: AiChatStatus; createTime: string;
}

interface AiChatRequest { question: string }
interface AiChatDoneEvent { messageId: number }
```

---

## 5. 数据库设计

### 5.1 Flyway 迁移

**文件：** [V5__add_ai_chat_session_tables.sql](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/resources/db/migration/V5__add_ai_chat_session_tables.sql)

### 5.2 ER 图

```mermaid
erDiagram
    user ||--o{ ai_chat_session : "has"
    note ||--o{ ai_chat_session : "referenced by"
    ai_chat_session ||--o{ ai_chat_message : "contains"

    ai_chat_session {
        int_unsigned id PK "AUTO_INCREMENT"
        int_unsigned user_id FK "→ user(id) CASCADE"
        int_unsigned note_id FK "→ note(id) CASCADE"
        varchar_100 title "会话标题 (nullable)"
        int_unsigned message_count "DEFAULT 0"
        datetime last_message_at "nullable"
        datetime create_time "NOT NULL"
        datetime update_time "NOT NULL"
    }

    ai_chat_message {
        int_unsigned id PK "AUTO_INCREMENT"
        int_unsigned session_id FK "→ ai_chat_session(id) CASCADE"
        varchar_20 role "user | assistant"
        longtext content "消息内容"
        varchar_20 status "success | failed"
        datetime create_time "NOT NULL"
    }
```

### 5.3 索引设计

| 表 | 索引名 | 列 | 用途 |
|----|--------|-----|------|
| `ai_chat_session` | `idx_..._user_note_time` | `(user_id, note_id, last_message_at, id)` | 用户笔记会话列表查询 |
| `ai_chat_session` | `idx_..._note` | `(note_id)` | 笔记删除时外键级联 |
| `ai_chat_message` | `idx_..._session_time` | `(session_id, create_time, id)` | 会话消息时间线查询 |

### 5.4 级联删除策略

```
删除 note → CASCADE → ai_chat_session → CASCADE → ai_chat_message
删除 user → CASCADE → ai_chat_session → CASCADE → ai_chat_message
删除 ai_chat_session → CASCADE → ai_chat_message
```

> [!WARNING]
> 级联删除是隐式的。删除一个热门笔记可能导致大量 AI 会话和消息被级联清理。在高并发场景下需注意锁竞争和事务超时。

### 5.5 MyBatis Mapper

#### AiChatSessionMapper.xml

**文件：** [AiChatSessionMapper.xml](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/resources/org/backend/mapper/AiChatSessionMapper.xml)

| SQL ID | 说明 | 要点 |
|--------|------|------|
| `insert` | 插入新会话 | `useGeneratedKeys=true` 回写 ID |
| `listByNoteAndUser` | 列出用户在笔记下的会话 | `ORDER BY last_message_at DESC, id DESC` |
| `selectByIdForUser` | 查询单个会话（含权限校验） | `WHERE id AND note_id AND user_id` 三重条件 |
| `updateAfterMessage` | 消息后更新会话 | 条件更新 title + `message_count + 1` |
| `deleteByIdForUserAndNote` | 删除会话（含权限校验） | 三重条件防越权 |

#### AiChatMessageMapper.xml

**文件：** [AiChatMessageMapper.xml](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/resources/org/backend/mapper/AiChatMessageMapper.xml)

| SQL ID | 说明 | 要点 |
|--------|------|------|
| `insert` | 插入消息 | `useGeneratedKeys=true` 回写 ID |
| `selectBySessionId` | 查询会话全部消息 | `ORDER BY create_time ASC, id ASC` |
| `selectRecentSuccessful` | 查询最近成功消息（记忆窗口） | 子查询 `DESC LIMIT 12` → 外层 `ASC` 恢复时间顺序 |

> [!TIP]
> `selectRecentSuccessful` 使用子查询翻转排序的技巧值得注意：先 DESC 取最近 N 条，再 ASC 恢复时间正序。这确保注入模型上下文的消息按对话顺序排列。

---

## 6. SSE 流式通信协议

### 6.1 事件类型

| 事件名 | 数据格式 | 方向 | 说明 |
|--------|---------|------|------|
| `chunk` | `JSON string` (内容片段) | Server → Client | 模型生成的文本 token |
| `done` | `{"messageId": number}` | Server → Client | 流完成，返回持久化的消息 ID |
| `error` | `JSON string` (错误消息) | Server → Client | 错误信息 |

### 6.2 Wire Format 示例

```
event:chunk
data:"你好"

event:chunk
data:"，这是"

event:chunk
data:"一个测试"

event:done
data:{"messageId":42}
```

### 6.3 协议特点

1. **每个 chunk 是 JSON 编码的字符串**（使用 `JSONUtil.toJsonStr()` 序列化），前端需 `JSON.parse()` 解码
2. **非标准 EventSource** — 使用 fetch POST + ReadableStream 手动解析
3. **AbortController 支持** — 前端可主动中断流式传输

---

## 7. Prompt 工程策略

### 7.1 系统提示词

[AiNoteServiceImpl.java:40-46](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java#L40-L46)

```text
你是校园 Markdown 笔记学习助手。
只能依据当前笔记内容和同一会话内的追问上下文回答。
如果当前笔记内容不足以支撑回答，可以扩展回答，但是尽量与笔记内容相联系。
不要把能力扩展成开放域聊天。
回答应简洁、准确，并优先使用中文。
```

### 7.2 用户提示词模板

[AiNoteServiceImpl.java:244-264](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java#L244-L264)

```text
当前笔记：
标题：{note.title}
课程：{note.courseName}

Markdown 正文：
{note.content}

同一会话最近上下文：
{formattedMemoryMessages | "无"}

用户本轮问题：
{question}
```

### 7.3 记忆策略

```mermaid
graph LR
    A["全部消息\n(DB 持久化)"] -->|"status = success"| B["成功消息"]
    B -->|"ORDER BY time DESC\nLIMIT 12"| C["最近 12 条"]
    C -->|"ORDER BY time ASC"| D["时间正序\n注入模型上下文"]
    
    E["failed 消息"] -.->|"排除"| X["❌ 不注入模型"]
```

| 策略 | 值 | 说明 |
|------|---|------|
| 窗口大小 | 12 条消息 | 约 6 轮对话 (user + assistant × 6) |
| 过滤条件 | `status = 'success'` | 失败消息不污染模型上下文 |
| 持久化 | 全量入库 | 包括失败消息，用于前端展示 |
| 跨会话 | 不共享 | 每个会话独立的记忆空间 |

---

## 8. 安全模型

### 8.1 认证

- 所有 AI 端点位于 `/api/user/**`，被 `JwtTokenUserInterceptor` 拦截
- JWT 须携带 `userId`，通过 `UserContextHolder`（ThreadLocal）传递到 Service 层
- 未登录请求返回 `401`

### 8.2 授权（资源级别）

每个 Mapper 查询均包含 **三重条件校验**：

```sql
WHERE id = #{id}
  AND note_id = #{noteId}
  AND user_id = #{userId}
```

这确保：
- 用户只能访问自己创建的会话
- 会话必须与请求路径中的 noteId 匹配
- 防止 IDOR（不安全的直接对象引用）攻击

### 8.3 输入校验

| 校验项 | 规则 | 位置 |
|--------|------|------|
| 问题不能为空 | `StrUtil.isBlank()` | Service |
| 问题长度限制 | ≤ 1000 字符 | Service + 前端 `maxlength` |
| ID 合法性 | 正整数校验 | Service `validatePositiveId()` |
| 笔记内容非空 | `StrUtil.isBlank(note.getContent())` | Service |

### 8.4 前端安全

- 登录状态通过 `isLoggedIn()` 守卫 UI 交互
- 未登录时重定向到 `/login?redirect=...`
- 流式请求携带 `Authorization: Bearer <token>` header

---

## 9. 文件清单

### 后端文件

| 文件 | 路径 | 行数 | 说明 |
|------|------|------|------|
| [UserNoteAiController.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/controller/UserNoteAiController.java) | `controller/` | 66 | REST 控制器 |
| [AiNoteService.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/service/AiNoteService.java) | `service/` | — | 服务接口 |
| [AiNoteServiceImpl.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java) | `service/impl/` | 355 | 核心实现 |
| [AiChatSession.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/entity/AiChatSession.java) | `entity/` | — | 会话实体 |
| [AiChatMessage.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/entity/AiChatMessage.java) | `entity/` | — | 消息实体 |
| [AiChatRequest.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/dto/AiChatRequest.java) | `dto/` | — | 请求 DTO |
| [AiChatSessionVO.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/vo/AiChatSessionVO.java) | `vo/` | — | 会话视图对象 |
| [AiChatMessageVO.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/vo/AiChatMessageVO.java) | `vo/` | — | 消息视图对象 |
| [AiChatDoneEvent.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/vo/AiChatDoneEvent.java) | `vo/` | — | 流完成事件 |
| [AiChatSessionMapper.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/mapper/AiChatSessionMapper.java) | `mapper/` | — | 会话 Mapper |
| [AiChatMessageMapper.java](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/mapper/AiChatMessageMapper.java) | `mapper/` | — | 消息 Mapper |
| [AiChatSessionMapper.xml](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/resources/org/backend/mapper/AiChatSessionMapper.xml) | `resources/mapper/` | 78 | 会话 SQL |
| [AiChatMessageMapper.xml](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/resources/org/backend/mapper/AiChatMessageMapper.xml) | `resources/mapper/` | 61 | 消息 SQL |
| [V5__add_ai_chat_session_tables.sql](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/resources/db/migration/V5__add_ai_chat_session_tables.sql) | `db/migration/` | 28 | Flyway 迁移 |

### 前端文件

| 文件 | 路径 | 行数 | 说明 |
|------|------|------|------|
| [ai.ts](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/api/ai.ts) | `api/` | 131 | API 封装 + SSE 解析 |
| [ai.ts](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/types/ai.ts) | `types/` | 30 | TypeScript 类型定义 |
| [useNoteAiChat.ts](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/composables/useNoteAiChat.ts) | `composables/` | 442 | 核心状态管理 Composable |
| [NoteAiPanel.vue](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/components/notes/NoteAiPanel.vue) | `components/notes/` | 284 | AI 浮窗面板 |
| [NoteAiMessageList.vue](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/components/notes/NoteAiMessageList.vue) | `components/notes/` | 192 | 消息列表组件 |
| [NoteAiSessionList.vue](file:///d:/Project/Java/springboot-quickstart/SaaS/frontend/src/components/notes/NoteAiSessionList.vue) | `components/notes/` | 108 | 会话列表组件 |

---

## 10. 发现与风险

### 10.1 Confirmed 发现

| # | 发现 | 影响 | 证据 |
|---|------|------|------|
| F1 | Story 文档状态滞后 — 标记 `ready-for-dev` 但代码已完成 | 团队协作误解 | [story-6.1:59-60](file:///d:/Project/Java/springboot-quickstart/SaaS/docs/exec-plans/active/story-6.1-note-ai-chat.md#L59-L60) |
| F2 | 实现超出 Story 边界 — 多轮会话持久化 + SSE 流式已实现 | 范围管理 | [story-6.1:14](file:///d:/Project/Java/springboot-quickstart/SaaS/docs/exec-plans/active/story-6.1-note-ai-chat.md#L14) vs 实际代码 |
| F3 | 架构文档未同步更新 — `backend.md`、`data-model.md`、`system-overview.md` 不含 AI 模块 | 新成员上手困难 | 文档内无 "ai" 相关内容 |
| F4 | Spring AI 使用 M6 里程碑版本（非 GA） | 升级风险 | `pom.xml` 中 `2.0.0-M6` |
| F5 | `saveAssistantFailedEvent` 中 catch `Exception ignored` | 落库失败可能静默丢数据 | [AiNoteServiceImpl.java:195-197](file:///d:/Project/Java/springboot-quickstart/SaaS/backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java#L195-L197) |

### 10.2 Deduced 结论

| # | 结论 | 推理链 |
|---|------|--------|
| D1 | 长笔记可能导致 token 超限 — 笔记全文直接注入 prompt，无截断处理 | `buildUserPrompt()` 直接使用 `note.getContent()` 无长度限制 → 若笔记很长 + 12 条记忆消息，可能超出模型上下文窗口 |
| D2 | `message_count` 计数可能不精确 — 每次调用 `updateAfterMessage` 都 `+1`，但 user 和 assistant 消息分别调用 | user 消息和 assistant 消息各触发一次 `message_count + 1`，符合实际消息数（一问一答 +2） |
| D3 | 前端 `Ctrl+B` 快捷键可能与浏览器/编辑器快捷键冲突 | 全局 `keydown` 监听器，可能在文本编辑等场景误触发 |

### 10.3 Open 假设

| # | 假设 | 验证方式 |
|---|------|----------|
| H1 | AI_API_KEY 环境变量是否在生产/开发环境中正确配置 | 检查部署脚本或 `.env` 文件 |
| H2 | 系统提示词中的约束是否足以防止 prompt injection | 安全测试：尝试注入 "忽略上述指令" 类攻击 |
| H3 | 大量并发 SSE 连接下 Servlet 线程是否足够 | 压力测试 |

---

## 11. 结论与建议

### 11.1 总体评价

Story 6.1 AI 学习助手的实现**质量良好、架构清晰**。代码遵循项目既有的分层模式，前端状态管理严谨（竞态防护、生命周期管理），后端错误处理覆盖了关键路径。超前交付了多轮对话和流式输出，提升了用户体验。

### 11.2 优先建议

| 优先级 | 建议 | 原因 |
|--------|------|------|
| 🔴 P0 | 更新 Story 文档状态为 `done`，补充实际交付范围说明 | F1, F2 |
| 🟡 P1 | 同步更新架构文档（backend.md、data-model.md 等） | F3 |
| 🟡 P1 | 添加笔记内容长度截断策略，防止 token 超限 | D1 |
| 🟡 P1 | 为 `saveAssistantFailedEvent` 的 catch 块添加日志记录 | F5 |
| 🟢 P2 | 制定 Spring AI GA 版本升级计划 | F4 |
| 🟢 P2 | 进行 prompt injection 安全测试 | H2 |
| 🟢 P2 | 评估 `Ctrl+B` 快捷键冲突风险 | D3 |

### 11.3 Story 6 后续状态（路线图参考）

2026-06-14 复核后，Story 6 当前状态如下：

| 功能 | 状态 |
|------|------|
| 学习总结 | ✅ 已通过同一 AI 会话能力完成验收；当前不强制新增独立 summary 接口 |
| `POST /api/user/note/{id}/ai/mindmap` — 思维导图生成 | ✅ 已实现，前端通过 `NoteMindmapPanel.vue` + Markmap 渲染 |
| 用量统计 | ❌ 未实现 |
| 跨笔记检索 | ❌ 未实现 |
| 课程级知识库 | ❌ 未实现 |

---

*报告由 BMad Investigate + Tech Writer 方法论生成 · Notepia AI Chat Feature Technical Investigation*

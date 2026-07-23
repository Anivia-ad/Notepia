# Story 6.3 笔记思维导图渲染技术报告

## 用户视角实现流程概述

学生在笔记详情页打开 AI 学习助手浮窗，从「AI 对话」切到「思维导图」Tab，第一次进入会看到「点击右上角按钮，让 AI 基于当前笔记生成思维导图」的占位文案。点击「生成思维导图」按钮后进入 loading，AI 同步返回一段 Markmap 风格的层级 Markdown 大纲，前端用 Markmap.js 把它渲染成可缩放、可折叠的 SVG 思维导图。再次进入同一笔记时，`localStorage` 缓存让上次结果直接显示出来，按钮文案变成「重新生成」，方便复习。生成失败、笔记内容为空、模型返回不达标等异常场景在面板内以 `el-alert` 文案展示。

## 后端结构

- `backend/src/main/java/org/backend/controller/UserNoteAiController.java` 中 `POST /api/user/note/{noteId}/ai/mindmap` 调用 `AiNoteService.generateMindmap(noteId)` 同步生成思维导图，返回 `Result<MindmapResponse>`，响应体里只有一个字段 `markdown`。
- 思维导图接口选择同步生成而非 SSE：渲染依赖完整 Markdown 才能跑 Markmap.js 的 `transformer.transform`，逐字推流没有意义。
- `backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java` 的 `generateMindmap()` 是核心实现：
  1. 调用 `requireCurrentUserId` / `requireNote` 确认登录用户和笔记存在；笔记 `content` 为空时直接抛 `BusinessException("当前笔记内容为空，无法使用AI学习助手")`。
  2. 当 Markdown 长度超过 `MINDMAP_NOTE_CONTENT_SOFT_LIMIT = 10000` 字符时，进入 `truncateMarkdownForPrompt` 做结构感知截断：先按 hard limit `12000` 兜底切一刀，再向前 `1500` 字符的 lookback 窗口内回退到最近的「段落空行 → 行边界」边界，最后用 `countOccurrences` 检查 ``` 围栏是否对称，奇数则补一个闭合，避免把模型 prompt 卡在未闭合代码块。
  3. 把笔记标题、所属课程、（可能截断后的）正文塞进 `MINDMAP_USER_PROMPT_TEMPLATE`，再叠上一段「笔记过长，已截断尾部内容」的 suffix 提示。
  4. 调用 `chatClient.prompt().system(MINDMAP_SYSTEM_PROMPT).user(userPrompt).call().content()` 同步拿模型输出；任何异常包成 `BusinessException("思维导图生成失败，请稍后重试", e)`，并在日志里保留 cause（`log.warn(... noteId, e)`）。
  5. `sanitizeMindmapMarkdown` 剥掉 ```` ```markdown ... ``` ```` 单行 / 多行围栏并 trim；空输出或长度不足 `MIN_MINDMAP_LENGTH = 4` 时抛 `BusinessException("当前笔记内容不足以生成思维导图")`。
  6. 如果模型没遵守「以 `# ` 开头」的契约，会兜底前置一行 `# 笔记大纲`，确保 Markmap 不会渲染空白。
- `MINDMAP_SYSTEM_PROMPT` 把契约写得很死：只输出层级 Markdown、首行 `# ` 根节点、最多四层标题、不准编造、不准输出表格 / HTML / 图片 / 链接。这一段是同步生成稳定性的关键。
- 没有 `AiMindmapMapper` / `AiMindmapServiceImpl`：思维导图是无状态生成，复用 `NoteMapper.selectById` 读笔记内容即可。

## 前端结构

- `frontend/src/components/notes/NoteAiPanel.vue` 用 `el-tabs` 把「AI 对话」与「思维导图」切成两个子面板，状态彼此独立；切 Tab 不会影响 chat 流。
- `frontend/src/components/notes/NoteMindmapPanel.vue` 是思维导图面板：
  - 顶部工具条放说明文案与「生成 / 重新生成」按钮，按钮文案由 `useNoteMindmap` 的 `isLoading` / `hasResult` 派生。
  - 渲染区按 `status` 分四态：`idle`（空提示）、`loading`（旋转图标）、`success`（显示 SVG）、`failed`（`el-alert` 错误）。
  - `Transformer().transform(markdown)` 把模型返回的 Markdown 转成 Markmap 节点树，再调 `Markmap.create(svgRef, undefined, root)` 创建实例并 `await markmapInstance.fit()` 适应容器；后续重新生成只调 `setData` 复用实例。
  - `renderSeq` 单调递增 + `currentSeq !== renderSeq` 判定，处理「快速切笔记 / 快速重新生成」时的脏渲染竞态；`disposeMarkmap` 在 `onBeforeUnmount` 与 `noteId` 切换时销毁实例并清理 `ResizeObserver`。
  - `transformer.transform` 抛错走 `markRenderError` 写错误并清掉 localStorage 缓存，避免坏数据卡住下一次进入。
- `frontend/src/composables/useNoteMindmap.ts` 暴露 `state.{status, markdown, errorMessage, isLoading, hasResult}` 与 `actions.{generate, markRenderError}`：
  - `generate()` 内部维护 `requestSeq` 防并发抢答，调用 `requestNoteMindmap(noteId)` 拿到 `MindmapResponse`，成功后写 `markdown` 并 `saveCachedMarkdown(noteId, markdown)` 落 localStorage（key = `notepia:mindmap:{noteId}`，含版本号 `v=1`）。
  - 切换 `noteId` 或 `enabled` 时会先 `loadCachedMarkdown` 命中缓存就直接置 `success`，未命中则 `resetState`。
  - 异常分支统一走 `extractErrorMessage(error)`（Story 7.3 抽出的公共函数），把 axios 5xx / 网络错误 / 超时映射成中文文案。
- `frontend/src/api/ai.ts` 里 `requestNoteMindmap(noteId)` 显式传入两个非默认配置：`silentError: true` 让请求层不弹全局 `ElMessage.error`（错误改由面板内 `el-alert` 展示，避免和会话区错误重复）；`timeout: 60000` 覆盖全局 5s 超时，因为 Spring AI 同步生成通常 5～30s。

## 数据库

- 不引入新表、新字段、新索引。思维导图是「读取笔记 → 调模型 → 返回 Markdown」的无状态链路，请求层不写入任何 AI 相关表。
- 写法上只复用 `NoteMapper.selectById(noteId)`，对应 SQL 是 `select ... from note where id = #{id}`（已在 Story 2.x 实现），保证 controller 拿到 `NoteDetailVO.content` 用于组装 prompt。
- 没有命中 `ai_chat_session` / `ai_chat_message`：
  - 不在思维导图请求里建会话或落消息，避免脏数据污染 Story 6.1 的 `selectRecentSuccessful` 短期记忆，进而破坏对话质量。
  - 缓存放在浏览器 localStorage（`notepia:mindmap:{noteId}`，`v` + `markdown` 两字段）；这是「同设备同浏览器复习友好」的轻量缓存，跨设备不共享，由浏览器持久化层负责清理。
- 不缓存到 Redis 或 MySQL 的取舍来自 Story 6.3 的 Story 边界：思维导图是辅助复习视图，并非可分享、可订阅、可后台治理的资产；后台和后端缓存层无需感知它的存在。

## 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` | `/api/user/note/{noteId}/ai/mindmap` | 同步生成思维导图，返回 `Result<MindmapResponse>`，响应体仅含 `markdown` 字段 |

请求体为空（无需任何参数），路径 `noteId` 必传。同步等待时间最长 60s（前端层面的 `axios timeout`），超时由前端 `extractErrorMessage` 翻译为「请求超时」类提示。

## 权限

- 接口落在 `/api/user/note/{noteId}/ai/**`，由 `JwtTokenUserInterceptor` 强制保护；匿名访问返回 `401`。
- `AiNoteServiceImpl.generateMindmap` 不像会话接口那样做三元归属校验：思维导图针对「单篇笔记」生成，任何登录用户对任何可见笔记都可生成，权限边界等同于「读笔记内容」（如笔记不存在 `requireNote` 直接抛业务异常）。
- 不在 controller 层注入额外角色判定；没有 `/api/admin/**` 思维导图变体，后台无监控入口。

## 运行方式

- 后端依赖 Story 6.1 已配置的 Spring AI ChatClient；启动后无新增迁移脚本要求。
- 前端依赖：
  - `markmap-lib`（`Transformer`）和 `markmap-view`（`Markmap`）；版本由 `frontend/package.json` 锁定，使用 `pnpm install` 安装。
  - 笔记详情页路由 `/notes/:id`，用户登录后切到「思维导图」Tab 即可触发。
- 异常排查：
  - 笔记空内容 → 后端 401/200 中以 `Result.code != 1` 携带「当前笔记内容为空」。
  - 模型超时 → 前端 60s 内未拿到响应，`useNoteMindmap` 走 `failed` 分支并清缓存。
  - 围栏奇异输出 → 后端 `sanitizeMindmapMarkdown` 已剥掉 ``` 围栏，但若模型仍返回非 Markdown，前端 `transformer.transform` 抛错会走 `markRenderError`。

## 简化时序图

```mermaid
sequenceDiagram
    actor User as 学生
    participant Tabs as NoteAiPanel(Tab=mindmap)
    participant Panel as NoteMindmapPanel
    participant Composable as useNoteMindmap
    participant Cache as localStorage
    participant AiApi as ai.ts
    participant Request as request.ts(axios)
    participant Interceptor as JwtTokenUserInterceptor
    participant Controller as UserNoteAiController
    participant Service as AiNoteServiceImpl
    participant NoteMapper as NoteMapper
    participant DB as MySQL
    participant ChatClient as Spring AI ChatClient
    participant Markmap as Markmap.js

    User->>Tabs: 切到「思维导图」Tab
    activate Tabs
    Tabs->>Panel: 挂载 NoteMindmapPanel
    activate Panel
    Panel->>Composable: useNoteMindmap(noteId, enabled)
    activate Composable
    Composable->>Cache: loadCachedMarkdown(noteId)
    activate Cache
    Cache-->>Composable: 命中或 null
    deactivate Cache
    alt localStorage 命中
        Composable-->>Panel: status=success, markdown=cache
        Panel->>Markmap: transformer.transform + Markmap.create
        activate Markmap
        Markmap-->>Panel: SVG 渲染
        deactivate Markmap
    else 缓存未命中
        Composable-->>Panel: status=idle (占位提示)
    end
    deactivate Composable
    deactivate Panel
    deactivate Tabs

    User->>Panel: 点击「生成思维导图」
    activate Panel
    Panel->>Composable: generate()
    activate Composable
    Composable->>AiApi: requestNoteMindmap(noteId)
    activate AiApi
    AiApi->>Request: POST /user/note/{}/ai/mindmap (silentError, timeout 60s)
    activate Request
    Request->>Interceptor: 携带 user Bearer Token
    activate Interceptor
    Interceptor->>Interceptor: 校验 user JWT
    Interceptor->>Controller: 放行
    activate Controller
    Controller->>Service: generateMindmap(noteId)
    activate Service
    Service->>NoteMapper: selectById(noteId)
    NoteMapper->>DB: select ... from note where id = ?
    activate DB
    DB-->>NoteMapper: NoteDetailVO
    deactivate DB
    NoteMapper-->>Service: 笔记内容
    Note over Service: 内容为空 → 抛<br/>「笔记内容为空」业务异常
    alt content.length() > 10000
        Service->>Service: truncateMarkdownForPrompt<br/>(段落 / 行边界 + ``` 对称兜底)
    end
    Service->>ChatClient: prompt().system(MINDMAP_SYSTEM_PROMPT).user(prompt).call().content()
    activate ChatClient
    ChatClient-->>Service: 模型 Markdown 输出
    deactivate ChatClient
    Service->>Service: sanitizeMindmapMarkdown<br/>(剥 ``` 围栏 + trim)
    Note over Service: 长度 < 4 → 抛<br/>「内容不足以生成思维导图」<br/>首行非「# 」→ 前置「# 笔记大纲」
    Service-->>Controller: MindmapResponse(markdown)
    deactivate Service
    Controller-->>Interceptor: Result.success(response)
    deactivate Controller
    Interceptor-->>Request: 响应完成
    deactivate Interceptor
    Request-->>AiApi: response.data
    deactivate Request
    AiApi-->>Composable: { markdown }
    deactivate AiApi
    Composable->>Cache: saveCachedMarkdown(noteId, markdown)
    activate Cache
    Cache-->>Composable: 写入完成
    deactivate Cache
    Composable-->>Panel: status=success
    deactivate Composable
    Panel->>Markmap: transformer.transform(markdown)
    activate Markmap
    Markmap-->>Panel: 节点树 root
    Panel->>Markmap: Markmap.create(svgRef, undefined, root) + fit()
    Markmap-->>Panel: 完成 SVG 渲染
    deactivate Markmap
    Panel-->>User: 思维导图展示
    deactivate Panel
```

## 关键依据

- `backend/src/main/java/org/backend/controller/UserNoteAiController.java`
- `backend/src/main/java/org/backend/service/impl/AiNoteServiceImpl.java`（`generateMindmap` / `truncateMarkdownForPrompt` / `sanitizeMindmapMarkdown` / `MINDMAP_*` 常量）
- `backend/src/main/java/org/backend/vo/MindmapResponse.java`
- `backend/src/main/java/org/backend/mapper/NoteMapper.java`（仅复用 `selectById`）
- `frontend/src/components/notes/NoteAiPanel.vue`（el-tabs 切换 chat / mindmap）
- `frontend/src/components/notes/NoteMindmapPanel.vue`
- `frontend/src/composables/useNoteMindmap.ts`
- `frontend/src/api/ai.ts`（`requestNoteMindmap`）
- `frontend/src/utils/request.ts`（`extractErrorMessage` / `silentError` / `timeout`）
- `docs/exec-plans/completed/story-6.3-note-mindmap.md`
- `docs/references/api-contracts.md`
- `docs/product-specs/ai-chat.md`

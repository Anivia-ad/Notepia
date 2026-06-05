# Epic6 AI 学习助手 PPT 文案

## Epic6 AI 学习助手

Epic 6 采用"笔记详情页浮窗 + 用户拦截器 + AiNoteService 单一入口 + Spring AI ChatClient + 选择性持久化"的结构。前端通过 `/notes/:id` 详情页内的 AI 浮窗承载所有 AI 交互，后台接口统一位于 `/api/user/note/{noteId}/ai/**`。后端使用 JwtTokenUserInterceptor 校验用户 Token 和登录态，Service 层再执行笔记内容读取、会话归属校验、Spring AI 模型调用和消息持久化。

表 6-1 数据库操作功能总览

| Epic | Story | 数据库操作重点 |
| --- | --- | --- |
| Epic6 | Story 6.1 基于笔记内容的 AI 对话 | 创建会话 insert ai_chat_session，列出会话 select by user_id + note_id，三元归属校验 select by id + note_id + user_id，落库用户/assistant 消息 insert ai_chat_message，更新会话计数 update message_count + 1，拉取最近 12 条 success 消息子查询，删除会话 delete ai_chat_session（CASCADE 级联删消息） |
| Epic6 | Story 6.2 学习总结生成 | 无新增数据库操作，复用 Story 6.1 同一会话链路：insert ai_chat_message role=assistant + update ai_chat_session message_count |
| Epic6 | Story 6.3 笔记思维导图渲染 | 仅读取 note 表（select by id 获取 title、courseName、content），不写入任何 AI 相关表，思维导图结果不落库 |

---

## Story 6.1 基于笔记内容的 AI 对话

项目的 AI 对话功能采用了 SSE（Server-Sent Events）流式输出，底层借助 Spring WebFlux的响应式编程模型实现。用户提问后，后端通过 Spring AI 调用大语言模型，模型每生成一个词就通过 SSE
 实时推送给前端，前端逐字渲染出打字机效果，用户不需要等待完整回答生成完毕就能看到内容。技术上，后端接口返回的是 Reactor 的 Flux 流类型，Spring Boot 检测到这个返回值后自动以 SSE 协议处理。

Story 6.1 面向笔记维度的 AI 对话，数据库操作覆盖会话创建、会话列表查询、会话归属校验、消息插入、会话计数更新、短期记忆拉取和会话删除。学生在笔记详情页打开 AI 浮窗后，前端先调用 GET /api/user/note/{noteId}/ai/sessions 加载会话列表。该接口底层使用 AiChatSessionMapper.listByNoteAndUser，从 ai_chat_session 表查询 id、note_id、title、message_count、last_message_at、create_time、update_time。查询条件是 note_id = ? and user_id = ?，排序方式是 last_message_at 倒序和 id 倒序，适合用户优先看到最近活跃的会话。

创建会话时，前端调用 POST /api/user/note/{noteId}/ai/sessions。Service 层先通过 NoteMapper.selectById(noteId) 校验笔记存在且 content 非空，随后执行 insert into ai_chat_session (user_id, note_id, title, message_count, last_message_at, create_time, update_time) values (...)，初始 message_count = 0、last_message_at = NULL、title = '新对话'。

流式问答时，前端调用 POST /api/user/note/{noteId}/ai/sessions/{sessionId}/chat。Service 层先通过 AiChatSessionMapper.selectByIdForUser(sessionId, noteId, userId) 做三元归属校验，确保只能操作本人在本笔记下的会话；随后通过 AiChatMessageMapper.selectRecentSuccessful(sessionId, 12) 拉取最近 12 条 status='success' 的消息作为短期记忆，对应 SQL 用子查询先 order by create_time desc, id desc limit 12 取最近消息，再外层 order by create_time asc, id asc 翻回正序回灌给模型。用户消息落库执行 insert into ai_chat_message (session_id, role, content, status, create_time) values (...)，role='user'、status='success'。每条消息落库后执行 update ai_chat_session set message_count = message_count + 1, last_message_at = ?, update_time = ? where id = ?，XML 用 `<if>` 做 title 可选更新，仅在首次发问且当前 title = '新对话' 时把问题前 30 字截作标题。模型回答结束后，assistant 消息同样 insert 到 ai_chat_message 并再次 update 会话计数。

删除会话时，前端调用 DELETE /api/user/note/{noteId}/ai/sessions/{sessionId}。Service 层执行 delete from ai_chat_session where id = ? and note_id = ? and user_id = ?，三元 where 防止越权删除。由于外键 ON DELETE CASCADE，所属 ai_chat_message 会被 InnoDB 自动级联删除，Service 层不需要显式删消息。

该 Story 的数据库设计重点在于：复合索引 (user_id, note_id, last_message_at, id) 支撑按用户+笔记维度的会话列表主查询；三元归属校验让跨用户、跨笔记的越权操作直接命中空结果；子查询双层排序让短期记忆既能取最近 N 条又能按正序回灌；外键 CASCADE 让会话删除自动清空消息，避免孤儿数据。

---

## Story 6.2 学习总结生成

Story 6.2 面向学习总结生成，不新增独立接口、不新增 Service 方法、不新增数据库表。学生在 AI 浮窗的同一会话里直接输入"请帮我总结这篇笔记的要点"，走的是 Story 6.1 已经落地的 POST /api/user/note/{noteId}/ai/sessions/{sessionId}/chat 流式问答链路。

数据库行为完全等同于一条普通问答：用户消息 insert into ai_chat_message (session_id, role, content, status, create_time) values (...) 其中 role='user'、content='请帮我总结这篇笔记'；模型生成总结后 insert into ai_chat_message (...) 其中 role='assistant'、status='success'、content=总结文本。每条消息落库后同样执行 update ai_chat_session set message_count = message_count + 1, last_message_at = ?, update_time = ? where id = ?。

总结质量的关键不在数据库层，而在 AiNoteServiceImpl.SYSTEM_PROMPT 把模型限定在"校园 Markdown 笔记学习助手"角色，以及 buildUserPrompt 把笔记 Markdown 全文 + 最近 12 条 success 上下文 + 当前问题打包成 user prompt。selectRecentSuccessful 拉取的短期记忆让模型在总结后还能继续追问细节，形成连贯的学习闭环。

该 Story 的数据库设计重点在于：不引入"总结快照表"或"最近一次总结缓存表"，同一笔记任意时刻的最新总结都是该会话最近一条 assistant 成功消息，由 ai_chat_message 自然时序保证；这种复用策略避免了数据冗余和缓存一致性问题。

---

## Story 6.3 笔记思维导图渲染

Story 6.3 面向笔记思维导图生成，数据库操作仅涉及笔记内容读取，不写入任何 AI 相关表。学生在 AI 浮窗切到"思维导图"Tab 后，点击"生成思维导图"按钮，前端调用 POST /api/user/note/{noteId}/ai/mindmap。

该接口底层使用 NoteMapper.selectById(noteId)，从 note 表查询 id、title、content 以及联表获取 courseName。查询条件是 id = ?，对应 SQL 为 select ... from note where id = #{id}。Service 层校验笔记存在且 content 非空后，把笔记标题、课程名和 Markdown 正文组装成 prompt 调用 Spring AI ChatClient 同步生成。

当笔记 content 超过 10000 字符时，进入 truncateMarkdownForPrompt 做结构感知截断：先按 hard limit 12000 切一刀，再向前 1500 字符的 lookback 窗口内回退到最近的段落空行或行边界，最后检查 ``` 围栏是否对称，奇数则补一个闭合。模型返回后经 sanitizeMindmapMarkdown 剥掉 ``` 围栏并 trim，空输出或长度不足 4 时抛业务异常，首行非"# "时前置一行"# 笔记大纲"兜底。

与 Story 6.1 不同，思维导图不在 ai_chat_session 或 ai_chat_message 中落库。生成结果由前端 useNoteMindmap.ts 写入浏览器 localStorage（key = notepia:mindmap:{noteId}，value = {v:1, markdown:"..."}），下次进入同一笔记时优先从缓存复显。这种设计避免了脏数据污染 Story 6.1 的 selectRecentSuccessful 短期记忆，也避免了后台治理面需要感知思维导图的存在。

该 Story 的数据库设计重点在于：思维导图是"读取笔记 → 调模型 → 返回 Markdown"的无状态链路，只复用已有的 NoteMapper.selectById 读笔记内容，不引入新表、新字段、新索引；缓存放在浏览器端而非 Redis 或 MySQL，是对"辅助复习视图不需要后端持久化"这一产品边界的有意识收敛。

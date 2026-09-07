# 使用腾讯云智能体平台实现笔记 AI 总结与思维导图

## Summary
推荐做法：不要把 `note.content` 搬走，也不要让前端直接调用腾讯云。后端仍从 MySQL/Redis 读取当前笔记 Markdown，作为唯一上下文，调用腾讯云智能体对话端 SSE API 生成结果；前端只调用本项目 `/api/user/note/{id}/ai/*` 接口并渲染结果。

腾讯云知识库同步作为后续增强，不作为 MVP 首选。官方文档显示知识库文档导入、解析、学习、发布存在异步流程，适合跨笔记/课程级问答；单篇笔记详情页的即时总结更适合直接把当前 Markdown 传入智能体。

## Key Changes
- 后端新增登录保护接口：
  - `POST /api/user/note/{id}/ai/chat`：请求 `{ question }`，返回 `{ content, sourceUpdateTime }`
  - `POST /api/user/note/{id}/ai/summary`：返回学习总结 Markdown
  - `POST /api/user/note/{id}/ai/mindmap`：返回 Markmap 可渲染 Markdown
- AI 读取笔记时不要复用 `detailWithCache(id)`，避免额外递增浏览量；新增内部读取方法，从 `note:detail:{id}` 或 `NoteMapper.selectById(id)` 取正文。
- 新增 `TencentAgentClient`：
  - 后端保存 `bot_app_key`、SSE URL、超时、最大正文长度等配置。
  - 请求腾讯云时设置 `search_network = "disable"`，避免总结脱离当前笔记。
  - `session_id` 每次请求生成独立 UUID，避免不同用户/笔记上下文串话。
- Redis 新增 AI 结果缓存：
  - `note:ai:summary:{noteId}:{contentHash}`
  - `note:ai:mindmap:{noteId}:{contentHash}`
  - 笔记更新/删除时清理对应 AI 缓存。
  - Chat 不做默认缓存。
- 前端在 `NoteDetailView.vue` 增加 AI 抽屉或侧栏：
  - 提问 tab：输入问题，显示回答。
  - 总结 tab：点击生成/刷新总结。
  - 思维导图 tab：调用 mindmap 接口，用 Markmap.js 渲染，不只展示原始文本。

## Tencent Cloud Notes
- 对话端使用腾讯云智能体开发平台 HTTP SSE API；官方示例包含 `bot_app_key`、`session_id`、`visitor_biz_id`、`content`、`custom_variables`、`search_network` 等字段：[对话端接口文档](https://cloud.tencent.cn/document/product/1759/105561)。
- 平台知识库支持文档导入、标签和 `custom_variables` 限定检索范围，但导入后需要解析/学习/发布才对 API 生效：[知识库文档概述](https://cloud.tencent.cn/document/product/1759/112702)、[知识问答接入流程](https://cloud.tencent.com/document/product/1759/116292)。
- 后续如果做“课程级 AI 问答”或“跨笔记搜索”，再把每篇笔记同步为平台知识库文档，并用标签限制 `courseId`、`noteId`、`userId`。

## Test Plan
- 后端测试：匿名访问 AI 接口返回 `401`；登录用户访问存在笔记返回 AI 内容；不存在笔记返回“笔记不存在”。
- Provider 测试：用 fake `TencentAgentClient` 验证 prompt 只包含当前笔记内容和用户问题。
- 缓存测试：同一 `noteId + contentHash` 的 summary/mindmap 命中 Redis；编辑笔记后旧缓存失效。
- 前端验证：`pnpm type-check`；打开 `/notes/45`，确认提问、总结、思维导图加载态、失败态和 Markmap 渲染正常。

## Assumptions
- MVP 目标是课程项目可演示，所以优先做“单篇笔记即时 AI”，不做全量知识库同步。
- AI 接口需要登录，避免公开详情页被匿名用户刷模型调用。
- `note.content` 仍保留在数据库和 Redis 中，AI 生成结果不覆盖原文。
- 如果必须严格展示 Spring AI，可把 prompt 构造和 provider 调用放在 `NoteAiService` 后面；腾讯云智能体平台作为当前 provider，后续可替换为 Spring AI ChatModel。

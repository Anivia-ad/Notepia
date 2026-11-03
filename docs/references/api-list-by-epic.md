# 按 Epic 分类的接口列表

## 目的

本文档按项目 Epic 分类整理当前后端已实现接口，便于课程设计文档、答辩材料和接口联调时快速查阅。

## 事实来源

- `docs/references/api-contracts.md`
- `docs/exec-plans/active/campus-notes-mvp-epics-stories.md`
- `backend/src/main/java/org/backend/controller`

## 最后更新

2026-06-15

## Epic 1：项目基础与认证能力

| 方法 | 接口 | 说明 |
| --- | --- | --- |
| `POST` | `/api/user/login` | 用户登录，返回用户端 JWT |
| `POST` | `/api/user/register` | 用户注册，默认学生角色 |
| `GET` | `/api/user/profile` | 获取当前登录用户资料 |
| `PUT` | `/api/user/profile` | 更新昵称、简介等资料，也支持密码修改 |
| `PUT` | `/api/user/email` | 修改绑定邮箱 |
| `PUT` | `/api/user/reset-password` | 通过邮箱验证码重置密码 |
| `DELETE` | `/api/user/account` | 注销当前账号 |
| `POST` | `/api/verification/send-code` | 发送邮箱验证码 |
| `POST` | `/api/user/verification/send-code` | 发送邮箱验证码的兼容路径 |
| `GET` | `/api/oauth/authorize/{provider}` | 发起第三方登录授权（当前已启用 github） |
| `GET` | `/api/oauth/callback/{provider}` | 第三方 OAuth 回调（当前已启用 github） |
| `POST` | `/api/oauth/exchange` | 使用一次性 ticket 换取登录结果 |

## Epic 2：课程与笔记公共浏览能力

| 方法 | 接口 | 说明 |
| --- | --- | --- |
| `GET` | `/api/course` | 获取课程列表 |
| `GET` | `/api/note` | 获取分页笔记列表，支持课程筛选 |
| `GET` | `/api/note/search` | 顶部搜索笔记 |
| `GET` | `/api/note/{id}` | 获取笔记详情，并递增浏览量 |

## Epic 3：笔记创作与 Markdown 导入能力

| 方法 | 接口 | 说明 |
| --- | --- | --- |
| `POST` | `/api/user/note` | 发布笔记 |
| `GET` | `/api/user/note/{id}/edit` | 获取笔记编辑回显数据 |
| `PUT` | `/api/user/note/{id}` | 修改自己的笔记 |
| `DELETE` | `/api/user/note/{id}` | 删除自己的笔记 |
| `GET` | `/api/user/note/collections` | 获取当前用户按课程归档的笔记合集 |
| 无后端接口 | Markdown 导入 | 前端 `FileReader` 读取文件后复用发布接口 |

## Epic 4：评论与内容互动能力

| 方法 | 接口 | 说明 |
| --- | --- | --- |
| `GET` | `/api/note/{noteId}/comments` | 获取某篇笔记的评论列表 |
| `POST` | `/api/user/comments` | 登录用户发表评论 |

## Epic 5：管理后台与治理能力

| 方法 | 接口 | 说明 |
| --- | --- | --- |
| `POST` | `/api/admin/login` | 管理员登录，返回后台 JWT |
| `GET` | `/api/admin/stats` | 后台统计概览 |
| `DELETE` | `/api/admin/note/{id}` | 管理员删除任意笔记 |
| `GET` | `/api/admin/comment` | 后台评论治理列表 |
| `GET` | `/api/admin/comment/note-titles` | 获取有评论的笔记标题筛选项 |
| `DELETE` | `/api/admin/comment/{id}` | 管理员删除任意评论 |

## Epic 6：AI 学习助手能力

| 方法 | 接口 | 说明 |
| --- | --- | --- |
| `POST` | `/api/user/note/{noteId}/ai/sessions` | 创建当前笔记下的 AI 会话 |
| `GET` | `/api/user/note/{noteId}/ai/sessions` | 获取当前笔记下的 AI 会话列表 |
| `GET` | `/api/user/note/{noteId}/ai/sessions/{sessionId}/messages` | 获取某个 AI 会话的消息历史 |
| `DELETE` | `/api/user/note/{noteId}/ai/sessions/{sessionId}` | 删除自己的 AI 会话 |
| `POST` | `/api/user/note/{noteId}/ai/sessions/{sessionId}/chat` | SSE 流式 AI 问答 |
| `POST` | `/api/user/note/{noteId}/ai/mindmap` | 生成 Markmap 思维导图 Markdown |
| 无独立接口 | AI 总结 | 当前通过 AI 对话接口完成总结 |

## Epic 7：P1 增强能力

| 方法 | 接口 | 说明 |
| --- | --- | --- |
| `GET` | `/api/admin/course` | 后台课程分页列表 |
| `GET` | `/api/admin/course/departments` | 获取已有院系列表 |
| `POST` | `/api/admin/course/add` | 新增课程 |
| `PUT` | `/api/admin/course/{id}` | 修改课程 |
| `DELETE` | `/api/admin/course/{id}` | 删除课程 |
| `GET` | `/api/admin/stats/timeline` | 后台新增趋势图数据 |
| `GET` | `/api/admin/stats/top-users` | 后台活跃用户 Top 数据 |
| `GET` | `/api/admin/stats/content-health` | 后台内容健康度指标 |
| 无业务接口 | 全局异常处理优化 | 属于统一响应与错误处理能力 |
| 无后端接口 | 拖拽式 Markdown 导入 | 属于前端交互增强，仍复用发布接口 |

## 分类说明

- Epic 1 负责认证、账号、安全设置和第三方登录。
- Epic 2 负责公开课程和公开笔记浏览。
- Epic 3 负责登录用户的笔记创建、编辑、删除和 Markdown 导入。
- Epic 4 负责笔记评论互动。
- Epic 5 负责后台治理和基础统计。
- Epic 6 负责基于笔记内容的 AI 会话、问答和思维导图。
- Epic 7 负责后台课程管理、图表增强、异常处理和前端导入体验增强。

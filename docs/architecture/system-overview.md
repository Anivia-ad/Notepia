# 校园 Markdown 笔记社区 + AI 学习助手架构文档

## 1. 文档目标

本文档基于当前项目 PRD，定义系统的目标架构、模块边界、关键技术决策、数据模型约束、接口层分工与实施原则，用于指导后续开发保持一致性。

## 2. 架构目标

系统需要满足以下目标：

- 支撑校园课程维度的 Markdown 笔记社区
- 支撑学生端笔记浏览、发布、评论与 AI 学习问答
- 支撑管理员端统计与治理能力
- 保持前后端分离
- 保持管理后台内嵌在同一 Vue 项目中
- 保持实现轻量，避免引入超出课程项目需要的重量级框架

## 3. 总体验证边界

### 3.1 当前现实

- 后端当前已实现 `GET /api/course`、`POST /api/user/login`、`POST /api/user/register`、`GET /api/note`、`GET /api/note/search`、`GET /api/note/{id}`、`POST /api/user/note`、`GET /api/user/note/{id}/edit`、`PUT /api/user/note/{id}`、`DELETE /api/user/note/{id}` 和 `POST /api/user/comments`，并具备用户端 / 管理端双 JWT 拦截能力
- 后端已有 `Course`、`Note`、`Comment`、`User`、`Result` 等基础实体
- 前端已有 Vue 3 + Vite + TypeScript 项目，并已接入登录、注册、课程列表、笔记列表、笔记详情、顶部后端分页笔记搜索、`/note/publish` 发布页、`/notes/:id/edit` 编辑页和个人中心我的笔记删除流程；发布页已支持 Markdown 编辑和前端文件导入

### 3.2 目标形态

目标系统由以下部分构成：

- 公共前台：课程浏览、笔记列表、笔记详情、登录、发布页
- 管理后台：仪表盘、笔记管理、评论管理、课程管理（P1）
- 后端 REST API：认证、课程、笔记、评论、管理端统计与治理、AI 接口
- 数据层：MySQL + MyBatis / MyBatis XML
- AI 编排层：Spring AI
- 前端思维导图渲染：Markmap.js

## 4. 架构原则

- 前后端分离
- 后端负责真实安全边界
- 前端路由守卫只负责体验，不负责安全
- `/api/admin/**` 必须后端强制保护
- 资源归属校验在 Service 层完成
- 简单 CRUD 可注解 SQL，复杂查询和统计优先 MyBatis XML
- Markdown 导入默认只做前端 `FileReader -> 编辑器回填`
- AI 能力优先围绕当前笔记内容；资料不足时允许受控外部资料补充，但不扩展为无边界开放域聊天
- 管理后台保留在现有 Vue 工程内，不拆独立项目

## 5. 技术选型

### 5.1 后端

- Java
- Spring Boot
- MyBatis
- JWT
- Spring AI
- MySQL

### 5.2 前端

- Vue 3
- TypeScript
- Vite
- Element Plus
- Pinia
- Vue Router
- Markmap.js
- ECharts（后台图表）

## 6. 逻辑架构

### 6.1 前端分层

建议前端按以下目录思路演进：

- `views/public/*`：课程、笔记、登录等公共页面
- `views/admin/*`：后台页面
- `components/*`：通用组件
- `stores/*`：登录态、用户态、可能的笔记缓存态
- `router/*`：公共路由与管理员路由
- `api/*`：按资源划分请求模块
- `types/*`：接口类型定义
- `utils/*`：JWT、Markdown、通用工具

### 6.2 后端分层

建议后端保持标准三层：

- `controller`：暴露 REST API，做参数接收和结果返回
- `service`：编排业务逻辑、权限校验、资源归属校验
- `mapper`：数据库访问
- `entity/pojo`：领域实体和 DTO
- `config`：JWT、CORS、MyBatis、AI 配置
- `interceptor/filter`：认证、管理员权限、请求上下文解析

### 6.3 典型调用路径

用户请求路径：

1. 前端发起请求
2. 后端拦截器解析 JWT
3. Controller 接收请求
4. Service 完成业务和权限判断
5. Mapper/MyBatis XML 查询数据库
6. Service 组装结果
7. Controller 统一返回 `Result`

AI 请求路径：

1. 前端在笔记详情页发起 AI 会话提问、选中文本解释、总结请求或后续思维导图请求
2. 后端读取当前笔记 Markdown 内容并执行内部检索
3. Service 组装受限上下文提示词，并带入选中文本和同一会话最近消息
4. 如果内部证据不足，按策略调用受控外部资料检索，并保留来源信息
5. Spring AI 或受控 Agent 调用模型
6. 返回区分笔记证据和外部补充的流式回答、总结或 Markmap 可消费内容
7. 前端渲染流式文本、来源引用或思维导图

## 7. 角色与权限架构

### 7.1 角色模型

- `role = 0`：学生
- `role = 1`：管理员

### 7.2 权限边界

- 匿名用户可浏览课程、笔记和评论
- 登录学生可创建笔记、编辑/删除自己的笔记、发表评论
- 管理员可访问 `/api/admin/**` 下的治理接口
- 管理员可删除任意笔记与评论

### 7.3 JWT 设计

JWT 中至少包含：

- `userId`
- `role`

后端请求上下文中应解析出当前登录用户信息，供 Service 层使用。

## 8. 模块划分

### 8.1 认证模块

职责：

- 登录
- BCrypt 密码校验
- JWT 签发
- 当前用户上下文解析

目标接口：

- `POST /api/user/login`

### 8.2 课程模块

职责：

- 公共课程列表展示
- 后续管理员课程管理

目标接口：

- `GET /api/course`
- `GET /api/admin/course`（P1）
- `POST /api/admin/course`（P1）
- `PUT /api/admin/course/{id}`（P1）
- `DELETE /api/admin/course/{id}`（P1）

### 8.3 笔记模块

职责：

- 笔记分页列表
- 笔记详情
- 发布、编辑、删除
- 校验笔记归属课程
- 校验笔记归属用户

目标接口：

- `GET /api/note`
- `GET /api/note/{id}`
- `POST /api/user/note`
- `GET /api/user/note/{id}/edit`
- `PUT /api/user/note/{id}`
- `DELETE /api/user/note/{id}`
- `DELETE /api/admin/note/{id}`

### 8.4 评论模块

职责：

- 查询笔记评论
- 发表评论
- 管理员删除评论

目标接口：

- `GET /api/note/{noteId}/comments`
- `POST /api/user/comments`
- `DELETE /api/admin/comment/{id}`

### 8.5 AI 模块

职责：

- 基于当前笔记内容回答问题
- 在当前笔记证据不足时，通过受控外部资料补充回答
- 区分笔记、课程、评论和外部来源并提供引用
- 基于当前笔记生成总结
- 生成 Markmap 可渲染数据
- 当内外部证据都不足时拒答

当前 / 建议接口：

- 已实现：`POST /api/user/note/{id}/ai/sessions`
- 已实现：`GET /api/user/note/{id}/ai/sessions`
- 已实现：`GET /api/user/note/{id}/ai/sessions/{sessionId}/messages`
- 已实现：`DELETE /api/user/note/{id}/ai/sessions/{sessionId}`
- 已实现：`POST /api/user/note/{id}/ai/sessions/{sessionId}/chat`
- 已实现：`POST /api/user/note/{id}/ai/mindmap`

### 8.6 管理后台模块

职责：

- 展示统计数据
- 审核 / 删除笔记
- 审核 / 删除评论
- 后续课程管理

目标接口：

- `GET /api/admin/stats`
- `DELETE /api/admin/note/{id}`
- `DELETE /api/admin/comment/{id}`
- 课程管理接口（P1）

## 9. 数据模型设计

### 9.1 核心实体

- `user`
- `course`
- `note`
- `comment`

### 9.2 建议字段方向

#### user

- `id`
- `username`
- `password`
- `role`
- `createdTime`
- `updateTime`

#### course

- `id`
- `name`
- `code`（可选）
- `description`（可选）
- `createdTime`
- `updateTime`

#### note

- `id`
- `title`
- `content`
- `courseId`
- `userId`
- `status`（可选，MVP 可先不用复杂审核状态）
- `createdTime`
- `updateTime`

#### comment

- `id`
- `noteId`
- `userId`
- `content`
- `createdTime`
- `updateTime`

### 9.3 关系

- 一个 `course` 对应多个 `note`
- 一个 `user` 可创建多个 `note`
- 一个 `note` 对应多个 `comment`
- 一个 `user` 可发表多个 `comment`

## 10. 数据访问设计

### 10.1 MyBatis 使用原则

适合注解 SQL：

- 简单按主键查询
- 简单插入、更新、删除

适合 XML：

- 笔记列表分页查询
- 带用户名 / 课程名的详情聚合查询
- 管理后台统计
- 课程、笔记、评论的联表数据

### 10.2 统计查询

后台统计建议至少提供：

- 用户总数
- 课程总数
- 笔记总数
- 评论总数
- 可选：最近 7 日新增笔记趋势

## 11. API 设计约定

### 11.1 统一响应

沿用现有 `Result`：

- `code`
- `message`
- `data`

### 11.2 REST 风格

- 查询使用 `GET`
- 新增使用 `POST`
- 更新使用 `PUT`
- 删除使用 `DELETE`

### 11.3 错误处理

建议逐步引入统一异常处理：

- 参数错误
- 未登录
- 无权限
- 资源不存在
- AI 上下文不足

## 12. 前端页面架构

### 12.1 公共页面

- `/login`
- `/courses`
- `/notes`
- `/notes/:id`
- `/note/publish`
- `/notes/:id/edit`

### 12.2 管理页面

- `/admin`
- `/admin/dashboard`
- `/admin/notes`
- `/admin/comments`
- `/admin/courses`（P1）

### 12.3 页面职责

#### 笔记详情页

- 展示 Markdown 内容
- 展示评论列表
- 提供评论输入
- 提供 AI 对话入口
- 提供总结 / 思维导图入口

#### 发布 / 编辑页

- 标题输入
- 课程选择
- Markdown 编辑器
- Markdown 文件导入按钮
- 提交与校验反馈

#### 后台仪表盘

- 4 个统计卡片
- 1 个图表
- 快速跳转到笔记 / 评论管理

## 13. AI 设计约束

### 13.1 输入边界

AI 输入可以使用：

- 当前笔记 Markdown 内容
- 用户选中的文本
- 用户当前问题
- 经后端受控检索并带有来源标识的外部资料
- 必要的系统提示词

### 13.2 输出边界

- 回答必须优先围绕当前笔记，并明确区分外部补充
- 对笔记和受控外部资料都不足的问题必须明确说明不能确定
- 外部来源必须可追溯，不能把外部内容伪装成笔记事实
- 总结应尽量结构化
- 思维导图结果必须适合 Markmap.js 渲染

### 13.3 后端实现建议

- Service 先查笔记正文并执行权限过滤
- 选中文本作为主要上下文，RAG 补充当前笔记相关段落
- 内部证据不足时通过受控后端适配器获取外部资料，并记录来源
- 基于模板组装提示词
- Spring AI 或受控 Agent 调模型
- 根据场景返回普通文本 / Markdown 大纲

## 14. 安全设计

- 登录接口做密码哈希比对
- 非公开写操作必须校验登录态
- 删除 / 修改操作必须校验用户归属或管理员身份
- 管理接口统一管理员校验
- 任何响应不得返回密码哈希

## 15. 实施阶段建议

### Phase 1：基础闭环

- 登录
- JWT
- 笔记列表 / 详情
- 发布 / 编辑 / 删除
- 评论

### Phase 2：后台治理

- 管理路由
- 管理统计
- 笔记 / 评论管理

### Phase 3：AI 能力

- AI 问答
- 总结
- 思维导图

### Phase 4：增强项

- 后台课程 CRUD
- 图表优化
- 异常处理优化

## 16. 风险与技术债

- 当前已有实体与数据库结构可能尚未完全对齐
- 前端当前已从 starter 形态进入课程列表业务页阶段，但仍需要继续收敛笔记、发布、后台等页面结构
- AI 能力对提示词和样本内容质量敏感
- 管理后台与公共前台共用一个 Vue 项目时，需要路由和布局隔离清晰

## 17. 需要同步维护的文档

若后续实施过程中发生变更，需要同步维护：

- `docs/references/api-contracts.md`
- `docs/references/permissions-matrix.md`
- `docs/generated/db-schema.md`
- `docs/architecture/backend.md`
- `docs/architecture/frontend.md`
- `docs/architecture/auth-and-rbac.md`
- `docs/architecture/data-model.md`

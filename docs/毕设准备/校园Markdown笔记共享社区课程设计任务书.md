# 校园 Markdown 笔记共享社区课程设计任务书

## 一、设计任务及要求

本课程设计旨在开发一套基于 Spring Boot 后端与 Vue 前端的校园笔记共享社区系统。系统主要面向高校学生与教师，支持课程笔记的发布、浏览、评论和 AI 智能问答，具备基础权限管理和管理员控制功能。

### 1.1 设计目标

开发一个可运行、可演示的课程项目原型，要求：

1. 前后端分离架构，后端提供 RESTful API，前端调用接口完成交互
2. 实现笔记的增删改查、课程分类管理、评论功能和用户权限控制
3. 集成 AI 对话能力，基于笔记内容提供智能问答
4. 完成基础的用户认证（JWT）与权限校验（学生 / 管理员）
5. 数据库持久化采用 MySQL，通过 MyBatis 执行 SQL 操作
6. 前端支持 Markdown 文件导入，在编辑器中回填并通过现有发布流程保存
7. 管理员控制台与用户界面集成在同一 Vue 项目内

### 1.2 功能需求

#### 核心功能

1. 用户注册与登录（JWT 认证）
2. 课程列表展示与笔记发布
3. 笔记详情浏览、Markdown 渲染与代码高亮
4. 评论发布、回复与评论列表展示
5. Markdown 文件导入（前端 FileReader 读取后回填编辑器）
6. AI 智能问答（基于 Spring AI 与笔记库内容）
7. 笔记思维导图生成（Markmap.js 渲染）

#### 管理功能

1. 管理员审核与删除笔记
2. 管理员删除违规评论
3. 用户封禁与恢复
4. 课程分类的增删改查

### 1.3 技术要求

#### 后端

- 开发语言：Java
- 核心框架：Spring Boot 2.x / 3.x
- 数据访问：MyBatis（使用 XML 映射文件处理复杂查询）
- 数据库：MySQL 5.7+ / 8.0+
- 权限控制：JWT + 拦截器实现角色校验（student = 0, admin = 1）
- AI 集成：Spring AI（用于对话与笔记内容检索）
- 字符编码：UTF-8

#### 前端

- 开发语言：TypeScript
- 核心框架：Vue 3 + Vite
- UI 组件库：Element Plus
- 状态管理：Pinia
- 路由管理：Vue Router
- Markdown 渲染：Markdown-it 或 marked
- 思维导图：Markmap.js
- 包管理：pnpm

### 1.4 项目约束

1. 前后端严格分离，不使用服务端渲染
2. 不引入重型框架（如 RuoYi、MyBatis-Plus、Spring Security）
3. 权限校验必须在后端实现，前端路由守卫仅作为 UX 辅助
4. 管理员接口路径统一使用 `/api/admin/**` 前缀
5. Markdown 导入默认采用前端读取方案，不扩展为对象存储或网盘功能
6. 所有代码文件使用 UTF-8 编码保存
7. MyBatis 配置已启用驼峰命名转换（`mapUnderscoreToCamelCase: true`）

---

## 二、设计内容

### 2.1 系统功能模块（9 月 23 日 - 10 月 5 日）

#### 模块 1：用户认证与权限管理（9 月 23 日 - 9 月 26 日）

1. 实现用户注册接口（POST `/api/auth/register`），字段包括 username、password、email，角色默认为 student
2. 实现用户登录接口（POST `/api/auth/login`），返回 JWT token，包含 userId 和 role
3. 实现 JWT 拦截器，校验 token 有效性并解析用户身份
4. 实现权限拦截器，拦截 `/api/admin/**` 路径，要求 role = 1
5. 前端完成登录表单与 token 本地存储（localStorage）
6. 前端实现全局请求拦截器，在 Authorization 头中携带 token

#### 模块 2：课程与笔记管理（9 月 27 日 - 10 月 1 日）

1. 后端实现课程列表接口（GET `/api/course`），返回课程 ID、名称、描述
2. 后端实现笔记发布接口（POST `/api/note`），字段包括 courseId、title、content（Markdown 格式）、authorId
3. 后端实现笔记列表接口（GET `/api/note`），支持按 courseId 筛选，返回笔记标题、作者、发布时间、点赞数
4. 后端实现笔记详情接口（GET `/api/note/:id`），返回完整 Markdown 内容与作者信息
5. 前端完成课程列表页面，展示课程卡片与进入课程详情入口
6. 前端完成笔记列表页面，展示笔记卡片与进入笔记详情入口
7. 前端完成笔记发布页面，集成 Markdown 编辑器（如 v-md-editor 或 toast-ui-editor）
8. 前端完成笔记详情页面，使用 Markdown 渲染库渲染内容，支持代码高亮（highlight.js）

#### 模块 3：评论功能（10 月 2 日 - 10 月 3 日）

1. 后端实现评论发布接口（POST `/api/comment`），字段包括 noteId、userId、content
2. 后端实现评论列表接口（GET `/api/comment?noteId=xxx`），返回评论内容、作者、发布时间
3. 前端在笔记详情页底部集成评论列表与评论输入框
4. 前端实现评论提交功能，提交后刷新评论列表

#### 模块 4：Markdown 文件导入（10 月 4 日）

1. 前端在笔记发布页面添加"导入 Markdown 文件"按钮
2. 使用 FileReader API 读取本地 .md 文件内容
3. 读取完成后将内容回填至 Markdown 编辑器
4. 用户可继续编辑后通过现有发布流程保存笔记
5. 不实现服务端文件上传、对象存储或附件管理功能

#### 模块 5：管理员功能（10 月 5 日）

1. 后端实现管理员笔记删除接口（DELETE `/api/admin/note/:id`），仅 role = 1 可调用
2. 后端实现管理员评论删除接口（DELETE `/api/admin/comment/:id`）
3. 后端实现用户封禁接口（PUT `/api/admin/user/:id/ban`）
4. 前端在同一 Vue 项目内新增管理员控制台路由（`/admin`）
5. 前端实现笔记管理页面，展示所有笔记列表与删除按钮
6. 前端实现评论管理页面，展示所有评论与删除按钮
7. 前端实现用户管理页面，展示用户列表与封禁 / 解封按钮
8. 前端路由守卫检查本地 token 中的 role，非管理员自动跳转至首页

### 2.2 AI 智能问答（10 月 6 日 - 10 月 10 日）

#### 功能 1：Spring AI 集成（10 月 6 日 - 10 月 7 日）

1. 在后端引入 Spring AI 依赖（如 spring-ai-openai-spring-boot-starter）
2. 配置 AI 模型连接参数（API Key、模型名称等）
3. 实现对话接口（POST `/api/ai/chat`），接收用户问题与上下文笔记 ID
4. 后端根据笔记 ID 查询笔记内容，将 Markdown 文本与用户问题拼接后发送给 AI 模型
5. 返回 AI 生成的回答内容

#### 功能 2：前端 AI 对话界面（10 月 8 日 - 10 月 9 日）

1. 在笔记详情页右侧或底部新增"AI 问答"面板
2. 实现对话气泡列表，展示用户问题与 AI 回答
3. 实现问题输入框与发送按钮
4. 调用后端 AI 对话接口，将回答追加至对话列表
5. 支持多轮对话，保留历史问答记录（前端内存存储）

#### 功能 3：笔记思维导图生成（10 月 10 日）

1. 后端实现笔记摘要接口（POST `/api/ai/summarize`），接收笔记 ID
2. 调用 AI 模型生成笔记大纲，返回 Markdown 格式的层级结构
3. 前端在笔记详情页新增"生成思维导图"按钮
4. 调用摘要接口获取大纲后，使用 Markmap.js 渲染为可交互的思维导图
5. 思维导图支持节点展开 / 折叠与导出为图片（Markmap 内置功能）

### 2.3 数据库设计（10 月 11 日）

#### 表 1：用户表（user）

| 字段名        | 类型           | 说明               | 约束     |
| ---------- | ------------ | ---------------- | ------ |
| id         | BIGINT       | 用户 ID            | 主键，自增  |
| username   | VARCHAR(50)  | 用户名              | 唯一，非空  |
| password   | VARCHAR(255) | 密码（加密）           | 非空     |
| email      | VARCHAR(100) | 邮箱               | 唯一，非空  |
| role       | TINYINT      | 角色（0 学生 / 1 管理员） | 默认 0   |
| status     | TINYINT      | 状态（0 正常 / 1 封禁）  | 默认 0   |
| created_at | TIMESTAMP    | 创建时间             | 默认当前时间 |

#### 表 2：课程表（course）

| 字段名 | 类型 | 说明 | 约束 |
|--------|------|------|------|
| id | BIGINT | 课程 ID | 主键，自增 |
| name | VARCHAR(100) | 课程名称 | 非空 |
| description | TEXT | 课程描述 | 可空 |
| created_at | TIMESTAMP | 创建时间 | 默认当前时间 |

#### 表 3：笔记表（note）

| 字段名        | 类型           | 说明          | 约束              |
| ---------- | ------------ | ----------- | --------------- |
| id         | BIGINT       | 笔记 ID       | 主键，自增           |
| course_id  | BIGINT       | 所属课程 ID     | 外键，关联 course.id |
| author_id  | BIGINT       | 作者 ID       | 外键，关联 user.id   |
| title      | VARCHAR(200) | 笔记标题        | 非空              |
| content    | TEXT         | Markdown 内容 | 非空              |
| likes      | INT          | 点赞数         | 默认 0            |
| created_at | TIMESTAMP    | 创建时间        | 默认当前时间          |
| updated_at | TIMESTAMP    | 更新时间        | 默认当前时间          |

#### 表 4：评论表（comment）

|    字段名     |    类型     |   说明    |      约束       |
| :--------: | :-------: | :-----: | :-----------: |
|     id     |  BIGINT   |  评论 ID  |     主键，自增     |
|  note_id   |  BIGINT   | 所属笔记 ID | 外键，关联 note.id |
|  user_id   |  BIGINT   | 评论者 ID  | 外键，关联 user.id |
|  content   |   TEXT    |  评论内容   |      非空       |
| created_at | TIMESTAMP |  创建时间   |    默认当前时间     |

完整建表 SQL 存储在项目根目录的 `sheme.sql` 文件中，所有表使用 InnoDB 引擎、UTF-8mb4 字符集。

### 2.4 接口文档（10 月 12 日）

所有接口遵循 RESTful 风格，统一返回格式：

```json
{
  "code": 200,
  "message": "success",
  "data": {}
}
```

核心接口包括：

1. POST `/api/auth/register` - 用户注册
2. POST `/api/auth/login` - 用户登录
3. GET `/api/course` - 课程列表
4. POST `/api/note` - 发布笔记
5. GET `/api/note` - 笔记列表
6. GET `/api/note/:id` - 笔记详情
7. POST `/api/comment` - 发布评论
8. GET `/api/comment?noteId=xxx` - 评论列表
9. POST `/api/ai/chat` - AI 对话
10. POST `/api/ai/summarize` - 笔记摘要
11. DELETE `/api/admin/note/:id` - 管理员删除笔记
12. DELETE `/api/admin/comment/:id` - 管理员删除评论
13. PUT `/api/admin/user/:id/ban` - 管理员封禁用户

完整接口定义存储在 `docs/references/api-contracts.md`。

### 2.5 测试与部署（10 月 13 日 - 10 月 15 日）

#### 测试内容（10 月 13 日 - 10 月 14 日）

1. 单元测试：测试用户注册、登录、JWT 生成与校验逻辑
2. 接口测试：使用 Postman / Apifox 测试所有后端接口
3. 前端功能测试：测试笔记发布、评论、Markdown 导入、AI 对话、思维导图生成
4. 权限测试：验证非管理员无法访问管理员接口
5. 跨浏览器测试：Chrome、Edge、Firefox 兼容性验证

#### 部署准备（10 月 15 日）

1. 后端打包为可执行 jar 文件（mvn clean package）
2. 前端打包为静态文件（pnpm build）
3. 编写数据库初始化脚本（包含测试数据）
4. 编写部署文档，说明环境要求（JDK 版本、MySQL 版本、Node.js 版本）
5. 准备演示数据（课程、笔记、评论、用户）

---

## 三、设计报告要求

设计报告应包含以下内容：

### 3.1 系统概述

1. 项目背景与目标
2. 功能模块划分与技术选型
3. 系统架构图（前后端分离架构示意图）

### 3.2 数据库设计

1. E-R 图（实体关系图）
2. 数据表结构定义（所有表的字段、类型、约束）
3. 索引设计说明（如课程 ID 索引、作者 ID 索引）

### 3.3 核心功能实现

1. 用户认证与 JWT 实现原理
2. 权限拦截器设计与拦截流程
3. Markdown 渲染与代码高亮实现
4. AI 对话集成方案（Spring AI 调用流程）
5. Markmap 思维导图生成流程

### 3.4 界面设计

1. 主要页面截图（登录、课程列表、笔记详情、管理员控制台）
2. 交互流程说明（用户从登录到发布笔记到 AI 问答的完整流程）

### 3.5 测试结果

1. 接口测试用例与测试结果（通过 / 失败）
2. 功能测试截图（关键功能的界面与操作结果）
3. 性能测试数据（如 100 条笔记加载时间、AI 对话响应时间）

### 3.6 总结与展望

1. 项目完成情况总结
2. 遇到的问题与解决方案
3. 功能扩展建议（如点赞、收藏、全文搜索、Markdown 协同编辑）

---

## 四、进度安排

| 阶段 | 时间 | 任务内容 |
|------|------|---------|
| 需求分析与技术调研 | 9 月 23 日 | 确认功能范围、技术栈与开发环境 |
| 数据库设计 | 9 月 23 日 | 完成表结构设计与建表 SQL |
| 用户认证模块 | 9 月 24 日 - 9 月 26 日 | 实现注册、登录、JWT 校验、权限拦截 |
| 课程与笔记模块 | 9 月 27 日 - 10 月 1 日 | 实现课程列表、笔记发布、笔记详情、Markdown 渲染 |
| 评论功能 | 10 月 2 日 - 10 月 3 日 | 实现评论发布与评论列表 |
| Markdown 导入 | 10 月 4 日 | 实现前端文件导入与编辑器回填 |
| 管理员功能 | 10 月 5 日 | 实现笔记 / 评论删除、用户封禁 |
| AI 对话集成 | 10 月 6 日 - 10 月 9 日 | 集成 Spring AI、实现对话接口与前端界面 |
| 思维导图生成 | 10 月 10 日 | 实现笔记摘要接口与 Markmap 渲染 |
| 接口文档整理 | 10 月 11 日 | 完善 API 文档与权限矩阵 |
| 测试与优化 | 10 月 12 日 - 10 月 14 日 | 接口测试、功能测试、权限测试、性能优化 |
| 部署与文档撰写 | 10 月 15 日 | 打包部署、编写设计报告 |
| 项目答辩准备 | 10 月 16 日 | 准备演示 PPT 与答辩材料 |

---

## 五、参考资料

### 技术文档

1. Spring Boot 官方文档：https://spring.io/projects/spring-boot
2. MyBatis 官方文档：https://mybatis.org/mybatis-3/zh/index.html
3. Vue 3 官方文档：https://cn.vuejs.org/
4. Element Plus 官方文档：https://element-plus.org/zh-CN/
5. Spring AI 官方文档：https://docs.spring.io/spring-ai/reference/
6. Markmap.js 官方文档：https://markmap.js.org/

### 项目内部文档

1. 架构设计：`docs/architecture/index.md`
2. 产品需求：`docs/product-specs/index.md`
3. API 合约：`docs/references/api-contracts.md`
4. 权限矩阵：`docs/references/permissions-matrix.md`
5. 数据库参考：`docs/references/database-reference.md`
6. 当前执行计划：`docs/exec-plans/active/README.md`

### 工具与框架

1. 开发工具：IntelliJ IDEA、Visual Studio Code
2. 数据库管理：Navicat、MySQL Workbench
3. 接口测试：Postman、Apifox
4. 版本控制：Git

---

指导教师签名：____________________    日期：2025 年 9 月 22 日

教研室主任签名：____________________  日期：2025 年 9 月 22 日

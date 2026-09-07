# 数据库参考

## 目的
基于当前提交的 SQL schema，提供一份便于查询的数据库指南，包括各表职责、关键约束和删除行为。

## 何时阅读
在修改 schema 快照、新增 mapper、编写联表查询，或实现依赖归属、审核、课程维度浏览的功能前阅读。

## 事实来源
主来源：[../console_13.sql](../console_13.sql)。次级来源：`application.yml`、当前 Java 实体与 Mapper XML。

## 最后更新
数据库参考已于 2026-06-17 与当前代码、Flyway 迁移和数据库视图同步。`AGENTS.md` 提到的 `sheme.sql` 当前未在仓库中找到。

## Schema 引导文件
- 已提交 schema 快照：[../console_13.sql](../console_13.sql)
- 数据库引擎假设：MySQL 8、InnoDB、`utf8mb4`、`utf8mb4_0900_ai_ci`
- 后端配置中的数据源 schema 名称：`notes`

## 各表职责
- `user`：账号、BCrypt 密码哈希、头像与粗粒度角色
- `course`：用于归类笔记的课程维度
- `note`：同时关联作者与课程的 Markdown 笔记，并保存总浏览量
- `comment`：同时关联笔记与作者的讨论内容
- `user_oauth_account`：第三方登录账号与本地用户的绑定关系
- `ai_chat_session`：当前用户围绕某篇笔记创建的 AI 会话
- `ai_chat_message`：AI 会话中的用户消息和助手回复

## 视图职责
- `v_note_list`：封装 `note`、`course`、`user` 的笔记列表展示字段。
- `v_comment_list`：封装 `comment`、`user` 的评论展示字段。
- `v_admin_note_stats`：按课程聚合笔记数量和总浏览量，用于后台统计类查询。
- `v_admin_user_activity`：按用户聚合笔记数、评论数、浏览量和活跃度分数，用于后台 Top 活跃用户统计。

## 密码存储策略
- schema 保持字段名 `user.password`，但实际存储值必须是 BCrypt 哈希字符串。
- 明文密码只允许出现在请求边界，不能被持久化、写入响应或记录进日志。
- 当前 `VARCHAR(100)` 足以容纳标准 BCrypt 输出。

## 主键与时间字段约定
- 所有主键和当前外键列均使用 `INT UNSIGNED`。
- `create_time` 和 `update_time` 是必填 `DATETIME`，schema 本身没有默认值。
- 插入和更新流程必须在应用代码或 mapper 入参中显式填充时间。

## 关系图
- `note.user_id -> user.id`
- `note.course_id -> course.id`
- `comment.note_id -> note.id`
- `comment.user_id -> user.id`

## 删除语义
- 删除 `user` 基本受限，因为子外键没有声明级联删除。
- 删除 `course` 基本受限，因为 `note.course_id` 没有声明级联删除。
- 删除 `note` 会级联删除 `comment`。
- 更新父表 id 时会按外键声明进行级联更新。

## 索引策略
- `user.role` 已建索引，便于角色过滤与后台查询。
- `course(name, department)` 使用唯一约束，避免同院系下重复课程。
- `note` 在 `(course_id, create_time)`、`(user_id, create_time)` 和 `create_time` 上建索引，以支撑常见列表场景。
- `comment` 在 `(note_id, create_time)` 与 `(user_id, create_time)` 上建索引。

## Agent 备注
- 在引入迁移工具前，优先把当前已提交 schema 快照与 `docs/generated/db-schema.md` 交叉核对；如果后续补回 `sheme.sql`，应将本文件重新指向该 bootstrap 源。
- 如果 Java 实体与 SQL 不一致，应显式记录并有计划地修正，不要静默偏向任一侧。
- 一旦实现认证，密码哈希和校验必须在 Service 层通过 `BCryptPasswordEncoder` 完成，而不是使用 SQL 函数或手工 MD5。
- 如果公开 API 行为依赖删除规则或归属语义，请与 [../permissions-matrix.md](../permissions-matrix.md) 和 [../api-contracts.md](../api-contracts.md) 一起交叉核对。

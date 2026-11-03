# queries.sql 数据库表结构

> 本文档由 `docs/references/queries.sql` 中的 DDL 解析整理而成，覆盖该 SQL 备份内出现的全部 MySQL 表（含 Flyway 迁移内部表）。
> 字符集统一为 `utf8mb4 / utf8mb4_0900_ai_ci`，存储引擎统一为 `InnoDB`。
> “键值”列含义：`PK` 主键，`FK` 外键，`UK` 唯一键，`MUL` 普通索引（含联合索引）。

## 表清单

| 表名 | 说明 | 关键外键 |
| --- | --- | --- |
| `ai_chat_message` | AI 笔记会话消息表 | `session_id → ai_chat_session.id` |
| `ai_chat_session` | AI 笔记会话表 | `user_id → user.id`、`note_id → note.id` |
| `comment` | 笔记评论表 | `note_id → note.id`、`user_id → user.id` |
| `course` | 课程表 | — |
| `flyway_schema_history` | Flyway 迁移版本记录（内部表，不参与业务） | — |
| `note` | 笔记表 | `course_id → course.id`、`user_id → user.id` |
| `user` | 用户表 | — |
| `user_oauth_account` | 第三方登录绑定表 | `user_id → user.id` |

---

## ai_chat_message — AI 笔记会话消息表

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 | 约束 |
| --- | --- | --- | --- | --- | --- | --- |
| `id` | AI 消息 ID | `int unsigned` | PK | 自增正整数 | 否 | `AUTO_INCREMENT`、`PRIMARY KEY` |
| `session_id` | AI 会话 ID | `int unsigned` | FK / MUL | 引用 `ai_chat_session.id` | 否 | `FOREIGN KEY → ai_chat_session(id) ON DELETE CASCADE ON UPDATE CASCADE`；联合索引 `idx_ai_chat_message_session_time(session_id, create_time, id)` |
| `role` | 消息角色 | `varchar(20)` | — | `user` / `assistant` | 否 | — |
| `content` | 消息内容 | `longtext` | — | 任意 Markdown 文本 | 否 | — |
| `status` | 消息状态 | `varchar(20)` | — | `success` 等业务枚举 | 否 | — |
| `create_time` | 创建时间 | `datetime` | MUL | 合法日期时间 | 否 | 参与联合索引 `idx_ai_chat_message_session_time` |

---

## ai_chat_session — AI 笔记会话表

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 | 约束 |
| --- | --- | --- | --- | --- | --- | --- |
| `id` | AI 会话 ID | `int unsigned` | PK | 自增正整数 | 否 | `AUTO_INCREMENT`、`PRIMARY KEY` |
| `user_id` | 会话所属用户 ID | `int unsigned` | FK / MUL | 引用 `user.id` | 否 | `FOREIGN KEY → user(id) ON DELETE CASCADE ON UPDATE CASCADE`；参与联合索引 `idx_ai_chat_session_user_note_time` |
| `note_id` | 关联笔记 ID | `int unsigned` | FK / MUL | 引用 `note.id` | 否 | `FOREIGN KEY → note(id) ON DELETE CASCADE ON UPDATE CASCADE`；单列索引 `idx_ai_chat_session_note(note_id)` |
| `title` | 会话标题 | `varchar(100)` | — | 任意字符串 | 是 | `DEFAULT NULL` |
| `message_count` | 消息数量 | `int unsigned` | — | ≥ 0 | 否 | `DEFAULT 0` |
| `last_message_at` | 最后一条消息时间 | `datetime` | MUL | 合法日期时间 | 是 | `DEFAULT NULL`；参与联合索引 `idx_ai_chat_session_user_note_time` |
| `create_time` | 创建时间 | `datetime` | — | 合法日期时间 | 否 | — |
| `update_time` | 更新时间 | `datetime` | — | 合法日期时间 | 否 | — |

> 联合索引：`idx_ai_chat_session_user_note_time(user_id, note_id, last_message_at, id)`、`idx_ai_chat_session_note(note_id)`。

---

## comment — 笔记评论表

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 | 约束 |
| --- | --- | --- | --- | --- | --- | --- |
| `id` | 评论 ID | `int unsigned` | PK | 自增正整数 | 否 | `AUTO_INCREMENT`、`PRIMARY KEY` |
| `note_id` | 笔记 ID | `int unsigned` | FK / MUL | 引用 `note.id` | 否 | `FOREIGN KEY → note(id) ON DELETE CASCADE ON UPDATE CASCADE`；联合索引 `idx_comment_note_time(note_id, create_time)` |
| `user_id` | 评论用户 ID | `int unsigned` | FK / MUL | 引用 `user.id` | 否 | `FOREIGN KEY → user(id) ON DELETE RESTRICT ON UPDATE CASCADE`；联合索引 `idx_comment_user_time(user_id, create_time)` |
| `content` | 评论内容 | `text` | — | 任意文本 | 否 | — |
| `create_time` | 创建时间 | `datetime` | MUL | 合法日期时间 | 否 | 参与联合索引 `idx_comment_note_time`、`idx_comment_user_time` |
| `update_time` | 更新时间 | `datetime` | — | 合法日期时间 | 否 | — |

---

## course — 课程表

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 | 约束 |
| --- | --- | --- | --- | --- | --- | --- |
| `id` | 课程 ID | `int unsigned` | PK | 自增正整数 | 否 | `AUTO_INCREMENT`、`PRIMARY KEY` |
| `name` | 课程名称 | `varchar(100)` | UK | 任意字符串，与 `department` 联合唯一 | 否 | 联合唯一键 `uk_course_name_department(name, department)` |
| `department` | 院系 / 学院 | `varchar(100)` | UK | 任意字符串，与 `name` 联合唯一 | 否 | 联合唯一键 `uk_course_name_department(name, department)` |
| `create_time` | 创建时间 | `datetime` | — | 合法日期时间 | 否 | — |
| `update_time` | 更新时间 | `datetime` | — | 合法日期时间 | 否 | — |

---

## flyway_schema_history — Flyway 迁移版本记录（内部表）

> Flyway 自动维护，记录每次迁移脚本执行情况。业务代码请勿手动写入。

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 | 约束 |
| --- | --- | --- | --- | --- | --- | --- |
| `installed_rank` | 安装排名（执行顺序） | `int` | PK | 正整数 | 否 | `PRIMARY KEY` |
| `version` | 迁移版本号 | `varchar(50)` | — | 形如 `1`、`2`、`3` 等 | 是 | `DEFAULT NULL` |
| `description` | 迁移描述 | `varchar(200)` | — | 由迁移脚本文件名解析 | 否 | — |
| `type` | 迁移类型 | `varchar(20)` | — | `SQL` / `JDBC` 等 | 否 | — |
| `script` | 迁移脚本路径 | `varchar(1000)` | — | 脚本文件名 | 否 | — |
| `checksum` | 脚本校验和 | `int` | — | 32 位整数 | 是 | `DEFAULT NULL` |
| `installed_by` | 执行迁移的数据库账号 | `varchar(100)` | — | 数据库用户名 | 否 | — |
| `installed_on` | 安装时间 | `timestamp` | — | 合法时间戳 | 否 | `DEFAULT CURRENT_TIMESTAMP` |
| `execution_time` | 执行耗时（毫秒） | `int` | — | ≥ 0 | 否 | — |
| `success` | 是否成功 | `tinyint(1)` | MUL | `0` / `1` | 否 | 单列索引 `flyway_schema_history_s_idx(success)` |

---

## note — 笔记表

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 | 约束 |
| --- | --- | --- | --- | --- | --- | --- |
| `id` | 笔记 ID | `int unsigned` | PK | 自增正整数 | 否 | `AUTO_INCREMENT`、`PRIMARY KEY` |
| `title` | 笔记标题 | `varchar(200)` | — | 任意字符串 | 否 | — |
| `content` | Markdown 正文 | `longtext` | — | Markdown 文本 | 否 | — |
| `user_id` | 作者 ID | `int unsigned` | FK / MUL | 引用 `user.id` | 否 | `FOREIGN KEY → user(id) ON DELETE RESTRICT ON UPDATE CASCADE`；联合索引 `idx_note_user_time(user_id, create_time)` |
| `course_id` | 课程 ID | `int unsigned` | FK / MUL | 引用 `course.id` | 否 | `FOREIGN KEY → course(id) ON DELETE RESTRICT ON UPDATE CASCADE`；联合索引 `idx_note_course_time(course_id, create_time)` |
| `view_count` | 浏览量 | `int unsigned` | — | ≥ 0 | 否 | `DEFAULT 0` |
| `create_time` | 创建时间 | `datetime` | MUL | 合法日期时间 | 否 | 参与联合索引 `idx_note_course_time`、`idx_note_user_time`；单列索引 `idx_note_create_time(create_time)` |
| `update_time` | 更新时间 | `datetime` | — | 合法日期时间 | 否 | — |

---

## user — 用户表

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 | 约束 |
| --- | --- | --- | --- | --- | --- | --- |
| `id` | 用户 ID | `int unsigned` | PK | 自增正整数 | 否 | `AUTO_INCREMENT`、`PRIMARY KEY` |
| `username` | 用户名 | `varchar(50)` | UK | 任意非空字符串 | 否 | 唯一键 `uk_user_username(username)` |
| `email` | 邮箱 | `varchar(191)` | UK | 合法邮箱地址 | 否 | 唯一键 `uk_user_email(email)` |
| `password` | BCrypt 密码哈希 | `varchar(100)` | — | BCrypt 哈希字符串 | 否 | 不存储明文 |
| `avatar` | 头像 URL | `varchar(255)` | — | URL 字符串 | 是 | `DEFAULT NULL` |
| `nickname` | 昵称 | `varchar(50)` | — | 任意字符串 | 是 | `DEFAULT NULL` |
| `bio` | 个人简介 | `varchar(500)` | — | 任意文本 | 是 | `DEFAULT NULL` |
| `role` | 角色 | `tinyint unsigned` | MUL | `0` = 普通用户，`1` = 管理员 | 否 | `DEFAULT 0`；单列索引 `idx_user_role(role)` |
| `create_time` | 创建时间 | `datetime` | — | 合法日期时间 | 否 | — |
| `update_time` | 更新时间 | `datetime` | — | 合法日期时间 | 否 | — |

---

## user_oauth_account — 第三方登录绑定表

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 | 约束 |
| --- | --- | --- | --- | --- | --- | --- |
| `id` | 主键 | `int unsigned` | PK | 自增正整数 | 否 | `AUTO_INCREMENT`、`PRIMARY KEY` |
| `user_id` | 本地用户 ID | `int unsigned` | FK / MUL | 引用 `user.id` | 否 | `FOREIGN KEY → user(id) ON UPDATE CASCADE`；单列索引 `idx_oauth_user_id(user_id)` |
| `provider` | 第三方提供方 | `varchar(32)` | UK | `google` / `github` 等 | 否 | 联合唯一键 `uk_oauth_provider_user(provider, provider_user_id)` |
| `provider_user_id` | 第三方平台用户唯一 ID | `varchar(191)` | UK | 由第三方平台决定 | 否 | 联合唯一键 `uk_oauth_provider_user(provider, provider_user_id)` |
| `provider_username` | 第三方用户名（如 GitHub login） | `varchar(100)` | — | 任意字符串 | 是 | `DEFAULT NULL` |
| `email` | 第三方返回邮箱 | `varchar(191)` | — | 合法邮箱地址 | 是 | `DEFAULT NULL` |
| `email_verified` | 第三方邮箱是否已验证 | `tinyint(1)` | — | `0` / `1` | 否 | `DEFAULT 0` |
| `avatar` | 第三方头像 URL | `varchar(255)` | — | URL 字符串 | 是 | `DEFAULT NULL` |
| `create_time` | 创建时间 | `datetime` | — | 合法日期时间 | 否 | — |
| `update_time` | 更新时间 | `datetime` | — | 合法日期时间 | 否 | — |

---

## 备注

- 所有表的字符集为 `utf8mb4`、排序规则为 `utf8mb4_0900_ai_ci`、引擎为 `InnoDB`。
- “键值”列同时包含主键 / 唯一键 / 外键 / 普通索引信息；约束列补充级联策略与默认值。
- `role` 取值依据项目铁律：`0 = 学生`，`1 = 管理员`，对应 JWT 中携带的 `role` 字段。
- 外键级联策略与 `docs/references/database-reference.md`、`docs/generated/db-schema.md` 保持一致；如发现不一致，以代码与 Flyway 迁移脚本为准。

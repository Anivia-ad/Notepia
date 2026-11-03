# queries.sql 数据库表结构

> 本文档由 `docs/references/数据库/queries.sql` 中的 DDL 解析整理而成，覆盖该 SQL 备份内出现的全部 MySQL 表（含 Flyway 迁移内部表）。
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

## 全局 ER 图

> 按陈氏（Chen）记法绘制：矩形=实体，菱形=联系，连线两端的 `1` / `n` 表示基数。
> 仅展示业务表与主要外键关系（省略 Flyway 内部表 `flyway_schema_history`）。
> 实体的字段详情见下方各表小节。

```mermaid
flowchart TB
    classDef entity fill:#ffffff,stroke:#5b9bd5,stroke-width:1.5px,color:#1f3a5f,font-weight:600
    classDef rel fill:#ffffff,stroke:#5b9bd5,stroke-width:1.5px,color:#1f3a5f

    %% 实体（矩形）
    user[user]:::entity
    course[course]:::entity
    note[note]:::entity
    comment[comment]:::entity
    session[ai_chat_session]:::entity
    message[ai_chat_message]:::entity
    oauth[user_oauth_account]:::entity

    %% 联系（菱形）
    R_publish{发布}:::rel
    R_comment{发表}:::rel
    R_note_has_comment{包含}:::rel
    R_own{拥有}:::rel
    R_relate{关联}:::rel
    R_session_has_msg{包含}:::rel
    R_bind{绑定}:::rel
    R_course_has_note{开设}:::rel

    %% user 为核心实体
    user ---|1| R_publish
    R_publish ---|n| note

    user ---|1| R_comment
    R_comment ---|n| comment

    user ---|1| R_own
    R_own ---|n| session

    user ---|1| R_bind
    R_bind ---|n| oauth

    %% course - note
    course ---|1| R_course_has_note
    R_course_has_note ---|n| note

    %% note - comment / ai_chat_session
    note ---|1| R_note_has_comment
    R_note_has_comment ---|n| comment

    note ---|1| R_relate
    R_relate ---|n| session

    %% ai_chat_session - ai_chat_message
    session ---|1| R_session_has_msg
    R_session_has_msg ---|n| message
```

联系一览（按陈氏记法读出）：

| 联系 | 实体 A | 基数 | 实体 B | 基数 | 对应外键 / 级联 |
| --- | --- | --- | --- | --- | --- |
| 发布 | `user` | 1 | `note` | n | `note.user_id` `ON DELETE RESTRICT` |
| 发表 | `user` | 1 | `comment` | n | `comment.user_id` `ON DELETE RESTRICT` |
| 包含 | `note` | 1 | `comment` | n | `comment.note_id` `ON DELETE CASCADE` |
| 拥有 | `user` | 1 | `ai_chat_session` | n | `ai_chat_session.user_id` `ON DELETE CASCADE` |
| 关联 | `note` | 1 | `ai_chat_session` | n | `ai_chat_session.note_id` `ON DELETE CASCADE` |
| 包含 | `ai_chat_session` | 1 | `ai_chat_message` | n | `ai_chat_message.session_id` `ON DELETE CASCADE` |
| 绑定 | `user` | 1 | `user_oauth_account` | n | `user_oauth_account.user_id` `ON UPDATE CASCADE` |
| 开设 | `course` | 1 | `note` | n | `note.course_id` `ON DELETE RESTRICT` |

关系速读：

- `user` 是核心实体，扇出到笔记 / 评论 / AI 会话 / 第三方账号四类附属数据。
- `course → note` 是 `RESTRICT`：仍有笔记的课程不可被直接删除。
- `note → comment / ai_chat_session` 是 `CASCADE`：删除笔记会带走其全部评论与 AI 会话；
  AI 会话再 `CASCADE` 到 `ai_chat_message`，实现笔记删除后的彻底清理。
- `user → ai_chat_session` 也是 `CASCADE`：用户被删除时其 AI 会话与消息也会一并清理（评论与笔记仍保留以维护历史）。
- `user_oauth_account.user_id` 仅声明 `ON UPDATE CASCADE`，未显式 `ON DELETE`，按 InnoDB 默认按 `RESTRICT` 处理。

---

## 关系模型

> 按教材关系模式 `R(A1, A2, …, An)` 的标准记法书写：`R` 为关系名，圆括号内为属性名，**主键属性以下划线标注**。
> ER → 关系模型 转换策略：本数据库不含 1:1、m:n 联系，全部为 1:n 联系，统一采用「方案二：联系并入 n 端」——
> 把 1 端主键作为外键写入 n 端关系，不再为联系单独建关系。
> Flyway 内部表 `flyway_schema_history` 不属于业务模型，已省略。

user(<u>id</u>, username, email, password, avatar, nickname, bio, role, create_time, update_time)

course(<u>id</u>, name, department, create_time, update_time)

note(<u>id</u>, title, content, user_id, course_id, view_count, create_time, update_time)

comment(<u>id</u>, note_id, user_id, content, create_time, update_time)

ai_chat_session(<u>id</u>, user_id, note_id, title, message_count, last_message_at, create_time, update_time)

ai_chat_message(<u>id</u>, session_id, role, content, status, create_time)

user_oauth_account(<u>id</u>, user_id, provider, provider_user_id, provider_username, email, email_verified, avatar, create_time, update_time)

外键来源（与 ER 图中各 1:n 联系一一对应）：

- `note.user_id` → `user.id`，`note.course_id` → `course.id`
- `comment.note_id` → `note.id`，`comment.user_id` → `user.id`
- `ai_chat_session.user_id` → `user.id`，`ai_chat_session.note_id` → `note.id`
- `ai_chat_message.session_id` → `ai_chat_session.id`
- `user_oauth_account.user_id` → `user.id`

候选键补充：

- `course` 关系除主键 `id` 外，存在候选键 `(name, department)`（联合唯一）。
- `user_oauth_account` 关系除主键 `id` 外，存在候选键 `(provider, provider_user_id)`（联合唯一）。
- `user` 关系除主键 `id` 外，`username`、`email` 各自构成候选键（单列唯一）。

参照完整性（与 ER 图一致）：

```mermaid
flowchart LR
    classDef tbl fill:#e8f1fb,stroke:#5b9bd5,stroke-width:1.5px,color:#1f3a5f,font-weight:600

    user[user]:::tbl
    course[course]:::tbl
    note[note]:::tbl
    comment[comment]:::tbl
    session[ai_chat_session]:::tbl
    message[ai_chat_message]:::tbl
    oauth[user_oauth_account]:::tbl

    note -->|"user_id<br/>DEL: RESTRICT<br/>UPD: CASCADE"| user
    note -->|"course_id<br/>DEL: RESTRICT<br/>UPD: CASCADE"| course
    comment -->|"note_id<br/>DEL: CASCADE<br/>UPD: CASCADE"| note
    comment -->|"user_id<br/>DEL: RESTRICT<br/>UPD: CASCADE"| user
    session -->|"user_id<br/>DEL: CASCADE<br/>UPD: CASCADE"| user
    session -->|"note_id<br/>DEL: CASCADE<br/>UPD: CASCADE"| note
    message -->|"session_id<br/>DEL: CASCADE<br/>UPD: CASCADE"| session
    oauth -->|"user_id<br/>DEL: RESTRICT(默认)<br/>UPD: CASCADE"| user
```

范式说明：

- 所有关系均以单值原子属性 + 单一自增主键建模，满足 1NF。
- 非主属性完全依赖于主键 `id`，无部分依赖，满足 2NF。
- 关系内不存在传递依赖（外键以 ID 表达，没有把 `course.name`、`user.username` 这类非键属性冗余到 `note` / `comment` 中），满足 3NF。
- `course` 的业务唯一性由复合候选键 `(name, department)` 表达，但仍以代理键 `id` 作主键，便于外键引用。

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
- 外键级联策略与 `docs/references/数据库/database-reference.md`、`docs/generated/db-schema.md` 保持一致；如发现不一致，以代码与 Flyway 迁移脚本为准。

---

## 实体属性图

> 按陈氏（Chen）记法逐表绘制：矩形=实体，椭圆=属性，主键属性以下划线标注，并用 `(PK)` / `(FK)` / `(UK)` 注明键类型。
> 椭圆采用 mermaid 的 stadium 形状 `([...])` 以近似 ER 图惯用的椭圆。

### user 实体

```mermaid
flowchart LR
    classDef entity fill:#e8f1fb,stroke:#5b9bd5,stroke-width:1.5px,color:#1f3a5f,font-weight:600
    classDef attr fill:#e7f3e0,stroke:#7fae5d,stroke-width:1px,color:#2c4f1d

    user[user]:::entity

    A1(["_id_ (PK)"]):::attr
    A2(["username (UK)"]):::attr
    A3(["email (UK)"]):::attr
    A4(["password"]):::attr
    A5(["avatar"]):::attr
    A6(["nickname"]):::attr
    A7(["bio"]):::attr
    A8(["role"]):::attr
    A9(["create_time"]):::attr
    A10(["update_time"]):::attr

    A1 --- user
    A2 --- user
    A3 --- user
    A4 --- user
    A5 --- user
    user --- A6
    user --- A7
    user --- A8
    user --- A9
    user --- A10
```

### course 实体

```mermaid
flowchart LR
    classDef entity fill:#e8f1fb,stroke:#5b9bd5,stroke-width:1.5px,color:#1f3a5f,font-weight:600
    classDef attr fill:#e7f3e0,stroke:#7fae5d,stroke-width:1px,color:#2c4f1d

    course[course]:::entity

    A1(["_id_ (PK)"]):::attr
    A2(["name (UK)"]):::attr
    A3(["department (UK)"]):::attr
    A4(["create_time"]):::attr
    A5(["update_time"]):::attr

    A1 --- course
    A2 --- course
    course --- A3
    course --- A4
    course --- A5
```

> `name` 与 `department` 共同构成联合唯一键 `uk_course_name_department(name, department)`。

### note 实体

```mermaid
flowchart LR
    classDef entity fill:#e8f1fb,stroke:#5b9bd5,stroke-width:1.5px,color:#1f3a5f,font-weight:600
    classDef attr fill:#e7f3e0,stroke:#7fae5d,stroke-width:1px,color:#2c4f1d

    note[note]:::entity

    A1(["_id_ (PK)"]):::attr
    A2(["title"]):::attr
    A3(["content"]):::attr
    A4(["user_id (FK)"]):::attr
    A5(["course_id (FK)"]):::attr
    A6(["view_count"]):::attr
    A7(["create_time"]):::attr
    A8(["update_time"]):::attr

    A1 --- note
    A2 --- note
    A3 --- note
    A4 --- note
    note --- A5
    note --- A6
    note --- A7
    note --- A8
```

### comment 实体

```mermaid
flowchart LR
    classDef entity fill:#e8f1fb,stroke:#5b9bd5,stroke-width:1.5px,color:#1f3a5f,font-weight:600
    classDef attr fill:#e7f3e0,stroke:#7fae5d,stroke-width:1px,color:#2c4f1d

    comment[comment]:::entity

    A1(["_id_ (PK)"]):::attr
    A2(["note_id (FK)"]):::attr
    A3(["user_id (FK)"]):::attr
    A4(["content"]):::attr
    A5(["create_time"]):::attr
    A6(["update_time"]):::attr

    A1 --- comment
    A2 --- comment
    A3 --- comment
    comment --- A4
    comment --- A5
    comment --- A6
```

### ai_chat_session 实体

```mermaid
flowchart LR
    classDef entity fill:#e8f1fb,stroke:#5b9bd5,stroke-width:1.5px,color:#1f3a5f,font-weight:600
    classDef attr fill:#e7f3e0,stroke:#7fae5d,stroke-width:1px,color:#2c4f1d

    session[ai_chat_session]:::entity

    A1(["_id_ (PK)"]):::attr
    A2(["user_id (FK)"]):::attr
    A3(["note_id (FK)"]):::attr
    A4(["title"]):::attr
    A5(["message_count"]):::attr
    A6(["last_message_at"]):::attr
    A7(["create_time"]):::attr
    A8(["update_time"]):::attr

    A1 --- session
    A2 --- session
    A3 --- session
    A4 --- session
    session --- A5
    session --- A6
    session --- A7
    session --- A8
```

### ai_chat_message 实体

```mermaid
flowchart LR
    classDef entity fill:#e8f1fb,stroke:#5b9bd5,stroke-width:1.5px,color:#1f3a5f,font-weight:600
    classDef attr fill:#e7f3e0,stroke:#7fae5d,stroke-width:1px,color:#2c4f1d

    message[ai_chat_message]:::entity

    A1(["_id_ (PK)"]):::attr
    A2(["session_id (FK)"]):::attr
    A3(["role"]):::attr
    A4(["content"]):::attr
    A5(["status"]):::attr
    A6(["create_time"]):::attr

    A1 --- message
    A2 --- message
    A3 --- message
    message --- A4
    message --- A5
    message --- A6
```

### user_oauth_account 实体

```mermaid
flowchart LR
    classDef entity fill:#e8f1fb,stroke:#5b9bd5,stroke-width:1.5px,color:#1f3a5f,font-weight:600
    classDef attr fill:#e7f3e0,stroke:#7fae5d,stroke-width:1px,color:#2c4f1d

    oauth[user_oauth_account]:::entity

    A1(["_id_ (PK)"]):::attr
    A2(["user_id (FK)"]):::attr
    A3(["provider (UK)"]):::attr
    A4(["provider_user_id (UK)"]):::attr
    A5(["provider_username"]):::attr
    A6(["email"]):::attr
    A7(["email_verified"]):::attr
    A8(["avatar"]):::attr
    A9(["create_time"]):::attr
    A10(["update_time"]):::attr

    A1 --- oauth
    A2 --- oauth
    A3 --- oauth
    A4 --- oauth
    A5 --- oauth
    oauth --- A6
    oauth --- A7
    oauth --- A8
    oauth --- A9
    oauth --- A10
```

> `provider` 与 `provider_user_id` 共同构成联合唯一键 `uk_oauth_provider_user(provider, provider_user_id)`。

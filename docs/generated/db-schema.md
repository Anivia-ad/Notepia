# 数据库 Schema 快照

## 目的
提供一份紧凑的当前实体与 schema 预期快照，便于 agent 快速查询。

## 何时阅读
在修改实体、SQL 或其他数据库相关文档之前阅读。

## 事实来源
由 `docs/references/console_13.sql`、`backend/src/main/java/org/backend/entity/*`、`application.yml` 和当前 mapper XML 整理得出。

## 最后更新
已于 2026-06-17 基于当前已提交 SQL 快照、Flyway 迁移、后端实体、Mapper XML、认证实现状态、AI 会话表和数据库视图更新。

## 当前数据源事实
- 数据库：MySQL
- 数据源 URL 中的 schema 名：`notes`
- 驼峰映射：已开启
- schema 快照文件：`docs/references/console_13.sql`
- 密码存储策略：`user.password` 只存 BCrypt 哈希
- 时间字段默认值：`create_time` 和 `update_time` 没有数据库默认值
- OAuth 账号绑定：`docs/references/console_13.sql` 仍未包含该表，但 `backend/src/main/resources/db/migration/V3__add_user_oauth_account_table.sql` 已新增 `user_oauth_account` Flyway 迁移脚本，`V4__simplify_user_oauth_account_table.sql` 已精简当前 MVP 未使用的预留列
- 数据库视图：`backend/src/main/resources/db/migration/V6__add_database_views.sql` 已新增 `v_note_list`、`v_comment_list`、`v_admin_note_stats`；`V7__add_admin_user_activity_view.sql` 已新增 `v_admin_user_activity`

## SQL 表快照

### `user`
| 列 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `id` | `INT UNSIGNED` | no | auto increment | 主键 |
| `username` | `VARCHAR(50)` | no | none | 唯一 |
| `email` | `VARCHAR(191)` | no | none | 用户邮箱，必填，建议唯一 |
| `password` | `VARCHAR(100)` | no | none | 只允许保存 BCrypt 密码哈希；不能存明文或 MD5 |
| `avatar` | `VARCHAR(255)` | yes | `NULL` | 头像 URL |
| `role` | `TINYINT UNSIGNED` | no | `0` | `0=普通用户/学生`，`1=管理员` |
| `create_time` | `DATETIME` | no | none | 由应用层写入 |
| `update_time` | `DATETIME` | no | none | 由应用层写入 |

索引：
- 主键：`id`
- 唯一：`uk_user_username(username)`
- 唯一：`uk_user_email(email)`
- 普通索引：`idx_user_role(role)`

### `user_oauth_account`（Flyway V3 新增，V4 已精简预留列）
| 列 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `id` | `INT UNSIGNED` | no | auto increment | 主键 |
| `user_id` | `INT UNSIGNED` | no | none | 关联本地用户 |
| `provider` | `VARCHAR(32)` | no | none | 第三方登录提供方，保存 JustAuth `source` 标识；首版至少支持 `google`、`github` |
| `provider_user_id` | `VARCHAR(191)` | no | none | 第三方平台用户唯一 ID |
| `provider_username` | `VARCHAR(100)` | yes | `NULL` | 第三方平台用户名，如 GitHub login |
| `email` | `VARCHAR(191)` | yes | `NULL` | 第三方平台返回的邮箱 |
| `email_verified` | `TINYINT(1)` | no | `0` | 第三方邮箱是否已验证 |
| `avatar` | `VARCHAR(255)` | yes | `NULL` | 第三方平台头像 URL |
| `create_time` | `DATETIME` | no | none | 由应用层写入 |
| `update_time` | `DATETIME` | no | none | 由应用层写入 |

索引：
- 主键：`id`
- 唯一：`uk_oauth_provider_user(provider, provider_user_id)`
- 普通索引：`idx_oauth_user(user_id)`

- 外键：
- `fk_oauth_user`：`user_id -> user.id`，`ON UPDATE CASCADE`，未显式声明 `ON DELETE`（按 InnoDB 默认视为限制删除）

说明：
- 该表已在 Flyway `V3__add_user_oauth_account_table.sql` 中声明，用于承接 JustAuth 登录成功后的第三方账号与本地 `user` 映射。
- Flyway `V4__simplify_user_oauth_account_table.sql` 已删除当前 MVP 未使用的 `display_name`、`access_token_encrypted`、`refresh_token_encrypted`、`expires_at` 预留列。
- 第三方登录成功后仍签发本项目 JWT，不使用 Better Auth 会话模型。

### `course`
| 列 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `id` | `INT UNSIGNED` | no | auto increment | 主键 |
| `name` | `VARCHAR(100)` | no | none | |
| `department` | `VARCHAR(100)` | no | none | |
| `create_time` | `DATETIME` | no | none | 由应用层写入 |
| `update_time` | `DATETIME` | no | none | 由应用层写入 |

索引：
- 主键：`id`
- 唯一：`uk_course_name_department(name, department)`

### `note`
| 列 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `id` | `INT UNSIGNED` | no | auto increment | 主键 |
| `title` | `VARCHAR(200)` | no | none | |
| `content` | `LONGTEXT` | no | none | Markdown 正文 |
| `user_id` | `INT UNSIGNED` | no | none | 作者 id |
| `course_id` | `INT UNSIGNED` | no | none | 课程 id |
| `view_count` | `INT UNSIGNED` | no | `0` | 总浏览量 |
| `create_time` | `DATETIME` | no | none | 由应用层写入 |
| `update_time` | `DATETIME` | no | none | 由应用层写入 |

索引：
- 主键：`id`
- 普通索引：`idx_note_course_time(course_id, create_time)`
- 普通索引：`idx_note_user_time(user_id, create_time)`
- 普通索引：`idx_note_create_time(create_time)`

外键：
- `fk_note_user`：`user_id -> user.id`，`ON DELETE RESTRICT`，`ON UPDATE CASCADE`
- `fk_note_course`：`course_id -> course.id`，`ON DELETE RESTRICT`，`ON UPDATE CASCADE`

### `comment`
| 列 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `id` | `INT UNSIGNED` | no | auto increment | 主键 |
| `note_id` | `INT UNSIGNED` | no | none | 笔记 id |
| `user_id` | `INT UNSIGNED` | no | none | 评论作者 id |
| `content` | `TEXT` | no | none | |
| `create_time` | `DATETIME` | no | none | 由应用层写入 |
| `update_time` | `DATETIME` | no | none | 由应用层写入 |

索引：
- 主键：`id`
- 普通索引：`idx_comment_note_time(note_id, create_time)`
- 普通索引：`idx_comment_user_time(user_id, create_time)`

外键：
- `fk_comment_note`：`note_id -> note.id`，`ON DELETE CASCADE`，`ON UPDATE CASCADE`
- `fk_comment_user`：`user_id -> user.id`，`ON DELETE RESTRICT`，`ON UPDATE CASCADE`

### `ai_chat_session`
| 列 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `id` | `INT UNSIGNED` | no | auto increment | 主键 |
| `user_id` | `INT UNSIGNED` | no | none | 会话所属用户 id |
| `note_id` | `INT UNSIGNED` | no | none | 关联笔记 id |
| `title` | `VARCHAR(100)` | yes | `NULL` | 会话标题 |
| `message_count` | `INT UNSIGNED` | no | `0` | 会话消息数量 |
| `last_message_at` | `DATETIME` | yes | `NULL` | 最后一条消息时间 |
| `create_time` | `DATETIME` | no | none | 由应用层写入 |
| `update_time` | `DATETIME` | no | none | 由应用层写入 |

索引：
- 主键：`id`
- 普通索引：`idx_ai_chat_session_user_note_time(user_id, note_id, last_message_at, id)`
- 普通索引：`idx_ai_chat_session_note(note_id)`

外键：
- `fk_ai_chat_session_user`：`user_id -> user.id`，`ON DELETE CASCADE`，`ON UPDATE CASCADE`
- `fk_ai_chat_session_note`：`note_id -> note.id`，`ON DELETE CASCADE`，`ON UPDATE CASCADE`

### `ai_chat_message`
| 列 | 类型 | 可空 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `id` | `INT UNSIGNED` | no | auto increment | 主键 |
| `session_id` | `INT UNSIGNED` | no | none | AI 会话 id |
| `role` | `VARCHAR(20)` | no | none | `user` 或 `assistant` |
| `content` | `LONGTEXT` | no | none | 消息内容 |
| `status` | `VARCHAR(20)` | no | none | `success` 或 `failed` |
| `create_time` | `DATETIME` | no | none | 由应用层写入 |

索引：
- 主键：`id`
- 普通索引：`idx_ai_chat_message_session_time(session_id, create_time, id)`

外键：
- `fk_ai_chat_message_session`：`session_id -> ai_chat_session.id`，`ON DELETE CASCADE`，`ON UPDATE CASCADE`

## SQL 视图快照

### `v_note_list`
来源表：`note`、`course`、`user`

| 列 | 说明 |
| --- | --- |
| `id` | 笔记 ID |
| `title` | 笔记标题 |
| `course_id` | 课程 ID |
| `course_name` | 课程名称 |
| `user_id` | 作者 ID |
| `username` | 作者用户名 |
| `view_count` | 浏览量 |
| `create_time` | 发布时间 |

### `v_comment_list`
来源表：`comment`、`user`

| 列 | 说明 |
| --- | --- |
| `id` | 评论 ID |
| `note_id` | 笔记 ID |
| `user_id` | 评论作者 ID |
| `username` | 评论作者用户名 |
| `content` | 评论内容 |
| `create_time` | 评论时间 |

### `v_admin_note_stats`
来源表：`course`、`note`

| 列 | 说明 |
| --- | --- |
| `course_id` | 课程 ID |
| `course_name` | 课程名称 |
| `note_count` | 课程下笔记数量 |
| `total_views` | 课程下笔记总浏览量 |

### `v_admin_user_activity`
来源表：`user`、`note`、`comment`

| 列 | 说明 |
| --- | --- |
| `user_id` | 用户 ID |
| `username` | 用户名 |
| `avatar` | 用户头像 |
| `note_count` | 用户发布的笔记数量 |
| `comment_count` | 用户发表的评论数量 |
| `total_views` | 用户笔记累计浏览量 |
| `activity_score` | 活跃度分数，计算规则为 `note_count * 3 + comment_count` |

## 实体快照

### `Course`
| 字段 | 类型 |
| --- | --- |
| `id` | `Integer` |
| `name` | `String` |
| `department` | `String` |
| `createTime` | `LocalDateTime` |
| `updateTime` | `LocalDateTime` |

### `Note`
| 字段 | 类型 |
| --- | --- |
| `id` | `Integer` |
| `title` | `String` |
| `content` | `String` |
| `userId` | `Integer` |
| `courseId` | `Integer` |
| `viewCount` | `Integer` |
| `createTime` | `LocalDateTime` |
| `updateTime` | `LocalDateTime` |

### `Comment`
| 字段 | 类型 |
| --- | --- |
| `id` | `Integer` |
| `noteId` | `Integer` |
| `userId` | `Integer` |
| `content` | `String` |
| `createTime` | `LocalDateTime` |
| `updateTime` | `LocalDateTime` |

### `User`
| 字段 | 类型 |
| --- | --- |
| `id` | `Integer` |
| `username` | `String` |
| `email` | `String` |
| `password` | `String (BCrypt hash)` |
| `avatar` | `String` |
| `role` | `Integer` |
| `createTime` | `LocalDateTime` |
| `updateTime` | `LocalDateTime` |

### `UserOauthAccount`
| 字段 | 类型 |
| --- | --- |
| `id` | `Integer` |
| `userId` | `Integer` |
| `provider` | `String` |
| `providerUserId` | `String` |
| `providerUsername` | `String` |
| `email` | `String` |
| `emailVerified` | `Boolean` |
| `avatar` | `String` |
| `createTime` | `LocalDateTime` |
| `updateTime` | `LocalDateTime` |

### `AiChatSession`
| 字段 | 类型 |
| --- | --- |
| `id` | `Integer` |
| `userId` | `Integer` |
| `noteId` | `Integer` |
| `title` | `String` |
| `messageCount` | `Integer` |
| `lastMessageAt` | `LocalDateTime` |
| `createTime` | `LocalDateTime` |
| `updateTime` | `LocalDateTime` |

### `AiChatMessage`
| 字段 | 类型 |
| --- | --- |
| `id` | `Integer` |
| `sessionId` | `Integer` |
| `role` | `String` |
| `content` | `String` |
| `status` | `String` |
| `createTime` | `LocalDateTime` |

## Mapper 快照
- `CourseMapper.findAll`
  - SQL：`select id, name, department, create_time, update_time from course`
- `NoteMapper.list`
  - SQL：联表查询 `note`、`course`、`user`，返回 `id`、`title`、`course_id`、`course_name`、`user_id`、`username`、`view_count`、`create_time`，按 `note.create_time desc, note.id desc` 排序，不选择 `note.content`
- `NoteMapper.insert`
  - SQL：插入 `title`、`content`、`user_id`、`course_id`、`view_count`、`create_time`、`update_time`，并通过 `useGeneratedKeys` 回填新笔记 `id`
- `CommentMapper.selectByNoteId`
  - SQL：联表查询 `comment`、`user`，返回 `id`、`note_id`、`user_id`、`username`、`content`、`create_time`，按 `comment.create_time asc, comment.id asc` 排序
- `CommentMapper.insert`
  - SQL：插入 `note_id`、`user_id`、`content`、`create_time`、`update_time`，并通过 `useGeneratedKeys` 回填新评论 `id`
- `CommentMapper.selectItemById`
  - SQL：按评论 `id` 联表查询 `comment`、`user`，返回单条 `CommentItemVO`
- `CourseMapper.countById`
  - SQL：按课程 `id` 统计数量，用于发布笔记前校验课程存在
- `AiChatSessionMapper.listByNoteAndUser`
  - SQL：按当前用户和当前笔记查询 AI 会话历史，按 `last_message_at desc, id desc` 排序
- `AiChatMessageMapper.selectBySessionId`
  - SQL：按会话查询完整消息历史，按 `create_time asc, id asc` 排序
- `AiChatMessageMapper.selectRecentSuccessful`
  - SQL：按会话查询最近成功消息窗口，用于 AI 会话记忆

## SQL 与代码不一致点
- SQL 时间字段没有默认值，因此后端写入必须显式设置 `create_time` 与 `update_time`。
- `GET /api/note`、`GET /api/note/{id}`、详情浏览量递增、`POST /api/user/note`、`GET /api/user/note/{id}/edit`、`PUT /api/user/note/{id}`、`DELETE /api/user/note/{id}`、`GET /api/note/{noteId}/comments`、`POST /api/user/comments` 和 `/api/user/note/{id}/ai/sessions/**` 已实现。
- 本地注册接口已落地，注册请求必须包含 `username`、`email`、`password`，后端写入默认头像和 `role = 0`。
- 基于 JustAuth 的 GitHub 第三方登录已落地；当前已有 `UserOauthAccount` 实体、Mapper XML、OAuth 登录 Service、后端授权 / 回调 / ticket 交换接口和前端 `/oauth/callback` 页面。

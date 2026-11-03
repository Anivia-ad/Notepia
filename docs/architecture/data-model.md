# 数据模型

## 目的
记录目标产品数据模型，以及该目标与当前已提交后端实体之间的差距。

## 何时阅读
在修改实体、MyBatis 映射、schema SQL 或统计查询之前先读这里。

## 事实来源
项目约束、[console_13.sql](../references/console_13.sql)、[notepia.sql](../references/notepia.sql)、`backend/src/main/resources/db/migration/V1__init_schema.sql`、`backend/src/main/java/org/backend/entity/*`、当前 Mapper XML 与 `application.yml`。

## 最后更新
已于 2026-06-17 按当前代码实体、Flyway 迁移、已提交 SQL 快照、认证实现状态、AI 会话表和数据库视图重新对齐。`AGENTS.md` 提到的 `sheme.sql` 当前未在仓库中找到；现有可核对的 schema 快照为 `docs/references/console_13.sql`、`docs/references/notepia.sql`、`backend/src/main/resources/db/migration/V1__init_schema.sql` 至 `V7__add_admin_user_activity_view.sql`。

## SQL Schema 现实
当前提交的 [console_13.sql](../references/console_13.sql) 与 Flyway 基线脚本定义了四张基础 MySQL 表：
- `user`
- `course`
- `note`
- `comment`

后续 Flyway 迁移继续补充了第三方登录绑定表、AI 会话表和 3 个数据库视图。当前主要数据库对象包括：
- 基础表：`user`、`course`、`note`、`comment`
- 认证扩展表：`user_oauth_account`
- AI 表：`ai_chat_session`、`ai_chat_message`
- 视图：`v_note_list`、`v_comment_list`、`v_admin_note_stats`、`v_admin_user_activity`

这份 SQL 与当前 Java 实体已经基本对齐。
- SQL 主键与外键使用 `INT UNSIGNED`
- `create_time` 和 `update_time` 是 `DATETIME NOT NULL`，没有数据库默认值或自动更新时间行为

## 数据库视图
Flyway `V6__add_database_views.sql` 和 `V7__add_admin_user_activity_view.sql` 已新增 4 个 MySQL 视图，用于把常见联表查询沉淀为可复用的数据库层逻辑视图：

| 视图 | 来源表 | 用途 |
| --- | --- | --- |
| `v_note_list` | `note`、`course`、`user` | 笔记列表展示，包含课程名称、作者、浏览量和发布时间 |
| `v_comment_list` | `comment`、`user` | 评论列表展示，包含评论作者和评论时间 |
| `v_admin_note_stats` | `course`、`note` | 后台课程维度笔记数量和浏览量统计 |
| `v_admin_user_activity` | `user`、`note`、`comment` | 后台活跃用户排行统计，包含笔记数、评论数、浏览量和活跃度分数 |

当前业务代码仍主要通过 MyBatis XML 直接联表查询；这些视图作为数据库设计与后续查询复用对象保留，不改变现有 API 行为。

## 目标最小表结构
- `user(id, username, email, password, avatar, role)`
- `user_oauth_account(id, user_id, provider, provider_user_id, provider_username, email, email_verified, avatar, create_time, update_time)`
- `course(id, name, department)`
- `note(id, title, content, user_id, course_id, view_count, create_time)`
- `comment(id, note_id, user_id, content, create_time)`

密码说明：
- 字段名仍保持 `user.password`，但实际保存值应为 BCrypt 哈希，而不是明文。
- 通过 JustAuth 第三方登录自动创建的本地用户也必须落到 `user` 表，默认 `role = 0`。
- 第三方账号与本地用户的绑定关系应放入 `user_oauth_account`，用 `provider + provider_user_id` 唯一定位同一个第三方账号。

## 当前实体现实
- `Course` 与预期结构较为接近，包含 `createTime` 和 `updateTime`。
- `Comment` 包含 `id`、`noteId`、`userId`、`content`、`createTime`、`updateTime`。
- `Note` 当前包含 `id`、`title`、`content`、`userId`、`courseId`、`viewCount`、`createTime`、`updateTime`。
- `User` 当前使用目标中的数值型 `role`，包含必填 `email`，并且包含 `createTime` 与 `updateTime`。

## 关键 SQL 与实体不一致点
- SQL 中已有外键和索引策略；当前 `NoteMapper.list` 已覆盖笔记列表所需的 `note`、`course`、`user` 联表读取。
- 当前已实现笔记列表、笔记详情、浏览量递增、笔记创建、编辑和删除 Mapper；评论侧也已新增 `CommentMapper.selectByNoteId`、`CommentMapper.insert` 与 `CommentMapper.selectItemById`。
- 当前 SQL 快照仍未包含 `user_oauth_account` 表，但 Flyway 已新增 `V3__add_user_oauth_account_table.sql` 和 `V4__simplify_user_oauth_account_table.sql`；当前代码已补齐基于 JustAuth 的 GitHub 登录实体、Mapper、Service 与接口。

## 映射规则
- 数据库字段使用下划线命名。
- Java 字段使用驼峰命名。
- MyBatis 已开启 underscore-to-camel-case。

## 后续对齐说明
- `User.password` 应按 BCrypt 哈希字符串处理，并通过 `PasswordEncoder.matches(...)` 校验，而不是在 SQL 侧做明文比对。
- 本地注册必须显式写入 `username`、`email`、BCrypt 密码哈希、默认头像、`role = 0`、`create_time` 与 `update_time`。
- 第三方登录不采用 Better Auth 的会话 / 表结构；目标方案为 JustAuth 负责第三方授权与用户信息标准化，本项目后端负责本地用户映射和 JWT 签发。
- 首版 `google` / `github` 第三方登录成功后，如果 `user_oauth_account` 已存在则复用关联的 `user_id`；如果不存在则创建本地学生用户和绑定记录。
- 由于 SQL 没有时间戳默认值，插入和更新流程必须显式写入 `create_time` 与 `update_time`。
- Story 2.3 已实现笔记详情，并继续沿用 `courseId` 与 `viewCount` 字段；详情访问当前会先递增 `view_count`，再返回最新详情数据。
- Story 3.1 发布笔记接口已复用现有 `Note` 字段，插入时显式写入 `user_id`、`course_id`、`view_count = 0`、`create_time` 和 `update_time`；当前仍需测试或手工验收。
- Story 2.4 浏览量递增已在当前详情接口中落地；后续后台统计只需复用 `note.view_count` 口径。
- 除非用户明确要求，不要新增附件表或对象存储元数据表。

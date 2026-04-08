# 数据模型

## 目的
记录目标产品数据模型，以及该目标与当前已提交后端实体之间的差距。

## 何时阅读
在修改实体、MyBatis 映射、schema SQL 或统计查询之前先读这里。

## 事实来源
项目约束、[DB_SECHEME.sql](../references/DB_SECHEME.sql)、`backend/src/main/java/org/backend/entity/*` 与 `application.yml`。

## 最后更新
schema 源文件已于 2026-04-03 统一命名为 `DB_SECHEME.sql`。

## SQL Schema 现实
当前提交的 [DB_SECHEME.sql](../references/DB_SECHEME.sql) 定义了四张明确的 MySQL 表：
- `user`
- `course`
- `note`
- `comment`

这份 SQL 比当前 Java 实体更接近目标 MVP 模型。
- SQL 主键与外键使用 `INT UNSIGNED`
- `create_time` 和 `update_time` 是 `DATETIME NOT NULL`，没有数据库默认值或自动更新时间行为

## 目标最小表结构
- `user(id, username, password, avatar, role)`
- `course(id, name, department)`
- `note(id, title, content, user_id, course_id, view_count, create_time)`
- `comment(id, note_id, user_id, content, create_time)`

密码说明：
- 字段名仍保持 `user.password`，但实际保存值应为 BCrypt 哈希，而不是明文。

## 当前实体现实
- `Course` 与预期结构较为接近，包含 `createTime` 和 `updateTime`。
- `Comment` 包含 `id`、`noteId`、`userId`、`content`、`createTime`、`updateTime`。
- `Note` 当前包含 `id`、`title`、`content`、`userId`、`createTime`、`updateTime`，但缺少 `courseId` 与 `viewCount`。
- `User` 当前使用 `isAdmin` 而不是目标中的数值型 `role`，并且包含 `creaTime` 而不是 `createTime`。

## 关键 SQL 与实体不一致点
- SQL 中的规范角色字段是 `user.role`，但 Java `User` 仍使用 `isAdmin`。
- SQL 中 `note.user_id` 和 `comment.user_id` 是 `INT UNSIGNED`，但 Java `Note.userId` 当前却是 `String`。
- SQL 中 `note` 已经包含 `course_id` 和 `view_count`，但 Java `Note` 尚未体现。
- SQL 中已有外键和索引策略，但当前仓库文档与 mapper 覆盖还未完全跟上。

## 映射规则
- 数据库字段使用下划线命名。
- Java 字段使用驼峰命名。
- MyBatis 已开启 underscore-to-camel-case。

## 后续对齐说明
- 一旦实现认证，优先把 `User` 收敛到 `role` 模型，而不是继续保留布尔型管理员标记。
- 一旦实现认证，`User.password` 应按 BCrypt 哈希字符串处理，并通过 `PasswordEncoder.matches(...)` 校验，而不是在 SQL 侧做明文比对。
- 由于 SQL 没有时间戳默认值，插入和更新流程必须显式写入 `create_time` 与 `update_time`。
- 一旦实现按课程浏览和详情统计，需要把 `courseId` 与 `viewCount` 补齐到笔记存储和映射层。
- 除非用户明确要求，不要新增附件表或对象存储元数据表。

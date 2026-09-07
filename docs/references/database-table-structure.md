# 数据库表结构表格

来源文件：`docs/references/queries.sql`

`comment` 表用于保存用户在笔记详情页发布的评论内容。每条评论都关联一篇笔记和一个评论用户，笔记删除时对应评论会随外键规则级联删除。

<div align="center">表 4-1 comment 表结构</div>

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 |
| --- | --- | --- | --- | --- | --- |
| id | 评论ID | int unsigned | PRIMARY KEY | > 0，自增长 | NOT NULL |
| note_id | 笔记ID | int unsigned | FOREIGN KEY，INDEX | > 0，必须对应 note.id | NOT NULL |
| user_id | 评论用户ID | int unsigned | FOREIGN KEY，INDEX | > 0，必须对应 user.id | NOT NULL |
| content | 评论内容 | text | 无 | 文本内容，最大约 65,535 字节 | NOT NULL |
| create_time | 创建时间 | datetime | INDEX | 1000-01-01 00:00:00 至 9999-12-31 23:59:59 | NOT NULL |
| update_time | 更新时间 | datetime | 无 | 1000-01-01 00:00:00 至 9999-12-31 23:59:59 | NOT NULL |

`course` 表用于维护课程基础信息，是笔记分类和课程维度浏览的基础数据。课程名称和院系组成唯一约束，避免同一院系下出现重复课程。

<div align="center">表 4-2 course 表结构</div>

| 字段名      | 描述      | 数据类型     | 键值        | 取值范围                                   | 允许空否 |
| ----------- | --------- | ------------ | ----------- | ------------------------------------------ | -------- |
| id          | 课程ID    | int unsigned | PRIMARY KEY | > 0，自增长                                | NOT NULL |
| name        | 课程名称  | varchar(100) | UNIQUE KEY  | 长度 1-100；与 department 组合唯一         | NOT NULL |
| department  | 院系/学院 | varchar(100) | UNIQUE KEY  | 长度 1-100；与 name 组合唯一               | NOT NULL |
| create_time | 创建时间  | datetime     | 无          | 1000-01-01 00:00:00 至 9999-12-31 23:59:59 | NOT NULL |
| update_time | 更新时间  | datetime     | 无          | 1000-01-01 00:00:00 至 9999-12-31 23:59:59 | NOT NULL |

`flyway_schema_history` 表由 Flyway 自动维护，用于记录数据库迁移脚本的执行历史、校验值、执行耗时和执行结果。业务代码通常不直接写入该表。

<div align="center">表 4-3 flyway_schema_history 表结构</div>

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 |
| --- | --- | --- | --- | --- | --- |
| installed_rank | 安装顺序 | int | PRIMARY KEY | 整数，通常按迁移执行顺序递增 | NOT NULL |
| version | 迁移版本 | varchar(50) | 无 | 长度 0-50 | NULL |
| description | 迁移描述 | varchar(200) | 无 | 长度 1-200 | NOT NULL |
| type | 迁移类型 | varchar(20) | 无 | 长度 1-20，如 SQL、BASELINE | NOT NULL |
| script | 脚本名称 | varchar(1000) | 无 | 长度 1-1000 | NOT NULL |
| checksum | 脚本校验值 | int | 无 | 整数；基线记录可为空 | NULL |
| installed_by | 执行用户 | varchar(100) | 无 | 长度 1-100 | NOT NULL |
| installed_on | 执行时间 | timestamp | DEFAULT CURRENT_TIMESTAMP | 默认当前时间戳 | NOT NULL |
| execution_time | 执行耗时 | int | 无 | 整数，Flyway 通常记录毫秒数 | NOT NULL |
| success | 是否执行成功 | tinyint(1) | INDEX | 0 或 1 | NOT NULL |

`note` 表用于保存校园 Markdown 笔记的核心内容。每篇笔记关联作者和课程，并记录浏览量，是公开浏览、详情展示、编辑删除和评论互动的主表。

<div align="center">表 4-4 note 表结构</div>

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 |
| --- | --- | --- | --- | --- | --- |
| id | 笔记ID | int unsigned | PRIMARY KEY | > 0，自增长 | NOT NULL |
| title | 笔记标题 | varchar(200) | 无 | 长度 1-200 | NOT NULL |
| content | Markdown正文 | longtext | 无 | Markdown 文本，最大约 4GB | NOT NULL |
| user_id | 作者ID | int unsigned | FOREIGN KEY，INDEX | > 0，必须对应 user.id | NOT NULL |
| course_id | 课程ID | int unsigned | FOREIGN KEY，INDEX | > 0，必须对应 course.id | NOT NULL |
| view_count | 浏览量 | int unsigned | DEFAULT 0 | >= 0，默认 0 | NOT NULL |
| create_time | 创建时间 | datetime | INDEX | 1000-01-01 00:00:00 至 9999-12-31 23:59:59 | NOT NULL |
| update_time | 更新时间 | datetime | 无 | 1000-01-01 00:00:00 至 9999-12-31 23:59:59 | NOT NULL |

`user` 表用于保存本地用户账号信息、密码哈希、个人资料和角色。系统通过 `role` 字段区分普通用户和管理员，权限控制仍以后端校验为准。

<div align="center">表 4-5 user 表结构</div>

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 |
| --- | --- | --- | --- | --- | --- |
| id | 用户ID | int unsigned | PRIMARY KEY | > 0，自增长 | NOT NULL |
| username | 用户名 | varchar(50) | UNIQUE KEY | 长度 1-50，全表唯一 | NOT NULL |
| email | 邮箱 | varchar(191) | UNIQUE KEY | 长度 1-191，全表唯一 | NOT NULL |
| password | BCrypt密码哈希 | varchar(100) | 无 | 长度 1-100，保存 BCrypt 哈希 | NOT NULL |
| avatar | 头像URL | varchar(255) | 无 | 长度 0-255 | NULL |
| nickname | 昵称 | varchar(50) | 无 | 长度 0-50 | NULL |
| bio | 个人简介 | varchar(500) | 无 | 长度 0-500 | NULL |
| role | 用户角色 | tinyint unsigned | INDEX，DEFAULT 0 | 0=普通用户，1=管理员 | NOT NULL |
| create_time | 创建时间 | datetime | 无 | 1000-01-01 00:00:00 至 9999-12-31 23:59:59 | NOT NULL |
| update_time | 更新时间 | datetime | 无 | 1000-01-01 00:00:00 至 9999-12-31 23:59:59 | NOT NULL |

`user_oauth_account` 表用于保存第三方账号与本地用户之间的绑定关系。当前结构支持按第三方提供方和第三方用户 ID 唯一定位一个绑定账号。

<div align="center">表 4-6 user_oauth_account 表结构</div>

| 字段名 | 描述 | 数据类型 | 键值 | 取值范围 | 允许空否 |
| --- | --- | --- | --- | --- | --- |
| id | 主键 | int unsigned | PRIMARY KEY | > 0，自增长 | NOT NULL |
| user_id | 本地用户ID | int unsigned | FOREIGN KEY，INDEX | > 0，必须对应 user.id | NOT NULL |
| provider | 第三方提供方 | varchar(32) | UNIQUE KEY | google 或 github；与 provider_user_id 组合唯一 | NOT NULL |
| provider_user_id | 第三方平台用户唯一ID | varchar(191) | UNIQUE KEY | 长度 1-191；同一 provider 下唯一 | NOT NULL |
| provider_username | 第三方用户名 | varchar(100) | 无 | 长度 0-100，如 GitHub login | NULL |
| email | 第三方返回邮箱 | varchar(191) | 无 | 长度 0-191 | NULL |
| email_verified | 第三方邮箱是否已验证 | tinyint(1) | DEFAULT 0 | 0 或 1，默认 0 | NOT NULL |
| avatar | 第三方头像URL | varchar(255) | 无 | 长度 0-255 | NULL |
| create_time | 创建时间 | datetime | 无 | 1000-01-01 00:00:00 至 9999-12-31 23:59:59 | NOT NULL |
| update_time | 更新时间 | datetime | 无 | 1000-01-01 00:00:00 至 9999-12-31 23:59:59 | NOT NULL |

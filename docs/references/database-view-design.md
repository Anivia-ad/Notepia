# 视图设计

## 目的

为提高数据库访问安全性、简化多表联查操作，并为不同角色提供更清晰的数据视角，本系统在逻辑结构设计阶段规划了若干业务视图。视图的主要作用包括：一是屏蔽底层表结构细节，减少应用层重复编写复杂连接查询；二是对常用业务数据进行整合，便于前台页面展示和后台统计分析；三是通过限定字段范围，实现一定程度的数据隔离。结合“校园 Markdown 笔记社区”当前的业务需求，系统设计了以下几个关键视图。

## 1. 视图清单

表 5-3-1 视图清单

| 视图名 | 用途说明 | 基于的表 / 视图 |
| --- | --- | --- |
| `v_note_list` | 为前台笔记列表展示提供笔记、课程、作者等整合信息 | `note`、`course`、`user` |
| `v_comment_list` | 为笔记详情页评论区展示评论内容和评论作者信息 | `comment`、`user` |
| `v_admin_note_stats` | 为后台管理端提供按课程统计的笔记数量和浏览量信息 | `course`、`note` |
| `v_admin_user_activity` | 为后台管理端提供 Top 活跃用户排行统计信息 | `user`、`note`、`comment` |

## 2. 关键视图详解

### （1）“笔记列表”视图 `v_note_list`

该视图主要面向前台用户，用于展示笔记列表中的基础信息，避免应用层在每次查询笔记列表时重复连接笔记表、课程表和用户表。该视图的查询逻辑是：以笔记表 `note` 为核心，将其与课程表 `course` 按课程编号连接，再与用户表 `user` 按用户编号连接，从而得到每篇笔记对应的课程名称和作者用户名。

该视图包含的主要字段有：笔记编号、笔记标题、课程编号、课程名称、用户编号、作者用户名、浏览量和创建时间等。通过该视图，前台页面可以直接展示笔记列表所需的数据，例如标题、课程、作者、发布时间和浏览量。

视图结构如下：

```sql
CREATE OR REPLACE VIEW v_note_list AS
SELECT
  n.id,
  n.title,
  n.course_id,
  c.name AS course_name,
  n.user_id,
  u.username,
  n.view_count,
  n.create_time
FROM note n
JOIN course c ON n.course_id = c.id
JOIN user u ON n.user_id = u.id;
```

### （2）“评论列表”视图 `v_comment_list`

该视图主要用于笔记详情页的评论展示。评论本身存储在 `comment` 表中，但页面展示评论时不仅需要评论内容和评论时间，还需要展示评论作者的用户名。因此，该视图将评论表 `comment` 与用户表 `user` 进行连接，形成适合页面直接读取的评论展示数据。

该视图包含的主要字段有：评论编号、笔记编号、用户编号、评论作者用户名、评论内容和评论创建时间。通过该视图，系统可以更方便地查询某篇笔记下的评论列表，并在前端按照时间顺序展示讨论内容。

视图结构如下：

```sql
CREATE OR REPLACE VIEW v_comment_list AS
SELECT
  cm.id,
  cm.note_id,
  cm.user_id,
  u.username,
  cm.content,
  cm.create_time
FROM comment cm
JOIN user u ON cm.user_id = u.id;
```

### （3）“后台笔记统计”视图 `v_admin_note_stats`

该视图主要面向后台管理员，用于统计不同课程下的笔记数量和浏览量情况。后台仪表盘需要从课程维度观察内容建设情况，例如哪些课程下笔记较多、哪些课程的笔记浏览量较高。该视图以课程表 `course` 为基础，左连接笔记表 `note`，并按照课程进行分组统计。

该视图包含的主要字段有：课程编号、课程名称、笔记数量和总浏览量。这里使用左连接的原因是，即使某门课程暂时没有笔记，也可以保留在统计范围中，便于后台完整观察课程数据。

视图结构如下：

```sql
CREATE OR REPLACE VIEW v_admin_note_stats AS
SELECT
  c.id AS course_id,
  c.name AS course_name,
  COUNT(n.id) AS note_count,
  COALESCE(SUM(n.view_count), 0) AS total_views
FROM course c
LEFT JOIN note n ON n.course_id = c.id
GROUP BY c.id, c.name;
```

### （4）“后台用户活跃度”视图 `v_admin_user_activity`

该视图主要面向后台管理员，用于统计平台中的活跃用户排行。后台运营分析不仅需要知道平台整体笔记和评论数量，还需要识别哪些用户贡献内容较多、参与讨论较多。该视图以用户表 `user` 为基础，分别汇总用户发布的笔记数量、笔记累计浏览量和评论数量，并计算活跃度分数。

该视图的查询逻辑是：先按 `note.user_id` 对笔记表进行分组，统计每个用户的笔记数和总浏览量；再按 `comment.user_id` 对评论表进行分组，统计每个用户的评论数；最后将两个统计结果与用户表连接。活跃度分数采用 `note_count * 3 + comment_count` 的计算方式，使发布笔记的权重高于发表评论，更符合校园笔记社区中“内容贡献优先”的统计口径。

该视图包含的主要字段有：用户编号、用户名、头像、笔记数量、评论数量、总浏览量和活跃度分数。后台 Top 活跃用户接口可以直接基于该视图排序并限制返回数量。

视图结构如下：

```sql
CREATE OR REPLACE VIEW v_admin_user_activity AS
SELECT
  u.id AS user_id,
  u.username,
  u.avatar,
  COALESCE(ns.note_count, 0) AS note_count,
  COALESCE(cs.comment_count, 0) AS comment_count,
  COALESCE(ns.total_views, 0) AS total_views,
  COALESCE(ns.note_count, 0) * 3 + COALESCE(cs.comment_count, 0) AS activity_score
FROM user u
LEFT JOIN (
  SELECT
    user_id,
    COUNT(*) AS note_count,
    COALESCE(SUM(view_count), 0) AS total_views
  FROM note
  GROUP BY user_id
) ns ON ns.user_id = u.id
LEFT JOIN (
  SELECT
    user_id,
    COUNT(*) AS comment_count
  FROM comment
  GROUP BY user_id
) cs ON cs.user_id = u.id
WHERE ns.note_count IS NOT NULL OR cs.comment_count IS NOT NULL;
```

## 3. 小结

本项目视图设计主要围绕“前台展示”和“后台统计”两个方向展开。`v_note_list` 和 `v_comment_list` 用于简化前台页面的数据展示查询，`v_admin_note_stats` 用于支撑后台课程维度的数据统计，`v_admin_user_activity` 用于支撑后台活跃用户排行分析。通过这些视图，系统可以减少应用层重复编写多表连接 SQL，提高查询语义的清晰度，也便于后续维护和扩展。

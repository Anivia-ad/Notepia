SET NAMES utf8mb4;

START TRANSACTION;

INSERT INTO note (
    title,
    content,
    user_id,
    course_id,
    view_count,
    create_time,
    update_time
)
SELECT
    'Markdown 渲染能力完整演示',
    CONCAT(
'# Markdown 渲染能力完整演示

> 这是一篇用于测试笔记详情页 Markdown 渲染效果的示例笔记。它覆盖标题、列表、表格、引用、代码块、任务列表、链接和分隔线等常见语法。

## 1. 文本样式

普通文本可以直接书写。

**加粗文本** 用于强调重要概念。

*斜体文本* 可用于标注术语或补充说明。

也可以组合使用：**TCP 的可靠传输不是单一算法，而是一组 _反馈机制_。**

行内代码示例：`GET /api/note/{id}` 返回单篇笔记详情。

---

## 2. 有序列表

学习 Markdown 渲染时，可以按下面顺序检查：

1. 标题层级是否正确。
2. 段落间距是否自然。
3. 列表缩进是否清晰。
4. 代码块是否等宽展示。
5. 表格是否能正常排版。

## 3. 无序列表

笔记详情页至少需要展示：

- 标题
- 课程名称
- 作者
- 发布时间
- 浏览量
- Markdown 正文

## 4. 任务列表

- [x] 完成笔记列表页
- [x] 完成笔记详情接口
- [x] 完成 Markdown 正文渲染
- [ ] 接入评论列表
- [ ] 接入 AI 总结
- [ ] 接入 Markmap 思维导图

## 5. 表格

| 模块 | 技术选型 | 当前状态 |
| --- | --- | --- |
| 后端 | Spring Boot + MyBatis | 已接入基础接口 |
| 前端 | Vue + TypeScript + Element Plus | 已接入课程和笔记页面 |
| Markdown 渲染 | md-editor-v3 MdPreview | 用于详情页正文 |
| 思维导图 | Markmap.js | 后续 AI 总结 Story 实现 |

## 6. 代码块

Java 示例：

',
CHAR(96,96,96),
'java
@GetMapping("/{id}")
public Result detail(@PathVariable Integer id) {
    return noteService.detail(id);
}
',
CHAR(96,96,96),
'

TypeScript 示例：

',
CHAR(96,96,96),
'ts
export const getNoteDetail = (id: number) => {
  return get<NoteDetail>(`/note/${id}`);
}
',
CHAR(96,96,96),
'

SQL 示例：

',
CHAR(96,96,96),
'sql
select n.id,
       n.title,
       n.content,
       c.name as course_name,
       u.username
from note n
join course c on n.course_id = c.id
join user u on n.user_id = u.id
where n.id = #{id};
',
CHAR(96,96,96),
'

## 7. 引用块

> Markdown 的优势是结构清晰、纯文本可维护，并且非常适合技术类课程中的代码、命令、表格和知识点整理。

## 8. 链接

可以在笔记中引用资料，例如：

[Markdown 基础语法](https://www.markdownguide.org/basic-syntax/)

## 9. 学习总结

这条测试数据适合用来检查详情页是否正确处理：

- `#` 一级标题
- `##` 二级标题
- `-` 列表
- `|` 表格
- 三个反引号代码块
- `>` 引用
- `[text](url)` 链接

如果这些内容都能正确显示，说明笔记详情页的 Markdown 渲染链路基本可用。'
    ),
    u.id,
    c.id,
    128,
    '2026-04-15 10:00:00',
    '2026-04-15 10:00:00'
FROM
    (SELECT id FROM user ORDER BY id LIMIT 1) u
CROSS JOIN
    (SELECT id FROM course ORDER BY id LIMIT 1) c;

COMMIT;

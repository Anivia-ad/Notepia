# Mermaid 渲染演示笔记

这是一篇用于测试 Markdown + Mermaid 渲染链路的演示笔记。目标是确认笔记详情页在保留普通 Markdown 展示能力的同时，可以把 `mermaid` 代码块渲染为 SVG 图。

## 1. 流程图

下面的流程图用于模拟用户从笔记列表进入详情页并阅读正文的过程：

```mermaid
flowchart TD
  A[打开笔记列表] --> B{选择一篇笔记}
  B -->|点击详情| C[进入笔记详情页]
  C --> D[加载 Markdown 正文]
  D --> E{包含 Mermaid 代码块?}
  E -->|是| F[渲染为 SVG 图]
  E -->|否| G[按普通 Markdown 展示]
  F --> H[用户阅读笔记]
  G --> H
```

## 2. 时序图

下面的时序图用于描述前端详情页加载单篇笔记的基础链路：

```mermaid
sequenceDiagram
  participant User as 用户
  participant Page as NoteDetailView
  participant API as note.ts
  participant Server as 后端接口

  User->>Page: 打开 /notes/:id
  Page->>API: getNoteDetail(id)
  API->>Server: GET /api/note/{id}
  Server-->>API: Result.success(noteDetail)
  API-->>Page: 返回正文与元信息
  Page->>Page: MdPreview 渲染 Markdown
  Page-->>User: 展示正文、代码块和 Mermaid 图
```

## 3. 普通 Markdown 对照

- Mermaid 图应当显示为图形，而不是普通代码块。
- TypeScript 代码块仍应保持代码块样式。
- 标题、列表、引用和表格应保持原有 Markdown 渲染效果。

> 如果本段引用、上方列表、下方表格和代码块都能正常显示，说明 Mermaid 接入没有破坏基础 Markdown 渲染。

| 验收项 | 预期结果 |
| --- | --- |
| flowchart | 显示流程图 SVG |
| sequenceDiagram | 显示时序图 SVG |
| 普通代码块 | 保持代码块样式 |
| 普通 Markdown | 保持原渲染效果 |

## 4. 非 Mermaid 代码块

```ts
const markdown = '```mermaid\\nflowchart TD\\n  A --> B\\n```'

console.log(markdown)
```

## 5. 验收结论记录

手工验收时，可以把这篇内容导入发布页或写入测试笔记正文，然后打开 `/notes/:id` 检查详情页展示效果。

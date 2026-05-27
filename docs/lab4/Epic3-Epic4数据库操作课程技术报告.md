# Epic 3 与 Epic 4 数据库操作课程技术报告

## 摘要

本报告基于校园 Markdown 笔记社区当前代码实现，整理 Epic 3“笔记创作与 Markdown 导入能力”和 Epic 4“评论互动能力”中与数据库操作有关的功能。报告重点说明数据插入、删除、更新和查询在各模块中的实现方式，包括 Controller 入口、Service 业务校验、MyBatis Mapper 调用、XML SQL 语句、缓存失效和前端接口触发路径。

Epic 3 主要围绕 `note` 表完成笔记发布、编辑回显、编辑保存、删除和个人笔记合集查询；同时通过 `course` 表校验课程是否存在。Epic 4 主要围绕 `comment` 表完成评论列表查询和评论发布；同时通过 `note` 表校验目标笔记是否存在，并通过 `user` 表联表查询评论作者信息。两个 Epic 的数据库访问均保持在后端 Service + Mapper 层，前端只负责调用接口和展示结果。

**关键词**：Spring Boot、MyBatis、MySQL、Markdown 笔记、评论互动、CRUD、数据库操作

## 一、项目背景与报告范围

### 1.1 项目背景

本项目是一个校园 Markdown 笔记分享社区。系统采用前后端分离架构：

- 后端：Java、Spring Boot、MyBatis、MySQL。
- 前端：Vue 3、TypeScript、Element Plus、`md-editor-v3`。
- 数据持久化：通过 MyBatis Mapper XML 访问 MySQL。
- 权限控制：用户端写接口通过 JWT 拦截器读取当前登录用户。

Epic 3 和 Epic 4 是项目内容闭环中的核心部分：Epic 3 解决“用户如何创建和管理笔记”，Epic 4 解决“用户如何围绕笔记进行评论互动”。这两个 Epic 都直接涉及数据库的增删改查操作。

### 1.2 报告范围

本报告整理以下 Story 中与数据库操作直接相关的功能：

| Epic | Story | 数据库操作重点 |
| --- | --- | --- |
| Epic 3 | Story 3.1 笔记发布接口 | 插入 `note`，查询 `course` |
| Epic 3 | Story 3.2 笔记编辑与归属校验 | 查询 `note`，更新 `note`，查询 `course` |
| Epic 3 | Story 3.3 笔记删除与归属校验 | 查询 `note.user_id`，删除 `note` |
| Epic 3 | Story 3.4 前端笔记发布页面 | 调用笔记新增接口，触发后端插入 |
| Epic 3 | Story 3.5 Markdown 文件导入 | 前端读取文件，不直接操作数据库，最终复用发布接口入库 |
| Epic 4 | Story 4.1 评论列表查询 | 查询 `comment`，联表 `user` |
| Epic 4 | Story 4.2 评论发布能力 | 插入 `comment`，查询 `note`，查询新评论展示数据 |

不属于本报告重点的内容包括后台管理 Epic、AI 能力、OAuth 登录和个人中心安全设置等模块。

## 二、数据库表设计

### 2.1 `note` 表

`note` 表保存用户发布的 Markdown 笔记，是 Epic 3 的核心数据表。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | `INT UNSIGNED` | 笔记主键，自增 |
| `title` | `VARCHAR(200)` | 笔记标题 |
| `content` | `LONGTEXT` | Markdown 正文 |
| `user_id` | `INT UNSIGNED` | 作者 ID，关联 `user.id` |
| `course_id` | `INT UNSIGNED` | 课程 ID，关联 `course.id` |
| `view_count` | `INT UNSIGNED` | 浏览量，新建时为 0 |
| `create_time` | `DATETIME` | 创建时间，由应用层写入 |
| `update_time` | `DATETIME` | 更新时间，由应用层写入 |

相关外键：

- `note.user_id -> user.id`，用于判断笔记作者。
- `note.course_id -> course.id`，用于判断笔记所属课程。

### 2.2 `course` 表

`course` 表保存课程信息。Epic 3 发布和编辑笔记时，需要校验用户提交的 `courseId` 是否真实存在。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | `INT UNSIGNED` | 课程主键 |
| `name` | `VARCHAR(100)` | 课程名称 |
| `department` | `VARCHAR(100)` | 所属院系 |
| `create_time` | `DATETIME` | 创建时间 |
| `update_time` | `DATETIME` | 更新时间 |

### 2.3 `comment` 表

`comment` 表保存笔记评论，是 Epic 4 的核心数据表。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | `INT UNSIGNED` | 评论主键，自增 |
| `note_id` | `INT UNSIGNED` | 所属笔记 ID，关联 `note.id` |
| `user_id` | `INT UNSIGNED` | 评论用户 ID，关联 `user.id` |
| `content` | `TEXT` | 评论内容 |
| `create_time` | `DATETIME` | 创建时间，由应用层写入 |
| `update_time` | `DATETIME` | 更新时间，由应用层写入 |

相关外键：

- `comment.note_id -> note.id`，并设置 `ON DELETE CASCADE`。删除笔记时，对应评论由数据库级联删除。
- `comment.user_id -> user.id`，用于展示评论作者。

### 2.4 `user` 表

`user` 表在本报告中主要用于两类操作：

1. 通过 JWT 当前登录态得到 `user.id`，作为新笔记或新评论的作者 ID。
2. 在列表查询中联表读取 `username`，用于展示笔记作者或评论作者。

## 三、数据库操作总体流程

Epic 3 和 Epic 4 的数据库操作都遵循同一条后端调用链：

```mermaid
flowchart LR
    A["Vue 页面或组件"] --> B["frontend/src/api/*.ts"]
    B --> C["Spring Controller"]
    C --> D["ServiceImpl 业务校验"]
    D --> E["MyBatis Mapper 接口"]
    E --> F["Mapper XML SQL"]
    F --> G["MySQL 数据表"]
```

写操作的共同特点：

- 前端不传作者 ID，作者 ID 统一由后端从 `UserContextHolder` 获取。
- Service 层先做参数、登录态、资源存在性和归属校验。
- Mapper XML 只负责 SQL 执行，不承载权限逻辑。
- 写入、更新、删除成功后清理相关缓存，避免列表和统计数据出现旧值。

读操作的共同特点：

- 公开读接口可以不登录，例如评论列表。
- 需要展示作者或课程名称时，Mapper XML 使用 `join` 联表查询。
- 需要校验资源存在时，Service 会先通过轻量查询确认记录存在。

## 四、Epic 3 笔记创作与 Markdown 导入数据库操作

### 4.1 Story 3.1：发布笔记的数据插入

#### 功能说明

登录用户在发布页填写标题、课程和 Markdown 正文后，前端调用 `POST /api/user/note`。后端将数据写入 `note` 表，并返回新笔记 ID。

#### 调用链路

| 层级 | 实现文件 | 作用 |
| --- | --- | --- |
| 前端 API | `frontend/src/api/note.ts` | `createNote(data)` 调用 `/user/note` |
| Controller | `UserNoteController.java` | 接收 `NoteCreateRequest` |
| Service | `NoteServiceImpl.java` | 校验登录用户、课程存在性并构造 `Note` |
| Mapper | `NoteMapper.java` | 声明 `insert(Note note)` |
| SQL | `NoteMapper.xml` | 执行 `insert into note` |
| 辅助查询 | `CourseMapper.xml` | 执行 `select count(1) from course where id = #{id}` |

#### 数据库操作

发布笔记前先查询课程是否存在：

```sql
select count(1)
from course
where id = #{id}
```

课程存在后插入笔记：

```sql
insert into note(
    title,
    content,
    user_id,
    course_id,
    view_count,
    create_time,
    update_time
)
values (
    #{title},
    #{content},
    #{userId},
    #{courseId},
    #{viewCount},
    #{createTime},
    #{updateTime}
)
```

#### 实现重点

`NoteServiceImpl.create()` 是发布笔记的核心方法。它先通过 `requireCurrentUserId()` 获取当前登录用户 ID，再调用 `courseMapper.countById()` 校验课程是否存在，最后构造 `Note` 实体并调用 `noteMapper.insert(note)` 入库。

该插入 SQL 开启了 `useGeneratedKeys="true"` 和 `keyProperty="id"`，因此 MyBatis 会把数据库生成的新主键回填到 `note.id`。Service 层再用这个 ID 构造 `NoteCreateResponse` 返回给前端，用于跳转笔记详情页。

### 4.2 Story 3.2：编辑笔记的数据查询与更新

#### 功能说明

编辑笔记分为两个数据库阶段：

1. 编辑回显：查询笔记详情，显示原标题、正文和课程。
2. 保存编辑：校验作者归属后更新标题、正文、课程和更新时间。

#### 调用链路

| 操作 | 前端函数 | 后端接口 | Service 方法 | Mapper SQL |
| --- | --- | --- | --- | --- |
| 编辑回显 | `getNoteEditDetail(id)` | `GET /api/user/note/{id}/edit` | `editDetail(id)` | `selectById` |
| 保存编辑 | `updateNote(id, data)` | `PUT /api/user/note/{id}` | `update(id, request)` | `selectUserIdById`、`countById`、`update` |

#### 数据库查询：编辑回显

编辑回显复用笔记详情查询，但不会递增浏览量：

```sql
select n.id,
       n.title,
       n.content,
       n.course_id,
       c.name as course_name,
       n.user_id,
       u.username,
       n.view_count,
       n.create_time,
       n.update_time
from note n
join course c on n.course_id = c.id
join user u on n.user_id = u.id
where n.id = #{id}
```

该 SQL 同时读取笔记、课程名和作者名，便于前端一次性回显完整信息。

#### 数据库查询：作者归属校验

保存编辑前，Service 层先查询笔记作者：

```sql
select user_id
from note
where id = #{id}
```

如果查询结果为空，说明笔记不存在；如果 `user_id` 与当前登录用户 ID 不一致，则拒绝编辑。

#### 数据库更新：保存编辑

作者校验和课程存在性校验通过后，执行更新：

```sql
update note
set title = #{title},
    content = #{content},
    course_id = #{courseId},
    update_time = #{updateTime}
where id = #{id}
```

#### 实现重点

编辑能力的关键不是简单更新数据，而是把“谁能更新”放在后端 Service 层判断。前端隐藏编辑按钮只能改善体验，真正的安全边界在 `NoteServiceImpl.update()`：

- `selectUserIdById(id)` 判断笔记是否存在以及作者是谁。
- 当前登录用户不是作者时抛出“无权限编辑该笔记”。
- `courseMapper.countById(courseId)` 避免把笔记更新到不存在的课程下。
- `noteMapper.update(note)` 只更新允许修改的字段，不修改 `user_id` 和 `view_count`。

### 4.3 Story 3.3：删除自己笔记的数据删除

#### 功能说明

用户可以在个人中心删除自己发布的笔记。删除接口为 `DELETE /api/user/note/{id}`。

#### 调用链路

| 层级 | 实现文件 | 作用 |
| --- | --- | --- |
| 前端 API | `frontend/src/api/note.ts` | `deleteNote(id)` 调用 `/user/note/{id}` |
| Controller | `UserNoteController.java` | 接收删除请求 |
| Service | `NoteServiceImpl.java` | 校验笔记存在和作者归属 |
| Mapper | `NoteMapper.java` | 声明 `deleteById(Integer id)` |
| SQL | `NoteMapper.xml` | 执行 `delete from note where id = #{id}` |

#### 数据库查询：删除前归属校验

```sql
select user_id
from note
where id = #{id}
```

该查询用于判断：

- 笔记是否存在。
- 当前登录用户是否为笔记作者。

#### 数据库删除

```sql
delete from note
where id = #{id}
```

由于 `comment.note_id` 外键设置了 `ON DELETE CASCADE`，删除笔记时该笔记下的评论也会由数据库自动级联删除。

#### 实现重点

`NoteServiceImpl.delete()` 对删除操作做了三层保护：

1. 校验 ID 必须是正整数。
2. 查询 `note.user_id`，确认笔记存在。
3. 比较当前用户 ID 与笔记作者 ID，只允许作者删除。

删除成功后，Service 清理笔记列表、搜索、评论列表、后台统计、个人中心统计和用户合集等缓存。这样删除后的笔记不会继续出现在前台列表、搜索结果或个人中心中。

### 4.4 Story 3.4：发布页面触发的数据写入

Story 3.4 本身主要是前端页面实现，不直接写数据库。它通过 `frontend/src/api/note.ts` 的 `createNote()` 触发 Story 3.1 的后端新增逻辑：

```ts
export const createNote = (data: NoteCreateRequest) =>
  post<NoteCreateResponse, NoteCreateRequest>('/user/note', data)
```

页面提交的数据字段包括：

- `title`：笔记标题。
- `content`：Markdown 正文。
- `courseId`：所属课程 ID。

数据库真正的插入仍由后端 `NoteServiceImpl.create()` 和 `NoteMapper.xml` 完成。

### 4.5 Story 3.5：Markdown 导入与数据库关系

Markdown 文件导入采用前端 `FileReader` 实现。该功能本身不直接访问数据库，流程是：

1. 前端校验文件扩展名和大小。
2. 使用 `FileReader.readAsText(file, 'UTF-8')` 读取本地 Markdown 文本。
3. 将读取到的内容回填到发布页编辑器。
4. 用户点击发布后，复用 `POST /api/user/note` 写入 `note` 表。

因此，Story 3.5 的数据库操作边界非常清晰：导入只是编辑器内容来源，持久化仍由发布接口完成，项目没有引入对象存储、附件表或文件上传表。

### 4.6 Epic 3 其他查询：个人笔记合集

Epic 3 还包含用户笔记合集查询能力，接口为 `GET /api/user/note/collections`。该接口用于按课程统计当前用户的笔记数量、总浏览量和最近发布时间。

对应 SQL：

```sql
select n.course_id as courseId,
       c.name as courseName,
       c.department,
       count(n.id) as noteCount,
       sum(n.view_count) as totalViews,
       max(n.create_time) as latestNoteTime
from note n
join course c on n.course_id = c.id
where n.user_id = #{userId}
group by n.course_id, c.name, c.department
order by latestNoteTime desc, n.course_id desc
```

该查询体现了 MyBatis XML 在复杂统计和联表查询中的优势：业务层只传入当前用户 ID，SQL 层负责按课程聚合。

## 五、Epic 4 评论互动数据库操作

### 5.1 Story 4.1：评论列表查询

#### 功能说明

用户进入笔记详情页后，前端组件会查询该笔记下的评论列表。接口为 `GET /api/note/{noteId}/comments`，该接口公开可访问，不要求登录。

#### 调用链路

| 层级 | 实现文件 | 作用 |
| --- | --- | --- |
| 前端组件 | `NoteCommentsSection.vue` | 加载并展示评论 |
| 前端 API | `frontend/src/api/comment.ts` | `getNoteComments(noteId)` |
| Controller | `CommentController.java` | 接收公开评论查询请求 |
| Service | `CommentServiceImpl.java` | 校验笔记存在并读取评论 |
| Mapper | `CommentMapper.java` | 声明 `selectByNoteId(noteId)` |
| SQL | `CommentMapper.xml` | 联表查询评论与作者 |

#### 数据库查询：笔记存在性校验

评论列表查询前，Service 先调用 `noteMapper.selectUserIdById(noteId)`：

```sql
select user_id
from note
where id = #{id}
```

这个查询虽然返回的是作者 ID，但在评论模块中主要用于确认目标笔记是否存在。不存在时直接返回业务错误，避免查询无意义评论数据。

#### 数据库查询：评论列表

```sql
select c.id,
       c.note_id,
       c.user_id,
       u.username,
       c.content,
       c.create_time
from comment c
join user u on c.user_id = u.id
where c.note_id = #{noteId}
order by c.create_time asc, c.id asc
```

#### 实现重点

评论列表查询属于典型的联表查找：

- 主表是 `comment`，筛选条件是 `comment.note_id`。
- 联表 `user`，读取评论作者用户名。
- 排序使用 `create_time asc, id asc`，保证评论按发布时间稳定展示。
- 返回对象是 `CommentItemVO`，只包含前端展示所需字段。

`CommentServiceImpl.listByNoteId()` 使用 `@Cacheable(cacheNames = "note:comments", key = "'noteId:' + #noteId")` 缓存评论列表，减少详情页重复打开时的数据库查询压力。

### 5.2 Story 4.2：发表评论的数据插入

#### 功能说明

登录用户可以在笔记详情页发表评论。接口为 `POST /api/user/comments`，请求体包含 `noteId` 和 `content`。评论作者不由前端传入，而是由后端当前登录态决定。

#### 调用链路

| 层级 | 实现文件 | 作用 |
| --- | --- | --- |
| 前端组件 | `NoteCommentsSection.vue` | 输入评论并提交 |
| 前端 API | `frontend/src/api/comment.ts` | `createComment(data)` |
| Controller | `UserCommentController.java` | 接收评论发布请求 |
| Service | `CommentServiceImpl.java` | 校验登录、笔记存在、评论内容 |
| Mapper | `CommentMapper.java` | 插入评论并查询新评论展示对象 |
| SQL | `CommentMapper.xml` | `insert`、`selectItemById` |

#### 数据库查询：目标笔记是否存在

```sql
select user_id
from note
where id = #{id}
```

发表评论前必须确认目标笔记存在。这样可以避免向不存在的 `note_id` 写入评论，也能在业务层返回更清晰的错误提示。

#### 数据库插入：写入评论

```sql
insert into comment (
    note_id,
    user_id,
    content,
    create_time,
    update_time
)
values (
    #{noteId},
    #{userId},
    #{content},
    #{createTime},
    #{updateTime}
)
```

该 SQL 同样使用 `useGeneratedKeys="true"` 和 `keyProperty="id"`，插入成功后 MyBatis 会把新评论 ID 回填到 `comment.id`。

#### 数据库查询：读取新评论展示对象

插入成功后，Service 会立即查询新评论：

```sql
select c.id,
       c.note_id,
       c.user_id,
       u.username,
       c.content,
       c.create_time
from comment c
join user u on c.user_id = u.id
where c.id = #{id}
```

这样前端可以得到带作者用户名的新评论对象，而不需要自己拼接展示字段。

#### 实现重点

`CommentServiceImpl.create()` 的实现重点包括：

- 通过 `UserContextHolder.getUserId()` 获取评论作者。
- 校验 `noteId` 为正整数。
- 通过 `noteMapper.selectUserIdById(noteId)` 校验目标笔记存在。
- 使用 `StrUtil.trim()` 去除评论内容首尾空白。
- 空评论直接拒绝，不写入数据库。
- 调用 `commentMapper.insert(comment)` 插入评论。
- 插入后调用 `commentMapper.selectItemById(comment.getId())` 查询展示对象。
- 清理评论列表和后台统计相关缓存。

## 六、增删改查操作汇总

### 6.1 新增操作

| 功能 | 表 | Mapper 方法 | SQL 类型 | 说明 |
| --- | --- | --- | --- | --- |
| 发布笔记 | `note` | `NoteMapper.insert` | `insert` | 写入标题、正文、作者、课程、浏览量和时间 |
| 发表评论 | `comment` | `CommentMapper.insert` | `insert` | 写入笔记 ID、用户 ID、内容和时间 |

### 6.2 查询操作

| 功能 | 表 | Mapper 方法 | SQL 类型 | 说明 |
| --- | --- | --- | --- | --- |
| 校验课程存在 | `course` | `CourseMapper.countById` | `select count` | 发布和编辑笔记前使用 |
| 编辑回显 | `note`、`course`、`user` | `NoteMapper.selectById` | `select join` | 查询笔记详情、课程名和作者名 |
| 笔记作者校验 | `note` | `NoteMapper.selectUserIdById` | `select` | 编辑、删除和评论前校验资源 |
| 用户笔记合集 | `note`、`course` | `NoteMapper.getCollectionsByUserId` | `select join group by` | 按课程聚合用户笔记数据 |
| 评论列表 | `comment`、`user` | `CommentMapper.selectByNoteId` | `select join` | 查询某篇笔记下的评论 |
| 新评论展示 | `comment`、`user` | `CommentMapper.selectItemById` | `select join` | 插入评论后返回完整展示对象 |

### 6.3 更新操作

| 功能 | 表 | Mapper 方法 | SQL 类型 | 说明 |
| --- | --- | --- | --- | --- |
| 编辑笔记 | `note` | `NoteMapper.update` | `update` | 更新标题、正文、课程和更新时间 |

本报告范围内 Epic 4 暂无普通用户评论更新功能。

### 6.4 删除操作

| 功能 | 表 | Mapper 方法 | SQL 类型 | 说明 |
| --- | --- | --- | --- | --- |
| 删除自己的笔记 | `note` | `NoteMapper.deleteById` | `delete` | 仅作者可删除，评论由外键级联删除 |

本报告范围内 Epic 4 不包含普通用户删除评论功能；管理员删除评论属于 Epic 5。

## 七、模块实现重点分析

### 7.1 Controller 层：只负责接收请求和返回统一结果

Epic 3 的用户笔记接口集中在 `UserNoteController`：

- `POST /api/user/note`：发布笔记。
- `GET /api/user/note/{id}/edit`：编辑回显。
- `PUT /api/user/note/{id}`：保存编辑。
- `DELETE /api/user/note/{id}`：删除笔记。
- `GET /api/user/note/collections`：查询用户笔记合集。

Epic 4 的评论接口分为公开读和登录写：

- `CommentController` 提供 `GET /api/note/{noteId}/comments`。
- `UserCommentController` 提供 `POST /api/user/comments`。

Controller 层不直接操作数据库，而是调用 Service 层。

### 7.2 Service 层：数据库操作前的业务校验中心

Service 层是数据库操作安全性的核心：

- `NoteServiceImpl.create()`：插入笔记前校验课程存在。
- `NoteServiceImpl.update()`：更新笔记前校验笔记存在、作者归属和课程存在。
- `NoteServiceImpl.delete()`：删除笔记前校验笔记存在和作者归属。
- `CommentServiceImpl.listByNoteId()`：查询评论前校验笔记存在。
- `CommentServiceImpl.create()`：插入评论前校验登录用户、目标笔记和评论内容。

这种设计把权限和业务规则统一放在后端，避免前端绕过按钮或直接调用接口时造成越权操作。

### 7.3 Mapper 层：通过 XML 明确 SQL

项目优先使用 MyBatis XML 编写 SQL。Epic 3 和 Epic 4 的 SQL 具有以下特点：

- 简单新增、更新、删除直接写在对应 Mapper XML 中。
- 查询展示数据时使用联表，避免 Service 层手工组装课程名、用户名等字段。
- 复杂聚合查询使用 `group by`，例如用户笔记合集统计。
- 插入操作通过 `useGeneratedKeys` 回填自增主键。

### 7.4 缓存一致性处理

当前后端已经引入 Spring Cache。写操作完成后，相关缓存会同步失效：

- 发布笔记后清理笔记列表、搜索、后台统计、个人中心统计、我的笔记和合集缓存。
- 编辑笔记后清理笔记列表、搜索、后台统计、个人中心和后台评论筛选相关缓存。
- 删除笔记后清理笔记列表、搜索、该笔记评论列表、后台统计、个人中心和后台评论相关缓存。
- 发表评论后清理该笔记评论列表、后台统计和后台评论列表缓存。

这说明数据库写操作不仅要关注 SQL 成功，还要关注读模型是否能看到最新数据。

## 八、关键业务时序

### 8.1 发布笔记时序

```mermaid
sequenceDiagram
    participant Page as 发布页
    participant Api as note.ts
    participant Controller as UserNoteController
    participant Service as NoteServiceImpl
    participant CourseMapper as CourseMapper
    participant NoteMapper as NoteMapper
    participant DB as MySQL

    Page->>Api: createNote(title, content, courseId)
    Api->>Controller: POST /api/user/note
    Controller->>Service: create(request)
    Service->>CourseMapper: countById(courseId)
    CourseMapper->>DB: select count(1) from course
    DB-->>Service: 课程存在
    Service->>NoteMapper: insert(note)
    NoteMapper->>DB: insert into note
    DB-->>NoteMapper: 回填新笔记 ID
    Service-->>Controller: NoteCreateResponse(id)
    Controller-->>Page: 返回新笔记 ID
```

### 8.2 编辑笔记时序

```mermaid
sequenceDiagram
    participant Page as 编辑页
    participant Controller as UserNoteController
    participant Service as NoteServiceImpl
    participant NoteMapper as NoteMapper
    participant CourseMapper as CourseMapper
    participant DB as MySQL

    Page->>Controller: GET /api/user/note/{id}/edit
    Controller->>Service: editDetail(id)
    Service->>NoteMapper: selectById(id)
    NoteMapper->>DB: 查询笔记详情
    DB-->>Service: 笔记、课程、作者信息
    Service-->>Page: 回显数据

    Page->>Controller: PUT /api/user/note/{id}
    Controller->>Service: update(id, request)
    Service->>NoteMapper: selectUserIdById(id)
    NoteMapper->>DB: 查询作者 ID
    DB-->>Service: user_id
    Service->>CourseMapper: countById(courseId)
    CourseMapper->>DB: 查询课程是否存在
    DB-->>Service: count
    Service->>NoteMapper: update(note)
    NoteMapper->>DB: update note
```

### 8.3 评论发布时序

```mermaid
sequenceDiagram
    participant Section as 评论组件
    participant Api as comment.ts
    participant Controller as UserCommentController
    participant Service as CommentServiceImpl
    participant NoteMapper as NoteMapper
    participant CommentMapper as CommentMapper
    participant DB as MySQL

    Section->>Api: createComment(noteId, content)
    Api->>Controller: POST /api/user/comments
    Controller->>Service: create(request)
    Service->>NoteMapper: selectUserIdById(noteId)
    NoteMapper->>DB: 查询笔记是否存在
    DB-->>Service: 查询结果
    Service->>CommentMapper: insert(comment)
    CommentMapper->>DB: insert into comment
    DB-->>CommentMapper: 回填新评论 ID
    Service->>CommentMapper: selectItemById(id)
    CommentMapper->>DB: join user 查询展示数据
    DB-->>Service: CommentItemVO
    Service-->>Controller: 新评论
    Controller-->>Section: 发布成功
```

## 九、测试与验证情况

根据现有技术报告和代码事实，Epic 3 与 Epic 4 已完成前后端主链路联调。重点验证内容如下：

| 模块 | 验证点 | 状态 |
| --- | --- | --- |
| 发布笔记 | 登录用户提交标题、正文、课程后，`note` 表生成新记录并返回 ID | 已完成 |
| 编辑笔记 | 作者可回显并更新自己的笔记，非作者被拒绝 | 已完成 |
| 删除笔记 | 作者可删除自己的笔记，非作者被拒绝 | 已完成 |
| Markdown 导入 | 前端读取 `.md` / `.markdown` 后回填编辑器，最终通过发布接口入库 | 已完成 |
| 评论列表 | 打开笔记详情页可以查询并展示评论列表 | 已完成 |
| 评论发布 | 登录用户可发表评论，成功后评论列表刷新 | 已完成 |

当前报告生成过程执行的是文档整理，没有修改 Java、Vue、Mapper XML 或数据库 schema，因此未重新运行后端或前端测试命令。

## 十、存在风险与改进建议

1. 普通用户评论删除不在 Epic 4 当前范围内，后续若开放该能力，需要补充 `comment.user_id` 归属校验。
2. 当前编辑笔记会清理多类缓存，策略偏稳妥但粒度较粗；后续可按具体笔记 ID 和用户 ID 进一步细化。
3. Markdown 导入只做前端读取，适合当前课程项目 MVP；如果未来支持附件管理，需要新增文件表、存储策略和权限模型。
4. 评论列表按时间正序返回，适合轻量讨论；如果评论量增大，应补充分页查询，避免单篇热门笔记一次加载过多评论。

## 十一、各 Story 数据库操作总结

### 11.1 Story 3.1 发布笔记接口总结

Story 3.1 是 Epic 3 的数据库写入起点，负责把用户填写的标题、Markdown 正文和课程归属保存到 `note` 表。前端通过 `createNote()` 调用 `POST /api/user/note`，后端由 `UserNoteController` 接收请求，再进入 `NoteServiceImpl.create()`。Service 层不会相信前端传来的作者信息，而是从 `UserContextHolder` 获取当前登录用户 ID，作为 `note.user_id`。写入前还会调用 `CourseMapper.countById(courseId)` 查询 `course` 表，确认课程真实存在，避免笔记关联到无效课程。校验通过后，系统构造 `Note` 实体，写入 `title`、`content`、`userId`、`courseId`、`viewCount = 0`、`createTime` 和 `updateTime`，再通过 `NoteMapper.insert()` 执行 `insert into note`。Mapper XML 使用 `useGeneratedKeys` 回填自增主键，后端把新笔记 ID 返回给前端用于跳转详情页。该 Story 的数据库重点是“先查课程，再插入笔记”，并且作者、时间、初始浏览量都由后端生成。插入成功后还会清理列表、搜索、统计和个人中心缓存，保证新数据能被后续查询及时看到。

### 11.2 Story 3.2 笔记编辑与归属校验总结

Story 3.2 负责编辑自己的笔记，数据库操作由“查询回显”和“保存更新”两部分组成。回显时，前端调用 `GET /api/user/note/{id}/edit`，后端 `NoteServiceImpl.editDetail()` 通过 `NoteMapper.selectById(id)` 联表查询 `note`、`course` 和 `user`，返回标题、正文、课程、作者和时间信息。该查询只用于编辑，不递增 `view_count`。保存时，前端调用 `PUT /api/user/note/{id}`，Service 层先执行 `NoteMapper.selectUserIdById(id)` 查询 `note.user_id`，用来判断笔记是否存在以及当前用户是否为作者。非作者不能继续更新。作者校验通过后，再用 `CourseMapper.countById(courseId)` 确认新课程存在，最后调用 `NoteMapper.update(note)` 更新 `title`、`content`、`course_id` 和 `update_time`。该 SQL 不更新 `user_id`、`view_count` 和 `create_time`，可以防止编辑请求篡改作者、浏览量和创建时间。这个 Story 的实现重点是权限校验放在 Service 层，字段更新范围放在 Mapper XML 中控制。更新完成后会清理笔记列表、搜索、个人中心和后台相关缓存，使修改后的内容能在后续页面和查询结果中正确展示。

### 11.3 Story 3.3 笔记删除与归属校验总结

Story 3.3 是 Epic 3 中的数据库删除功能，目标是让用户只能删除自己发布的笔记。前端通过 `deleteNote(id)` 请求 `DELETE /api/user/note/{id}`，后端进入 `NoteServiceImpl.delete()`。删除前，Service 层先校验 ID 必须为正整数，再调用 `NoteMapper.selectUserIdById(id)` 查询 `note.user_id`。如果查询不到记录，说明笔记不存在；如果查询到的作者 ID 与当前登录用户 ID 不一致，则返回无权限错误，不执行删除。只有笔记存在且当前用户是作者时，后端才调用 `NoteMapper.deleteById(id)`，执行 `delete from note where id = #{id}`。该设计保证删除权限不依赖前端按钮，而由后端数据库查询结果决定。数据库层面，`comment.note_id` 外键关联 `note.id` 并设置 `ON DELETE CASCADE`，因此删除笔记后，对应评论会自动级联删除，避免留下无主评论。删除成功后，系统会清理笔记列表、搜索、该笔记评论、后台统计、个人中心和后台评论相关缓存，保证旧数据不会继续被页面读取。该 Story 的数据库实现可以概括为“先查询归属，再执行删除，最后清理缓存”，既保证了安全性，也保证了删除后的数据一致性。

### 11.4 Story 3.4 前端笔记发布页面总结

Story 3.4 主要是前端发布页面，但它是新增笔记数据库操作的入口。页面不直接连接数据库，也不写 SQL，而是负责收集将要进入 `note` 表的字段，包括标题、课程 ID 和 Markdown 正文。用户在 `/note/publish` 页面填写内容后，前端通过 `createNote()` 提交到 `POST /api/user/note`，后续由 Story 3.1 的后端链路完成课程校验和 `insert into note`。从分层角度看，Story 3.4 负责交互和请求组织，Story 3.1 负责可信校验和数据库插入。发布页会通过课程选择框提供课程 ID，通过 Markdown 编辑器维护正文，通过表单校验减少空标题、空正文等无效请求，但这些都只是前端校验，不能替代后端校验。页面中的草稿暂存和取消清理也只影响浏览器本地状态，不写入数据库。只有用户点击发布，并且后端接口成功执行后，数据才成为 `note` 表中的正式记录。该 Story 的数据库意义在于把用户输入稳定转换为结构化请求，并在插入成功后接收新笔记 ID，跳转详情页展示刚刚保存的数据。

### 11.5 Story 3.5 Markdown 文件导入总结

Story 3.5 实现 Markdown 文件导入，它和数据库的关系是“间接入库”。导入动作本身不访问后端，也不执行 SQL，而是在前端使用 `FileReader` 读取本地 `.md` 或 `.markdown` 文件。用户选择文件后，页面先校验扩展名、文件大小和内容是否为空，再调用 `FileReader.readAsText(file, 'UTF-8')` 读取文本，并把内容回填到 Markdown 编辑器。如果标题为空，还可以根据文件名推导标题。此时数据只存在于前端表单状态中，并没有写入 MySQL。只有用户确认内容、选择课程并点击发布后，系统才复用 `POST /api/user/note`，把导入的文本作为 `note.content` 插入 `note` 表。该 Story 的数据库边界非常明确：没有新增文件表，没有服务端上传，没有对象存储，也没有单独的导入 SQL。它把“文件导入”简化为“编辑器内容来源”，最终仍由发布笔记接口完成持久化。这样的设计适合当前 MVP，既提高了 Markdown 内容录入效率，又避免引入附件生命周期、文件权限和存储清理等额外复杂度。

### 11.6 Story 4.1 评论列表查询总结

Story 4.1 是 Epic 4 的主要查询功能，负责读取某篇笔记下的评论列表。前端评论组件在笔记详情页加载时调用 `getNoteComments(noteId)`，请求 `GET /api/note/{noteId}/comments`。该接口是公开读接口，不要求登录，因此游客也能查看评论。后端进入 `CommentServiceImpl.listByNoteId(noteId)` 后，先校验 `noteId` 为正整数，再调用 `NoteMapper.selectUserIdById(noteId)` 查询 `note` 表，确认目标笔记存在。虽然该方法返回作者 ID，但在这里主要用于存在性校验，避免对不存在的笔记返回误导性的空评论列表。确认笔记存在后，系统调用 `CommentMapper.selectByNoteId(noteId)` 查询 `comment` 表，并联表 `user` 表读取评论作者用户名。SQL 使用 `where c.note_id = #{noteId}` 限定评论归属，并按 `create_time asc, id asc` 排序，让评论按发布时间稳定展示。结果映射为 `CommentItemVO`，只返回前端需要的展示字段。该 Story 不涉及插入、更新和删除，核心是“查笔记是否存在，再联表查询评论”。Service 还用 `@Cacheable` 按 `noteId` 缓存评论列表，后续发表评论或删除相关数据时再清理缓存。

### 11.7 Story 4.2 评论发布能力总结

Story 4.2 是 Epic 4 的评论新增功能。前端评论组件调用 `createComment(data)`，向 `POST /api/user/comments` 提交 `noteId` 和 `content`。该接口属于 `/api/user/**`，必须经过用户 JWT 拦截器，因此评论作者 ID 由后端从 `UserContextHolder` 获取，而不是由前端传入。`CommentServiceImpl.create()` 先校验当前用户，再校验 `noteId` 为正整数，并通过 `NoteMapper.selectUserIdById(noteId)` 查询 `note` 表，确认目标笔记存在。随后，系统对评论内容执行 `trim`，空内容直接拒绝，避免无意义文本入库。校验通过后，Service 构造 `Comment` 实体，设置 `noteId`、`userId`、`content`、`createTime` 和 `updateTime`，调用 `CommentMapper.insert(comment)` 执行 `insert into comment`。Mapper XML 使用 `useGeneratedKeys` 回填新评论 ID。插入后，Service 再调用 `CommentMapper.selectItemById(id)`，通过 `comment join user` 查询带用户名的新评论展示对象并返回给前端。该 Story 的数据库重点是“先查笔记，再插评论，再查展示对象”。发布成功后会清理评论列表、后台统计和后台评论筛选缓存，确保新增评论能立即体现在详情页和统计数据中。

## 十二、结论

Epic 3 和 Epic 4 已经形成了完整的内容生产与互动数据库闭环：用户可以把 Markdown 内容保存为 `note` 记录，后续可以查询、编辑和删除自己的笔记；其他用户可以围绕笔记查询评论并发表新评论。数据库操作通过 Spring Boot Service 层统一控制业务规则，通过 MyBatis XML 明确 SQL 实现，既保证了课程项目的可读性，也保证了权限校验和数据一致性。

从数据库操作角度看，Epic 3 覆盖了笔记数据的新增、查询、更新和删除，Epic 4 覆盖了评论数据的查询和新增。两者共同支撑了校园 Markdown 笔记社区从“发布内容”到“围绕内容互动”的核心业务流程。

# Epic 5 与 Epic 7 数据库操作课程技术报告

## 摘要

本报告基于现有技术报告和当前代码实现，整理校园 Markdown 笔记社区中 Epic 5“管理后台 MVP”和 Epic 7“P1 增强能力”里与数据库操作功能有关的内容。整理范围覆盖数据的插入、删除、更新和查找等操作，并重点说明这些操作在 Controller、Service、Mapper XML 和数据库表之间的实现方式。

Epic 5 主要围绕管理后台展开，数据库操作集中在管理员登录用户查询、后台统计聚合、笔记删除、评论查询与删除。Epic 7 主要围绕增强能力展开，数据库操作最完整的是后台课程 CRUD，同时包括后台图表统计、异常处理中的唯一约束与关联校验，以及拖拽式 Markdown 导入在最终发布阶段复用的笔记插入流程。

## 一、项目与数据库概况

### 1.1 项目技术栈

后端采用 Java、Spring Boot、MyBatis 和 MyBatis XML；前端采用 Vue 3、TypeScript、Element Plus 和 Vite。数据库使用 MySQL，后端通过 Mapper 接口与 XML SQL 完成数据访问。

### 1.2 主要数据表

| 数据表 | 作用 | Epic 5 / Epic 7 中的使用场景 |
| --- | --- | --- |
| `user` | 保存用户账号、密码哈希、邮箱、头像和角色 | 管理员登录查询、后台用户总数统计 |
| `course` | 保存课程名称与院系 | 后台课程 CRUD、课程分布统计、发布笔记前课程存在性校验 |
| `note` | 保存 Markdown 笔记正文、作者、课程、浏览量 | 后台笔记列表、笔记删除、统计笔记数量和浏览量、Markdown 导入后发布 |
| `comment` | 保存评论内容、评论作者和所属笔记 | 后台评论列表、评论删除、评论数量统计 |

### 1.3 数据库操作分层

项目中的数据库操作遵循以下调用链：

```mermaid
flowchart LR
    A["前端页面"] --> B["API 封装"]
    B --> C["Controller"]
    C --> D["Service"]
    D --> E["Mapper 接口"]
    E --> F["Mapper XML SQL"]
    F --> G["MySQL 数据库"]
```

Controller 负责接收请求和返回 `Result`；Service 负责业务校验、事务控制、缓存清理和调用 Mapper；Mapper XML 负责实际 SQL，包括 `select`、`insert`、`update`、`delete` 和聚合统计。

## 二、数据库操作功能总览

| Epic | Story | 数据库操作重点 |
| --- | --- | --- |
| Epic 5 | Story 5.1 后台路由与布局 | 后台登录时查询 `user`，根据 `username` 读取密码哈希和 `role` 判断管理员身份 |
| Epic 5 | Story 5.2 后台统计接口与仪表盘 | 聚合查询 `user`、`note`、`comment`，联表 `course` 和 `note` 统计课程笔记分布与浏览量 |
| Epic 5 | Story 5.3 管理员删除笔记 | 查询 `note.user_id` 判断笔记存在，删除 `note`，关联 `comment` 由数据库外键级联删除 |
| Epic 5 | Story 5.4 管理员删除评论 | 联表查询 `comment`、`note`、`user` 生成后台评论列表，查询评论所属 `note_id`，删除 `comment` |
| Epic 7 | Story 7.1 后台课程 CRUD | 查询 `course` 分页列表和院系列表，插入 `course`，更新 `course`，删除前查询 `note.course_id` 关联数量，再删除 `course` |
| Epic 7 | Story 7.2 更丰富的后台图表 | 复用后台统计查询，聚合 `user`、`note`、`comment`，联表 `course` 和 `note` 生成课程维度图表数据 |
| Epic 7 | Story 7.3 全局异常处理优化 | 处理 `course` 唯一约束冲突，更新前查询课程名称院系重复，删除前查询 `note` 关联数量 |
| Epic 7 | Story 7.4 拖拽式 Markdown 导入 | 前端读取文件不直接操作数据库，最终发布时查询 `course` 并插入 `note` |

## 三、Epic 5 数据库操作实现

### 3.1 Story 5.1 后台登录中的用户查找

后台登录接口为 `POST /api/admin/login`。管理员输入用户名和密码后，后端通过用户名查询 `user` 表，获得用户密码哈希和角色。

核心数据库操作是查找：

| 操作 | 实现说明 |
| --- | --- |
| 查询用户 | 根据 `username` 查询 `user` 表中的账号记录 |
| 校验角色 | 查询结果中的 `role` 必须为 `1`，表示管理员 |
| 校验密码 | 查询结果中的 `password` 是 BCrypt 哈希，由 Service 层使用 `PasswordEncoder.matches()` 校验 |

该模块不直接修改数据库。它的关键点是把“是否允许进入后台”的判断建立在数据库中的 `user.role` 字段上，而不是只依赖前端路由。

### 3.2 Story 5.2 后台统计接口与仪表盘

后台统计接口为 `GET /api/admin/stats`。该接口通过 `AdminStatsServiceImpl.getStats()` 调用 `AdminMapper`，从多张业务表中聚合后台首页需要展示的数据。

数据库查询集中在 `AdminMapper.xml`：

| Mapper 方法 | SQL 功能 | 数据来源 |
| --- | --- | --- |
| `countUsers()` | 统计用户总数 | `user` |
| `countNotes()` | 统计笔记总数 | `note` |
| `countComments()` | 统计评论总数 | `comment` |
| `sumNoteViews()` | 统计全部笔记浏览量总和 | `note.view_count` |
| `listTopCoursesByNoteCount()` | 按课程聚合笔记数量和浏览量，取前 8 | `course left join note` |

课程分布统计使用左连接：

```sql
select
    c.id as course_id,
    c.name as course_name,
    count(n.id) as note_count,
    coalesce(sum(n.view_count), 0) as total_views
from course c
left join note n on n.course_id = c.id
group by c.id, c.name
order by note_count desc, total_views desc, c.id asc
limit 8
```

使用 `left join` 的原因是：即使某门课程暂时没有笔记，也可以作为课程维度参与统计，避免后台图表只反映已有笔记的课程。

### 3.3 Story 5.3 管理员删除笔记

管理员删除笔记接口为 `DELETE /api/admin/note/{id}`。实现链路是：

```mermaid
sequenceDiagram
    actor Admin as 管理员
    participant Controller as AdminNoteController
    participant Service as NoteServiceImpl
    participant Mapper as NoteMapper.xml
    participant DB as MySQL

    Admin->>Controller: DELETE /api/admin/note/{id}
    Controller->>Service: adminDelete(id)
    Service->>Mapper: selectUserIdById(id)
    Mapper->>DB: select user_id from note where id = ?
    DB-->>Mapper: user_id 或空
    Mapper-->>Service: 返回作者 ID
    Service->>Mapper: deleteById(id)
    Mapper->>DB: delete from note where id = ?
    DB-->>Mapper: affectedRows
    Service-->>Controller: 删除完成
```

该模块包含两类数据库操作：

| 操作类型 | 方法 | SQL 作用 |
| --- | --- | --- |
| 查找 | `NoteMapper.selectUserIdById(id)` | 查询笔记是否存在 |
| 删除 | `NoteMapper.deleteById(id)` | 按主键删除 `note` 表记录 |

管理员删除笔记不校验作者归属，因为权限边界是管理员角色。删除笔记时，`comment.note_id` 对 `note.id` 设置了外键级联删除，因此关联评论由数据库自动删除。Service 层同时清理笔记列表、搜索、评论、后台统计和个人中心相关缓存，保证删除后的页面数据不会继续显示旧记录。

### 3.4 Story 5.4 管理员删除评论

后台评论治理接口包括：

| 接口 | 数据库操作 |
| --- | --- |
| `GET /api/admin/comment` | 联表查询后台评论列表 |
| `GET /api/admin/comment/note-titles` | 查询有评论的笔记标题选项 |
| `DELETE /api/admin/comment/{id}` | 删除指定评论 |

评论列表查询位于 `CommentMapper.selectAdminPage`，它联表读取 `comment`、`note` 和 `user`：

```sql
select
    c.id,
    c.note_id,
    n.title as note_title,
    c.user_id,
    u.username,
    c.content,
    c.create_time
from comment c
join note n on c.note_id = n.id
join user u on c.user_id = u.id
where n.title like concat('%', ?, '%')
order by c.create_time desc, c.id desc
```

删除评论的 Service 逻辑先查询评论所属笔记，再确认评论存在，最后删除：

| 操作类型 | 方法 | 作用 |
| --- | --- | --- |
| 查找 | `selectNoteIdById(id)` | 获得评论所属 `note_id`，用于删除后清理该笔记评论缓存 |
| 查找 | `countById(id)` | 判断评论是否存在 |
| 删除 | `deleteById(id)` | 从 `comment` 表删除评论 |

该设计使删除评论后既能刷新后台评论列表，也能清理前台笔记详情页的评论缓存。

## 四、Epic 7 数据库操作实现

### 4.1 Story 7.1 后台课程 CRUD

后台课程管理是 Epic 7 中数据库操作最完整的模块，覆盖课程的查询、新增、修改和删除。

#### 4.1.1 课程分页查询

接口为 `GET /api/admin/course`，对应 `AdminCourseServiceImpl.list()` 和 `AdminCourseMapper.coursePageQuery()`。

```sql
select id, name, department, create_time, update_time
from course
where name like concat('%', ?, '%')
order by create_time desc, id desc
```

Service 层使用 PageHelper 设置分页参数，并将页码最小值归一化为 `1`，页大小限制在 `50` 以内。该查询支持按课程名称模糊搜索。

#### 4.1.2 查询院系列表

接口为 `GET /api/admin/course/departments`，对应 `AdminCourseMapper.listDepartments()`。

```sql
select distinct department
from course
where department is not null and department != ''
order by department asc
```

该查询用于前端新增和编辑课程弹窗中的院系选项，减少重复输入。

#### 4.1.3 新增课程

接口为 `POST /api/admin/course/add`。Service 层在新增前设置 `createTime` 和 `updateTime`，然后调用 `AdminCourseMapper.add()` 插入课程。

```sql
insert into course (name, department, create_time, update_time)
values (?, ?, ?, ?)
```

新增课程依赖 `course(name, department)` 的唯一约束避免同院系下课程重复。若触发数据库唯一约束，`GlobalExceptionHandler` 会捕获 `DuplicateKeyException` 并返回“数据已存在”。

#### 4.1.4 修改课程

接口为 `PUT /api/admin/course/{id}`。修改前先检查新的课程名称与院系组合是否已被其他课程使用。

重复校验 SQL：

```sql
select count(*)
from course
where name = ?
  and department = ?
  and id != ?
```

如果计数大于 `0`，Service 层抛出 `BusinessException`，避免进入实际更新。通过校验后执行更新：

```sql
update course
set name = ?,
    department = ?,
    update_time = ?
where id = ?
```

这体现了“先业务校验，再写数据库”的实现方式，错误提示也比直接暴露数据库唯一约束更清晰。

#### 4.1.5 删除课程

接口为 `DELETE /api/admin/course/{id}`。删除课程前必须先检查该课程下是否仍有关联笔记。

关联笔记统计 SQL：

```sql
select count(*)
from note
where course_id = ?
```

如果 `noteCount > 0`，Service 层抛出业务异常，提示管理员先处理相关笔记。只有没有关联笔记时才执行：

```sql
delete from course
where id = ?
```

该实现避免直接触发外键限制错误，也能给前端返回更适合用户理解的业务提示。

### 4.2 Story 7.2 更丰富的后台图表

Story 7.2 当前部分实现，数据库层复用 Story 5.2 的后台统计 SQL。已实现的数据库操作包括：

| 图表或指标 | SQL 类型 | 说明 |
| --- | --- | --- |
| 用户总数 | `count(*)` | 从 `user` 表统计 |
| 笔记总数 | `count(*)` | 从 `note` 表统计 |
| 评论总数 | `count(*)` | 从 `comment` 表统计 |
| 总浏览量 | `sum(view_count)` | 从 `note` 表统计 |
| 课程笔记分布 | `left join`、`group by`、`order by` | 从 `course` 与 `note` 聚合 |

当前没有新增趋势统计表，也没有按日、周、月分组的趋势 SQL。因此该 Story 与数据库相关的实现重点仍是聚合查询，而不是新增写入逻辑。

### 4.3 Story 7.3 全局异常处理优化

Story 7.3 本身不新增数据库表，也不直接提供 CRUD 接口，但它对数据库操作的稳定性有重要影响。

与数据库相关的异常处理包括：

| 场景 | 触发来源 | 处理方式 |
| --- | --- | --- |
| 课程重复 | `course(name, department)` 唯一约束或 Service 重复校验 | 返回“数据已存在”或业务异常提示 |
| 删除有关联笔记的课程 | 删除前查询 `note.course_id` 数量 | 若存在关联笔记，抛出 `BusinessException` |
| 数据库唯一约束冲突 | MyBatis 写入时抛出 `DuplicateKeyException` | `GlobalExceptionHandler` 统一返回错误结果 |

该 Story 的价值在于把数据库约束错误转化为稳定的前端提示，减少用户直接看到底层异常信息的可能。

### 4.4 Story 7.4 拖拽式 Markdown 导入

拖拽式 Markdown 导入本身完全在前端完成，不直接访问数据库。用户拖入 `.md` 或 `.markdown` 文件后，前端使用 `FileReader.readAsText(file, 'UTF-8')` 读取文本，并回填到编辑器。

数据库操作发生在用户点击“发布笔记”之后，此时复用普通发布接口 `POST /api/user/note`。

发布流程中的数据库操作为：

| 操作类型 | 方法 | 作用 |
| --- | --- | --- |
| 查找 | `CourseMapper.countById(courseId)` | 校验课程是否存在 |
| 插入 | `NoteMapper.insert(note)` | 将 Markdown 正文写入 `note` 表 |

插入字段包括：

| 字段 | 来源 |
| --- | --- |
| `title` | 表单标题，可能由文件名自动回填 |
| `content` | Markdown 文件读取后写入编辑器的文本 |
| `user_id` | 后端登录上下文中的当前用户 |
| `course_id` | 用户选择的课程 |
| `view_count` | 新建时固定为 `0` |
| `create_time`、`update_time` | Service 层使用当前时间写入 |

该模块没有文件上传表、导入记录表或对象存储设计，符合项目“前端导入、编辑器回填、复用发布流程”的边界。

## 五、核心数据库操作分类整理

### 5.1 插入操作

| 模块 | Mapper 方法 | SQL 目标 | 实现说明 |
| --- | --- | --- | --- |
| 后台课程新增 | `AdminCourseMapper.add()` | `insert into course` | 写入课程名称、院系、创建时间、更新时间 |
| Markdown 导入后发布笔记 | `NoteMapper.insert()` | `insert into note` | 写入标题、Markdown 正文、作者、课程、浏览量和时间 |

### 5.2 删除操作

| 模块 | Mapper 方法 | SQL 目标 | 实现说明 |
| --- | --- | --- | --- |
| 管理员删除笔记 | `NoteMapper.deleteById()` | `delete from note where id = ?` | 删除笔记，关联评论由数据库外键级联删除 |
| 管理员删除评论 | `CommentMapper.deleteById()` | `delete from comment where id = ?` | 删除指定评论，并清理该笔记评论缓存 |
| 后台课程删除 | `AdminCourseMapper.delete()` | `delete from course where id = ?` | 删除前先检查是否有关联笔记 |

### 5.3 更新操作

| 模块 | Mapper 方法 | SQL 目标 | 实现说明 |
| --- | --- | --- | --- |
| 后台课程修改 | `AdminCourseMapper.update()` | `update course set ... where id = ?` | 修改课程名称、院系和更新时间 |
| 笔记详情浏览量 | `NoteMapper.incrementViewCount()` | `update note set view_count = view_count + 1` | 虽不是 Epic 5/7 的主功能，但后台统计依赖该字段 |
| 笔记编辑保存 | `NoteMapper.update()` | `update note set title/content/course_id/update_time` | Markdown 导入后若进入编辑流程会复用该能力 |

### 5.4 查找与统计操作

| 模块 | Mapper 方法 | SQL 类型 | 实现说明 |
| --- | --- | --- | --- |
| 后台登录 | `UserMapper.findByUsername()` | 单表查询 | 根据用户名查询管理员账号 |
| 后台统计 | `AdminMapper.countUsers()` | 聚合统计 | 统计用户数量 |
| 后台统计 | `AdminMapper.countNotes()` | 聚合统计 | 统计笔记数量 |
| 后台统计 | `AdminMapper.countComments()` | 聚合统计 | 统计评论数量 |
| 后台统计 | `AdminMapper.sumNoteViews()` | 聚合统计 | 汇总浏览量 |
| 课程分布 | `AdminMapper.listTopCoursesByNoteCount()` | 联表聚合 | 统计课程笔记数和浏览量 |
| 后台评论列表 | `CommentMapper.selectAdminPage()` | 联表查询 | 查询评论、笔记标题和作者 |
| 评论标题选项 | `CommentMapper.selectAdminNoteTitles()` | 去重查询 | 查询有评论的笔记标题 |
| 课程分页 | `AdminCourseMapper.coursePageQuery()` | 单表分页查询 | 支持课程名称模糊筛选 |
| 院系列表 | `AdminCourseMapper.listDepartments()` | 去重查询 | 查询已有院系 |
| 课程重复校验 | `AdminCourseMapper.checkNameDepartmentExists()` | 计数查询 | 修改课程前检查唯一性 |
| 课程删除保护 | `AdminCourseMapper.countNotesByCourseId()` | 计数查询 | 删除课程前检查关联笔记 |

## 六、事务、权限与缓存一致性

### 6.1 事务控制

写操作主要在 Service 层使用 `@Transactional(rollbackFor = Exception.class)`，包括课程新增、课程修改、课程删除、笔记删除和评论删除。这样可以保证业务校验和数据库写入在异常时整体回滚。

### 6.2 权限控制

Epic 5 和 Epic 7 的后台接口都位于 `/api/admin/**` 下，由 `JwtTokenAdminInterceptor` 强制保护。前端路由守卫只提供用户体验层拦截，真正的安全边界在后端。

普通用户相关的 `POST /api/user/note` 由 `JwtTokenUserInterceptor` 保护，笔记作者从后端登录上下文读取，不由前端传入。

### 6.3 缓存一致性

系统对部分查询使用 Spring Cache。写操作完成后，Service 层通过 `@CacheEvict` 或 `CacheManager` 清理相关缓存。

| 写操作 | 需要清理的典型缓存 |
| --- | --- |
| 删除笔记 | 笔记列表、搜索、评论、后台统计、个人中心统计、后台评论列表 |
| 删除评论 | 后台统计、后台评论列表、标题选项、指定笔记评论列表 |
| 发布笔记 | 笔记列表、搜索、后台统计、个人中心统计 |
| 修改笔记 | 笔记列表、搜索、后台统计、个人中心统计、后台评论标题选项 |

缓存清理的目的是保证数据库发生变化后，后台图表、列表和详情页不会继续读取旧数据。

## 七、实现特点与问题分析

### 7.1 实现特点

1. 后台数据操作集中放在 `/api/admin/**`，边界清晰。
2. 复杂查询和聚合统计优先使用 MyBatis XML，符合项目约束。
3. 删除课程前先查关联笔记数量，避免直接触发数据库外键错误。
4. 删除笔记依赖数据库外键级联删除评论，减少应用层手动删除步骤。
5. Markdown 导入保持前端读取文件、后端只保存最终笔记内容，避免引入对象存储和附件系统。

### 7.2 当前限制

1. Story 7.2 当前只实现课程笔记分布图，没有实现更多趋势统计 SQL。
2. 后台课程删除是硬删除，没有软删除字段，也没有课程操作审计表。
3. 后台课程新增主要依赖数据库唯一约束兜底；修改时有主动重复校验，新增时的主动校验可以进一步补齐。
4. 部分删除操作通过影响行数判断结果，但后台课程删除当前没有显式检查删除影响行数。
5. 全局异常处理尚未引入稳定错误码，前端主要依赖中文 `message` 展示错误。

## 八、结论

Epic 5 和 Epic 7 中与数据库操作相关的功能已经覆盖管理后台的核心演示场景：管理员可以查看统计数据、治理笔记和评论，也可以维护课程基础数据。实现上，系统通过 Controller、Service、Mapper XML 和 MySQL 的分层协作完成数据查询、插入、更新和删除；通过管理员拦截器保证后台接口权限；通过事务和缓存清理保证写操作的基本一致性。

从课程项目角度看，当前实现已经具备清晰的数据库操作链路和可演示性。后续如果继续完善，可以优先补齐后台趋势统计 SQL、课程软删除或审计记录、统一错误码以及更细粒度的后台数据操作日志。

## 九、各 Story 数据库操作总结

### 9.1 Story 5.1 后台路由与布局数据库操作总结

Story 5.1 的主要目标是搭建后台登录入口、后台路由空间和管理端布局。从页面效果看，它更像前端与权限基础设施建设，但它和数据库最直接的连接点是管理员登录。后台登录并不是简单地在前端判断用户名，而是通过后端接口 `POST /api/admin/login` 查询 `user` 表。后端根据管理员输入的 `username` 调用用户 Mapper 查询账号记录，取得用户主键、用户名、密码哈希和角色字段。密码并不在 SQL 中比较，而是在 Service 或 Controller 业务层使用 `PasswordEncoder.matches()` 对请求密码和数据库中的 BCrypt 哈希进行校验。校验通过后，还必须判断 `user.role = 1`，只有管理员账号才能生成后台 Token。这个流程体现了数据库在权限判断中的基础作用：前端 `/admin` 路由守卫只负责体验层拦截，真正的管理员身份来自数据库中的角色字段。该 Story 没有插入、更新和删除操作，但它通过一次关键的用户查找建立了后台全部数据库操作的入口边界。后续所有 `/api/admin/**` 接口都依赖管理员 JWT 放行，而管理员 JWT 的签发又依赖本 Story 中对 `user` 表账号与角色的查询结果。因此，Story 5.1 在数据库操作层面的意义，是用 `user` 表作为后台权限的可信数据源，确保只有数据库中被标记为管理员的用户才能进入后续统计、笔记治理、评论治理和课程管理流程。

### 9.2 Story 5.2 后台统计接口与仪表盘数据库操作总结

Story 5.2 是 Epic 5 中数据库查询和聚合最集中的模块。管理员进入后台首页后，前端调用 `GET /api/admin/stats`，后端由 `AdminStatsController` 转交 `AdminStatsServiceImpl.getStats()` 处理，最终通过 `AdminMapper.xml` 执行多条统计 SQL。该模块不修改数据库，但大量读取数据库事实数据：通过 `select count(*) from user` 统计用户总数，通过 `select count(*) from note` 统计笔记总数，通过 `select count(*) from comment` 统计评论总数，通过 `select coalesce(sum(view_count), 0) from note` 汇总笔记浏览量。课程笔记分布则使用 `course left join note`，按课程分组统计笔记数量和浏览量，并按笔记数、浏览量和课程 id 排序取前 8 条。这里使用左连接的好处是，课程即使暂时没有笔记，也仍然可以进入统计基准，不会因为没有子记录而从课程维度中消失。Service 层将这些查询结果组装为 `AdminStatsVO`，前端再展示为统计卡片和柱状图。该 Story 还使用 `@Cacheable(cacheNames = "adminStats", key = "'overview'")` 缓存统计结果，说明后台统计虽然是读操作，也需要考虑性能和缓存一致性。后续发布笔记、删除笔记、发表评论、删除评论等写操作都会清理该缓存，避免仪表盘继续展示旧数据。因此，Story 5.2 的核心价值是把分散在 `user`、`note`、`comment`、`course` 四张表中的业务数据转化为管理员可理解的系统概览，是典型的数据库聚合查询模块。

### 9.3 Story 5.3 管理员删除笔记数据库操作总结

Story 5.3 解决的是管理员治理违规笔记的问题，核心数据库操作是“先查找、再删除”。前端后台笔记管理页复用公开笔记列表接口 `GET /api/note` 展示数据，该列表底层由 `NoteMapper.list` 联表查询 `note`、`course` 和 `user`，返回笔记标题、课程名称、作者用户名、浏览量和发布时间，支持课程和作者筛选。当管理员确认删除某条笔记时，前端调用 `DELETE /api/admin/note/{id}`，后端进入 `AdminNoteController`，再调用 `NoteServiceImpl.adminDelete(id)`。Service 层首先校验 id 是否为正数，然后通过 `NoteMapper.selectUserIdById(id)` 查询 `note` 表中的 `user_id`。这里查询作者 id 并不是为了做归属校验，而是为了判断笔记是否存在，因为管理员有权删除任意笔记。若查询结果为空，说明笔记不存在，后端抛出业务异常；若存在，则调用 `NoteMapper.deleteById(id)` 执行 `delete from note where id = #{id}`。数据库层面还利用外键关系实现联动：`comment.note_id` 指向 `note.id` 并设置级联删除，因此删除笔记时，该笔记下的评论由数据库自动清理，不需要应用层逐条删除评论。删除完成后，Service 层通过缓存注解清理笔记列表、搜索结果、评论列表、后台统计和个人中心相关缓存。这个 Story 展示了后台删除类功能的典型写法：先通过查询确认目标数据存在，再执行删除 SQL，并依赖事务和缓存清理保证数据库状态与页面状态一致。

### 9.4 Story 5.4 管理员删除评论数据库操作总结

Story 5.4 面向后台评论治理，数据库操作覆盖分页查询、筛选项查询、存在性查询和删除。管理员进入 `/admin/comments` 后，前端先调用 `GET /api/admin/comment` 加载评论列表。该接口底层使用 `CommentMapper.selectAdminPage`，从 `comment` 表出发，联表 `note` 和 `user`，查询评论 id、所属笔记 id、笔记标题、评论作者 id、作者用户名、评论内容和创建时间。查询条件支持按笔记标题模糊筛选，排序方式是评论创建时间倒序和评论 id 倒序，适合后台优先处理最新评论。前端还会调用 `GET /api/admin/comment/note-titles`，对应 `select distinct n.title from comment c join note n on c.note_id = n.id`，用于生成有评论的笔记标题筛选项。删除评论时，前端调用 `DELETE /api/admin/comment/{id}`。Service 层先通过 `CommentMapper.selectNoteIdById(id)` 查询评论所属笔记，目的是删除后精准清理该笔记的评论缓存；随后通过 `CommentMapper.countById(id)` 判断评论是否存在；最后调用 `CommentMapper.deleteById(id)` 执行 `delete from comment where id = #{id}`。与删除笔记不同，删除评论不会影响笔记本身，所以数据库写操作只作用于 `comment` 表。删除后，系统清理后台统计、后台评论列表、标题筛选项缓存，以及该笔记详情页的评论缓存。该 Story 的数据库设计重点在于联表查询让管理员能看到评论上下文，删除前查询让业务错误更明确，删除后缓存清理让前台和后台视图都能及时反映数据库变化。

### 9.5 Story 7.1 后台课程 CRUD 数据库操作总结

Story 7.1 是 Epic 7 中数据库增删改查最完整的模块，围绕 `course` 表提供后台课程管理能力。查询方面，`GET /api/admin/course` 进入 `AdminCourseServiceImpl.list()`，Service 层归一化页码和页大小，使用 PageHelper 开启分页，再调用 `AdminCourseMapper.coursePageQuery()` 查询 `course` 表。SQL 支持按课程名称模糊搜索，并按 `create_time desc, id desc` 排序。院系列表接口 `GET /api/admin/course/departments` 使用 `select distinct department from course` 查询已有院系，为前端表单提供选项。插入方面，`POST /api/admin/course/add` 在 Service 层设置 `createTime` 和 `updateTime`，再执行 `insert into course (name, department, create_time, update_time)`。更新方面，`PUT /api/admin/course/{id}` 先调用 `checkNameDepartmentExists()` 查询同名同院系组合是否已被其他课程占用，若计数大于 0 则抛出业务异常；通过校验后执行 `update course set name = ?, department = ?, update_time = ? where id = ?`。删除方面，`DELETE /api/admin/course/{id}` 先通过 `countNotesByCourseId()` 查询 `note` 表中是否仍有笔记引用该课程，若有关联笔记则拒绝删除，避免直接触发外键错误；无关联时才执行 `delete from course where id = ?`。这个 Story 的实现体现了标准后台 CRUD 的完整闭环：查询服务页面展示，插入和更新维护基础数据，删除前做关联保护，数据库唯一约束和 Service 主动校验共同保证课程数据质量。

### 9.6 Story 7.2 更丰富的后台图表数据库操作总结

Story 7.2 的目标是增强后台图表能力，但从当前代码事实看，它属于部分实现，数据库操作主要复用 Story 5.2 已完成的后台统计查询。当前后台首页已经展示用户总数、笔记总数、评论总数、总浏览量，以及课程笔记分布柱状图。数据库层面仍然由 `AdminMapper.xml` 承担主要查询：分别对 `user`、`note`、`comment` 做 `count(*)`，对 `note.view_count` 做 `sum`，再通过 `course left join note` 统计课程维度的笔记数量和浏览量。该 Story 没有新增数据库表，也没有引入统计快照表、图表配置表或定时汇总表；所有图表数据都是从业务表实时聚合得到。这样做的优点是实现简单、数据来源直接，适合课程项目演示；缺点是图表能力受限，目前没有按日期分组的新增用户趋势、笔记发布趋势、评论趋势或浏览趋势 SQL，也没有 `startDate`、`endDate`、`range` 之类的筛选参数。前端 `BaseChart` 虽然注册了柱状图、折线图、饼图能力，但实际 Dashboard 只消费 `topCourses.noteCount` 渲染课程笔记分布。数据库实现上，这个 Story 的价值不在于新增写操作，而在于说明后台图表的本质是对业务表进行多维聚合查询。后续若扩展趋势图，可以在现有 `AdminMapper` 基础上增加按 `create_time` 分组的 SQL，或引入统计快照机制，以降低实时聚合压力。

### 9.7 Story 7.3 全局异常处理优化数据库操作总结

Story 7.3 并不是一个传统的数据库 CRUD 模块，它不新增表，也不提供单独的数据管理接口，但它和数据库操作的可靠性密切相关。当前后端已有 `GlobalExceptionHandler` 和 `BusinessException`，能够统一处理业务异常、参数校验异常、数据库唯一约束冲突和兜底异常。与数据库最相关的场景主要出现在课程管理。`course` 表存在 `uk_course_name_department(name, department)` 唯一约束，用于避免同一院系下出现重复课程。课程新增时，如果数据库唯一约束被触发，MyBatis 或 Spring 数据访问层会抛出 `DuplicateKeyException`，全局异常处理器会捕获并返回“数据已存在”。课程修改时，Service 层在执行更新前主动调用 `AdminCourseMapper.checkNameDepartmentExists()` 查询重复数量，如果存在其他课程占用同名同院系组合，就抛出 `BusinessException`，让前端获得更明确的业务提示。课程删除时，Service 层通过 `countNotesByCourseId()` 查询 `note.course_id` 关联数量，如果课程下仍有笔记，就抛出业务异常，而不是让数据库外键限制直接暴露为底层错误。由此可见，该 Story 的数据库意义在于把数据库约束、关联保护和业务校验包装成统一、可读、可处理的错误响应。它让插入、更新、删除操作失败时仍保持良好的用户体验，也降低了前端针对不同异常类型做特殊处理的复杂度。

### 9.8 Story 7.4 拖拽式 Markdown 导入数据库操作总结

Story 7.4 的拖拽式 Markdown 导入本身发生在浏览器端，不直接访问数据库。用户把 `.md` 或 `.markdown` 文件拖入发布页后，前端通过 `validateMarkdownFile()` 校验扩展名和大小，再用 `FileReader.readAsText(file, 'UTF-8')` 读取文件内容，并将文本回填到 Markdown 编辑器。如果标题为空，前端会根据文件名自动生成标题。这个阶段没有后端导入接口，没有文件上传，也没有附件表、导入记录表或对象存储，因此不涉及数据库插入或查询。真正的数据库操作发生在用户确认内容并点击发布之后：前端调用既有的 `POST /api/user/note`，后端 `UserNoteController` 调用 `NoteServiceImpl.create()`。Service 层首先从登录上下文获取当前用户 id，保证 `user_id` 不由前端伪造；然后调用 `CourseMapper.countById(courseId)` 查询课程是否存在，避免向 `note` 表写入无效课程引用；校验通过后创建 `Note` 实体，设置标题、Markdown 正文、作者 id、课程 id、`viewCount = 0`、创建时间和更新时间，最后调用 `NoteMapper.insert()` 执行 `insert into note(...) values (...)`，并通过 `useGeneratedKeys` 回填新笔记 id。发布成功后清理笔记列表、搜索、后台统计和个人中心缓存。该 Story 的数据库设计重点是保持导入功能轻量：文件读取只负责把本地 Markdown 转成编辑器内容，持久化仍复用成熟的笔记发布流程，从而避免为导入功能引入额外表结构和复杂文件管理。

## 参考文件

- `docs/技术报告/Epic5-管理后台MVP/Epic5-管理后台MVP课程技术报告.md`
- `docs/技术报告/Epic5-管理后台MVP/Story5.2-后台统计接口与仪表盘技术报告.md`
- `docs/技术报告/Epic5-管理后台MVP/Story5.3-管理员删除笔记技术报告.md`
- `docs/技术报告/Epic5-管理后台MVP/Story5.4-管理员删除评论技术报告.md`
- `docs/技术报告/Epic7-P1增强能力/Story7.1-后台课程CRUD技术报告.md`
- `docs/技术报告/Epic7-P1增强能力/Story7.2-更丰富的后台图表技术报告.md`
- `docs/技术报告/Epic7-P1增强能力/Story7.3-全局异常处理优化技术报告.md`
- `docs/技术报告/Epic7-P1增强能力/Story7.4-拖拽式Markdown导入技术报告.md`
- `backend/src/main/resources/org/backend/mapper/AdminMapper.xml`
- `backend/src/main/resources/org/backend/mapper/AdminCourseMapper.xml`
- `backend/src/main/resources/org/backend/mapper/NoteMapper.xml`
- `backend/src/main/resources/org/backend/mapper/CommentMapper.xml`

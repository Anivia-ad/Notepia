# 课程技术报告：Epic 1 与 Epic 2 数据库操作功能整理

| 报告项目 | 内容 |
| --- | --- |
| 课程项目 | 校园 Markdown 笔记共享社区 |
| 报告主题 | Epic 1 与 Epic 2 中数据库操作功能的实现整理 |
| 技术栈 | Spring Boot、MyBatis、MySQL、Vue 3、TypeScript |
| 输出位置 | `docs/lab4/课程技术报告-Epic1与Epic2数据库操作功能整理.md` |
| 整理依据 | 现有课程技术报告、后端 Mapper XML、Service 实现、接口契约与数据库参考文档 |

## 摘要

本报告基于校园 Markdown 笔记社区项目现有技术报告、接口契约、数据库参考文档以及后端真实代码，整理 Epic 1“认证与授权基础”和 Epic 2“课程与笔记公开浏览闭环”中与数据库操作有关的 Story 实现。报告重点说明各模块中数据查询、插入、更新、删除等操作的业务入口、分层实现、核心 SQL、数据表关系与权限约束。

Epic 1 主要围绕用户身份、JWT 签发、登录态解析、管理员保护和资源归属校验展开。其数据库操作集中在 `user` 表登录查询、管理员登录查询、`note.user_id` 作者归属查询，以及笔记编辑、删除和评论发布等归属相关写操作。Epic 2 主要围绕公开课程列表、笔记分页列表、笔记详情和浏览量统计展开。其数据库操作集中在 `course` 表查询、`note`、`course`、`user` 三表联查，以及访问详情时对 `note.view_count` 的更新。

当前实现采用 Spring Boot + MyBatis + MySQL 的后端结构，复杂查询和多表联查主要由 MyBatis XML 承载，Service 层负责业务校验、权限判断、事务控制和缓存失效，Controller 层负责暴露 REST API。整体实现已经形成从身份认证到公开浏览的最小可演示闭环。

**关键词**：Spring Boot；MyBatis；MySQL；JWT；CRUD；权限校验；Markdown 笔记社区

## 1. 项目与报告范围

### 1.1 项目背景

本项目是一个面向课程项目演示的校园 Markdown 笔记共享社区。系统采用前后端分离架构：

| 层次 | 技术 | 职责 |
| --- | --- | --- |
| 前端 | Vue 3、TypeScript、Element Plus、pnpm | 页面展示、表单交互、路由守卫、API 调用 |
| 后端 | Java、Spring Boot、MyBatis | REST API、业务校验、权限控制、数据库访问 |
| 数据库 | MySQL、Flyway | 用户、课程、笔记、评论等核心数据持久化 |
| 缓存 | Redis、Spring Cache | 课程、笔记列表、评论列表等查询缓存 |

### 1.2 报告范围

本报告只整理第一个 Epic 和第二个 Epic 中与数据库操作功能有关的 Story。报告中的插入、更新和删除能力以 Epic 1、Epic 2 的 Story 边界为准：Story 1.4 涉及笔记归属校验时，会引用当前代码中已经具备的笔记更新、笔记删除和评论插入实现；后台课程 CRUD、后台删除评论、后台统计等能力属于后续 Epic，不作为本报告主体。

| Epic | Story | 与数据库操作的关系 |
| --- | --- | --- |
| Epic 1 | Story 1.1 登录接口与 JWT 签发 | 查询 `user` 表，校验 BCrypt 密码哈希 |
| Epic 1 | Story 1.2 后端登录态解析与权限基础设施 | 本身不直接访问数据库，但依赖登录阶段从数据库读取出的 `userId`、`role` |
| Epic 1 | Story 1.3 `/api/admin/**` 管理员保护 | 管理员登录查询 `user` 表，受保护后台接口后续读取数据库 |
| Epic 1 | Story 1.4 笔记与评论归属校验 | 查询 `note.user_id`、插入评论、更新或删除笔记 |
| Epic 2 | Story 2.1 课程列表前后端联通 | 查询 `course` 表 |
| Epic 2 | Story 2.2 笔记列表接口与分页 | 联表查询 `note`、`course`、`user` |
| Epic 2 | Story 2.3 笔记详情页与详情接口 | 更新浏览量并联表查询详情 |
| Epic 2 | Story 2.4 笔记浏览量支持 | 更新 `note.view_count` |

## 2. 数据库与后端分层设计

### 2.1 数据库表职责

当前 Epic 1 和 Epic 2 主要涉及以下表：

| 表名 | 主要职责 | 相关 Epic / Story |
| --- | --- | --- |
| `user` | 保存账号、邮箱、BCrypt 密码哈希、头像、角色和用户资料 | Story 1.1、1.2、1.3、1.4、2.2、2.3 |
| `course` | 保存课程名称和院系，是笔记归属课程的维度 | Story 2.1、2.2、2.3 |
| `note` | 保存 Markdown 笔记正文、作者、课程、浏览量和时间字段 | Story 1.4、2.2、2.3、2.4 |
| `comment` | 保存笔记评论、评论作者和评论时间 | Story 1.4 |

### 2.2 表关系

```mermaid
erDiagram
    USER ||--o{ NOTE : "publishes"
    COURSE ||--o{ NOTE : "contains"
    NOTE ||--o{ COMMENT : "has"
    USER ||--o{ COMMENT : "writes"

    USER {
        int id
        string username
        string email
        string password
        int role
        datetime create_time
        datetime update_time
    }

    COURSE {
        int id
        string name
        string department
        datetime create_time
        datetime update_time
    }

    NOTE {
        int id
        string title
        longtext content
        int user_id
        int course_id
        int view_count
        datetime create_time
        datetime update_time
    }

    COMMENT {
        int id
        int note_id
        int user_id
        string content
        datetime create_time
        datetime update_time
    }
```

### 2.3 后端分层

数据库操作通过 Mapper 和 XML 实现，业务约束放在 Service 层。

```mermaid
flowchart LR
    FE["Vue 前端页面"] --> API["Controller REST API"]
    API --> SVC["Service 业务层"]
    SVC --> MAPPER["MyBatis Mapper 接口"]
    MAPPER --> XML["Mapper XML SQL"]
    XML --> DB["MySQL 数据库"]
    SVC --> CACHE["Spring Cache / Redis"]
```

| 层次 | 典型文件 | 数据库操作职责 |
| --- | --- | --- |
| Controller | `LoginController`、`CourseController`、`NoteController`、`UserNoteController` | 接收请求参数并调用 Service，不直接写 SQL |
| Service | `UserServiceImpl`、`CourseServiceImpl`、`NoteServiceImpl`、`CommentServiceImpl` | 事务、权限、归属、缓存失效和业务异常 |
| Mapper | `UserMapper`、`CourseMapper`、`NoteMapper`、`CommentMapper` | 定义数据库访问方法 |
| XML | `UserMapper.xml`、`CourseMapper.xml`、`NoteMapper.xml`、`CommentMapper.xml` | 编写 SQL 查询、插入、更新、删除 |

## 3. CRUD 操作总览

### 3.1 Epic 1 与 Epic 2 数据库操作矩阵

| Story | 模块 | 查找 Select | 插入 Insert | 更新 Update | 删除 Delete |
| --- | --- | --- | --- | --- | --- |
| Story 1.1 | 用户登录 | `findByUsername` 查询用户和密码哈希 | 无 | 无 | 无 |
| Story 1.2 | 登录态解析 | 不直接访问数据库 | 无 | 无 | 无 |
| Story 1.3 | 管理员保护 | 管理员登录查询 `user` 表 | 无 | 无 | 无 |
| Story 1.4 | 归属校验 | 查询笔记作者、查询笔记存在性 | 发布评论时插入 `comment` | 编辑笔记时更新 `note` | 删除自己的笔记 |
| Story 2.1 | 课程列表 | 查询 `course` 表全部课程 | 无 | 无 | 无 |
| Story 2.2 | 笔记列表分页 | `note`、`course`、`user` 联表分页查询 | 无 | 无 | 无 |
| Story 2.3 | 笔记详情 | `note`、`course`、`user` 联表查询详情 | 无 | 详情访问前递增浏览量 | 无 |
| Story 2.4 | 浏览量统计 | 查询递增后的详情浏览量 | 无 | `view_count = view_count + 1` | 无 |

### 3.2 主要 SQL 操作清单

| 操作类型 | Mapper 方法 | SQL 目标 | 说明 |
| --- | --- | --- | --- |
| 查询用户 | `UserMapper.findByUsername` | `select ... from user where username = ?` | 登录与管理员登录校验账号 |
| 查询课程 | `CourseMapper.findAll` | `select ... from course` | 公开课程列表 |
| 查询课程存在性 | `CourseMapper.countById` | `select count(1) from course where id = ?` | 笔记发布、编辑时校验课程 |
| 查询笔记列表 | `NoteMapper.list` | `note join course join user` | 公开笔记分页列表 |
| 搜索笔记 | `NoteMapper.search` | `note join course join user` | 顶部搜索，不递增浏览量 |
| 查询笔记详情 | `NoteMapper.selectById` | `note join course join user where n.id = ?` | 详情页正文、课程、作者、浏览量 |
| 查询笔记作者 | `NoteMapper.selectUserIdById` | `select user_id from note where id = ?` | 编辑、删除、评论前置校验 |
| 插入笔记 | `NoteMapper.insert` | `insert into note (...) values (...)` | 后续写接口使用，归属校验相关 |
| 更新笔记 | `NoteMapper.update` | `update note set title/content/course_id/update_time where id = ?` | 编辑自己的笔记 |
| 更新浏览量 | `NoteMapper.incrementViewCount` | `update note set view_count = view_count + 1 where id = ?` | 详情访问计数 |
| 删除笔记 | `NoteMapper.deleteById` | `delete from note where id = ?` | 删除自己的笔记或管理员删除 |
| 插入评论 | `CommentMapper.insert` | `insert into comment (...) values (...)` | 发布评论写入当前用户 ID |
| 删除评论 | `CommentMapper.deleteById` | `delete from comment where id = ?` | 管理员治理删除 |

## 4. Epic 1：认证与授权基础中的数据库操作

### 4.1 Story 1.1 登录接口与 JWT 签发

#### 4.1.1 功能目标

Story 1.1 的目标是实现用户名密码登录。数据库操作集中在 `user` 表查询：后端根据用户名读取用户记录和 BCrypt 密码哈希，再由 Service 层校验密码并签发 JWT。

#### 4.1.2 业务流程

```mermaid
sequenceDiagram
    autonumber
    actor User as 用户
    participant FE as LoginView.vue
    participant C as LoginController
    participant S as UserServiceImpl
    participant M as UserMapper
    participant DB as user 表
    participant JWT as JwtUtils

    User->>FE: 输入用户名和密码
    FE->>C: POST /api/user/login
    C->>S: login(request)
    S->>M: findByUsername(username)
    M->>DB: select user by username
    DB-->>M: User 含 password 哈希和 role
    M-->>S: User
    S->>S: BCrypt matches()
    alt 密码正确
        S->>JWT: generateUserToken(userId, role)
        JWT-->>S: JWT
        S-->>C: LoginResponse
        C-->>FE: Result.success
    else 密码错误
        S-->>C: BusinessException
        C-->>FE: Result.error
    end
```

#### 4.1.3 数据库实现

核心 SQL 位于 `backend/src/main/resources/org/backend/mapper/UserMapper.xml`：

```xml
<select id="findByUsername" resultType="org.backend.entity.User">
    select id, username, email, password, avatar, nickname, bio, role, create_time, update_time
    from user
    where username = #{username}
</select>
```

该查询返回 `password` 字段，但密码哈希只在后端 Service 层用于 BCrypt 校验，不会返回给前端。登录成功响应只包含 `token`、`userId`、`username`、`email`、`role`、`avatar`。

#### 4.1.4 数据安全说明

1. 数据库中 `user.password` 保存 BCrypt 哈希，不保存明文密码。
2. 用户名不存在和密码错误统一返回“用户名或密码错误”，减少账号枚举风险。
3. JWT claims 携带 `userId` 和 `role`，后续接口不需要反复查询用户表来识别当前请求用户。

### 4.2 Story 1.2 后端登录态解析与权限基础设施

#### 4.2.1 功能目标

Story 1.2 建立 JWT 解析、请求上下文和登录拦截基础设施。该 Story 本身不直接执行 SQL，但它依赖 Story 1.1 登录查询得到的 `userId` 和 `role`，并把这些信息写入 JWT。

#### 4.2.2 与数据库操作的关系

| 环节 | 是否访问数据库 | 说明 |
| --- | --- | --- |
| 登录时生成 JWT | 是 | 先查询 `user` 表获得 `id`、`role` |
| 访问 `/api/user/**` | 否 | 解析 token，将 `userId`、`role` 写入 `UserContextHolder` |
| 业务 Service 使用当前用户 | 视业务而定 | 例如编辑笔记时再查 `note.user_id` 做归属校验 |

这种设计的优点是：普通受保护接口入口不需要每次访问 `user` 表，但资源级权限仍在 Service 层通过数据库查询确认。

### 4.3 Story 1.3 `/api/admin/**` 管理员保护基础链路

#### 4.3.1 功能目标

Story 1.3 的目标是保护后台接口。管理员登录阶段会查询 `user` 表并校验 `role = 1`；访问 `/api/admin/**` 时，拦截器解析管理端 JWT 并再次校验 token 中的角色。

#### 4.3.2 数据库操作说明

管理员登录复用用户表：

```text
AdminLoginController
  -> UserMapper.findByUsername(username)
  -> user 表
  -> BCrypt 校验
  -> role == 1 校验
  -> JwtUtils.generateAdminToken()
```

数据库中不单独建立管理员表，而是通过 `user.role` 区分：

| role 值 | 含义 |
| --- | --- |
| `0` | 学生 / 普通用户 |
| `1` | 管理员 |

#### 4.3.3 数据库设计评价

该设计符合项目“权限最小化”的约束。对于课程项目演示，`user.role` 能满足普通用户和管理员两类角色需求，避免引入复杂 RBAC 表结构。

### 4.4 Story 1.4 笔记与评论归属校验

#### 4.4.1 功能目标

Story 1.4 负责对象级权限。用户编辑或删除笔记时，不能只相信前端按钮是否显示，而必须由后端查询数据库确认当前用户是否为笔记作者。

#### 4.4.2 笔记归属查询

核心 SQL：

```xml
<select id="selectUserIdById" resultType="java.lang.Integer">
    select user_id
    from note
    where id = #{id}
</select>
```

Service 层处理逻辑：

```java
Integer noteAuthorId = noteMapper.selectUserIdById(id);
if (ObjectUtil.isNull(noteAuthorId)) {
    throw new BusinessException("笔记不存在");
}
if (!currentUserId.equals(noteAuthorId)) {
    throw new BusinessException("无权限编辑该笔记");
}
```

该实现把权限判断放在后端 Service 层，避免用户通过伪造请求越权操作他人的笔记。

#### 4.4.3 笔记更新操作

用户编辑自己的笔记时，后端先查询作者归属和课程存在性，然后更新笔记内容：

```xml
<update id="update" parameterType="org.backend.entity.Note">
    update note
    set title = #{title},
    content = #{content},
    course_id = #{courseId},
    update_time = #{updateTime}
    where id = #{id}
</update>
```

更新字段包括：

| 字段 | 说明 |
| --- | --- |
| `title` | 笔记标题 |
| `content` | Markdown 正文 |
| `course_id` | 所属课程 |
| `update_time` | 更新时间 |

该更新不会修改 `user_id`、`view_count` 和 `create_time`，可以避免编辑操作改变作者、浏览量或创建时间。

#### 4.4.4 笔记删除操作

普通用户删除自己的笔记或管理员删除任意笔记最终都会执行：

```xml
<delete id="deleteById">
    delete from note where id = #{id}
</delete>
```

区别在于权限入口不同：

| 删除场景 | 权限校验 |
| --- | --- |
| 普通用户删除自己的笔记 | `/api/user/**` 登录校验 + Service 查询 `note.user_id` |
| 管理员删除任意笔记 | `/api/admin/**` 管理员校验 + 校验笔记存在 |

由于 `comment.note_id` 外键配置了级联删除，删除笔记时该笔记下的评论会由数据库自动级联删除。

#### 4.4.5 评论插入操作

评论发布由当前登录用户发起，用户 ID 不由前端传入，而是从 `UserContextHolder` 获取。插入 SQL 如下：

```xml
<insert id="insert"
        parameterType="org.backend.entity.Comment"
        useGeneratedKeys="true"
        keyProperty="id">
    insert into comment (
    note_id,
    user_id,
    content,
    create_time,
    update_time
    ) values (
    #{noteId},
    #{userId},
    #{content},
    #{createTime},
    #{updateTime}
    )
</insert>
```

该设计保证评论作者始终以后端登录态为准，避免前端伪造 `userId`。

## 5. Epic 2：课程与笔记公开浏览闭环中的数据库操作

### 5.1 Story 2.1 课程列表前后端联通

#### 5.1.1 功能目标

Story 2.1 实现公开课程列表。匿名访客、学生和管理员均可访问 `/api/course` 查看课程数据。

#### 5.1.2 数据库查询实现

核心 SQL：

```xml
<select id="findAll" resultType="org.backend.entity.Course">
    select id, name, department, create_time, update_time
    from course;
</select>
```

调用链路：

```text
GET /api/course
  -> CourseController.list()
  -> CourseServiceImpl.list()
  -> CourseMapper.findAll()
  -> course 表
```

#### 5.1.3 缓存说明

`CourseServiceImpl.list()` 使用：

```java
@Cacheable(cacheNames = "course", key = "'list'")
```

课程列表读取后会被缓存。由于 Epic 2 的课程公开列表只有查询操作，没有新增、修改或删除课程，因此本 Story 不涉及课程缓存失效。后台课程 CRUD 属于后续增强能力。

### 5.2 Story 2.2 笔记列表接口与分页

#### 5.2.1 功能目标

Story 2.2 实现公开笔记分页列表。用户可以按页浏览笔记，也可以从课程页携带 `courseId` 进入笔记列表。

#### 5.2.2 联表查询实现

核心 SQL：

```xml
<select id="list" resultType="org.backend.vo.NoteListItemVO">
    select n.id,
    n.title,
    n.course_id,
    c.name as course_name,
    n.user_id,
    u.username,
    n.view_count,
    n.create_time
    from note n
    join course c on n.course_id = c.id
    join user u on n.user_id = u.id
    <where>
        <if test="courseId != null">
            n.course_id = #{courseId}
        </if>
        <if test="username != null and username != ''">
            and u.username like concat('%', #{username}, '%')
        </if>
    </where>
    order by n.create_time desc, n.id desc
</select>
```

该查询涉及三张表：

| 表 | 用途 |
| --- | --- |
| `note` | 提供笔记 ID、标题、课程 ID、作者 ID、浏览量、创建时间 |
| `course` | 提供课程名称 `courseName` |
| `user` | 提供作者用户名 `username` |

列表接口不查询 `note.content`，避免分页列表返回大字段，提高列表加载效率。

#### 5.2.3 分页实现

后端使用 PageHelper：

```java
PageHelper.startPage(page, pageSize);
List<NoteListItemVO> noteList = noteMapper.list(courseId, username);
Page<NoteListItemVO> p = (Page<NoteListItemVO>) noteList;
return new PageResult<>(p.getTotal(), p.getResult());
```

分页参数在 Service 层统一规范化：

| 参数 | 规则 |
| --- | --- |
| `page` | 为空或小于 1 时按 1 处理 |
| `pageSize` | 为空或小于 1 时按 10 处理 |
| `pageSize` 上限 | 最大 50 |
| `username` | 去除首尾空格 |

#### 5.2.4 查询缓存

`NoteCacheService.list()` 使用 `note:list` 缓存，缓存键包含页码、每页条数、课程 ID 和作者名：

```text
page:{page}:pageSize:{pageSize}:courseId:{courseId或all}:username:{username}
```

后续笔记创建、编辑、删除等写操作会清理该缓存，避免列表长期展示旧数据。

### 5.3 Story 2.3 笔记详情页与详情接口

#### 5.3.1 功能目标

Story 2.3 实现公开笔记详情页。详情接口返回完整 Markdown 正文、课程名、作者名、浏览量和时间字段。

#### 5.3.2 详情查询实现

核心 SQL：

```xml
<select id="selectById" resultType="org.backend.vo.NoteDetailVO">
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
</select>
```

与列表查询相比，详情查询额外返回：

| 字段 | 用途 |
| --- | --- |
| `content` | Markdown 正文渲染 |
| `update_time` | 记录最后更新时间 |

#### 5.3.3 详情访问流程

当前 `NoteServiceImpl.detail()` 先更新浏览量，再查询详情：

```text
validatePositiveId(id)
  -> noteMapper.incrementViewCount(id)
  -> noteMapper.selectById(id)
  -> 返回 NoteDetailVO
```

如果浏览量更新影响行数为 0，则说明笔记不存在，后端直接抛出“笔记不存在”，不会再查询详情。

### 5.4 Story 2.4 笔记浏览量支持

#### 5.4.1 功能目标

Story 2.4 通过 `note.view_count` 字段记录笔记详情访问次数，为后续统计和热门内容排序提供基础数据。

#### 5.4.2 更新 SQL

核心 SQL：

```xml
<update id="incrementViewCount">
    update note
    set view_count = view_count + 1
    where id = #{id}
</update>
```

该操作只在 `GET /api/note/{id}` 成功访问有效笔记时执行。列表接口和搜索接口不会递增浏览量。

#### 5.4.3 事务控制

`NoteServiceImpl.detail()` 使用：

```java
@Transactional(rollbackFor = Exception.class)
```

因此浏览量递增和详情读取处于同一个 Service 方法中。当前实现重点是简单可演示的访问计数，不包含 UV 去重、IP 限流或浏览日志明细表。

## 6. 关键业务流程汇总

### 6.1 登录与用户查询

```mermaid
flowchart LR
    A["POST /api/user/login"] --> B["UserServiceImpl.login"]
    B --> C["UserMapper.findByUsername"]
    C --> D["user 表"]
    D --> E["BCrypt 校验"]
    E --> F["JwtUtils 签发 user token"]
```

### 6.2 笔记公开浏览

```mermaid
flowchart LR
    A["GET /api/note"] --> B["NoteServiceImpl.list"]
    B --> C["NoteCacheService.list"]
    C --> D["PageHelper 分页"]
    D --> E["NoteMapper.list"]
    E --> F["note/course/user 联表"]
```

### 6.3 笔记详情与浏览量

```mermaid
flowchart LR
    A["GET /api/note/{id}"] --> B["NoteServiceImpl.detail"]
    B --> C["incrementViewCount"]
    C --> D["update note.view_count"]
    D --> E["selectById"]
    E --> F["返回 Markdown 正文和最新浏览量"]
```

### 6.4 归属校验与写操作

```mermaid
flowchart LR
    A["PUT/DELETE /api/user/note/{id}"] --> B["JwtTokenUserInterceptor"]
    B --> C["UserContextHolder 获取当前 userId"]
    C --> D["selectUserIdById 查询 note.user_id"]
    D --> E{"是否为作者"}
    E -- "是" --> F["update 或 delete note"]
    E -- "否" --> G["返回无权限业务错误"]
```

## 7. 数据库操作实现特点

### 7.1 查询操作

查询是 Epic 1 和 Epic 2 中最主要的数据库操作。当前查询可分为三类：

| 查询类型 | 代表 Story | 特点 |
| --- | --- | --- |
| 主键或唯一字段查询 | Story 1.1、1.3、1.4 | 用于登录、管理员校验、归属校验 |
| 公开列表查询 | Story 2.1、2.2 | 面向页面展示，常配合缓存和分页 |
| 联表详情查询 | Story 2.3 | 返回完整正文、作者和课程信息 |

### 7.2 插入操作

Epic 1 和 Epic 2 主线中插入操作较少，主要出现在归属校验相关的评论发布和后续笔记发布链路中。当前实现的共同原则是：

1. 作者 ID 由后端当前登录态生成，不由前端传入。
2. 创建时间和更新时间由应用层显式写入。
3. 插入成功后通过自增主键判断是否写入成功。

### 7.3 更新操作

更新操作主要包括：

| 更新对象 | 触发场景 | 更新字段 |
| --- | --- | --- |
| `note` | 编辑自己的笔记 | `title`、`content`、`course_id`、`update_time` |
| `note.view_count` | 访问笔记详情 | `view_count = view_count + 1` |

编辑笔记时会先进行作者归属校验；浏览量更新则绑定公开详情访问，不要求登录。

### 7.4 删除操作

删除操作在 Epic 1 的归属校验中体现最明显：

| 删除对象 | 权限规则 | 数据库行为 |
| --- | --- | --- |
| 自己的笔记 | 登录用户必须是笔记作者 | `delete from note where id = ?` |

后台管理员删除笔记和评论属于后续 Epic 的治理能力，不纳入 Epic 1 与 Epic 2 的 Story 主体。本报告只在说明权限边界时提及 `/api/admin/**` 的管理员保护基础，不把后续后台治理接口计入本阶段 CRUD 清单。

删除笔记时，评论通过数据库外键级联删除。这降低了业务层逐条删除评论的复杂度，但也意味着当前实现没有软删除和删除审计。

## 8. 各 Story 数据库操作实现总结

### 8.1 Story 1.1 登录接口与 JWT 签发总结

Story 1.1 的数据库操作重点是围绕 `user` 表完成“账号是否存在”和“密码是否正确”的身份确认。用户在前端登录页提交用户名和密码后，请求进入 `LoginController`，再交给 `UserServiceImpl.login()` 处理。Service 层不会直接拼接 SQL，而是调用 `UserMapper.findByUsername()`，由 MyBatis XML 执行 `select id, username, email, password, avatar, nickname, bio, role, create_time, update_time from user where username = #{username}`。这条查询是整个认证链路的起点，返回的数据中包含 BCrypt 密码哈希和角色字段，但这些敏感信息只在后端内部使用，不会直接返回给浏览器。密码校验由 `PasswordEncoder.matches()` 完成，避免明文密码落入业务响应。登录成功后，后端把数据库读取出的 `id` 和 `role` 写入 JWT claims，并返回用户基础信息和 token；登录失败时，用户名不存在和密码错误统一返回“用户名或密码错误”，减少账号枚举风险。该 Story 本身没有插入、更新、删除操作，但它决定了后续所有写接口的当前用户来源。换句话说，Story 1.1 的查询结果不仅用于一次登录响应，还会通过 JWT 延伸到后续请求，成为笔记发布、编辑、删除、评论等数据库写操作的身份依据。

### 8.2 Story 1.2 后端登录态解析与权限基础设施总结

Story 1.2 表面上不直接执行数据库 SQL，它的核心代码集中在 JWT 解析、请求上下文保存和拦截器注册上，但它与数据库操作的关系非常关键。系统在 Story 1.1 中通过 `user` 表查询得到 `userId` 和 `role`，Story 1.2 则负责在后续请求中把这两个数据库身份字段从 JWT 中解析出来，并写入 `UserContextHolder`。这样，`/api/user/**` 下的业务接口不需要每次先查询 `user` 表确认“当前是谁”，可以直接从线程上下文读取当前用户 ID；真正涉及资源级权限时，例如编辑或删除某条笔记，Service 层再查询 `note.user_id` 与当前 `userId` 比较。这个设计把“身份认证”和“资源归属校验”分成两层：第一层通过登录阶段的用户查询与 JWT 解决请求身份，第二层通过业务表查询解决某条数据能不能被操作。它减少了重复查询 `user` 表的开销，也让数据库操作边界更清楚。对于数据库实现而言，这种方式等于把 `user` 表中的身份结果固化成一次请求可复用的上下文，再让 `note`、`comment` 等业务表按需完成精确校验。Story 1.2 没有新增数据表，也没有插入、更新、删除语句，但它为后续所有数据库写操作提供了可信的用户上下文，是权限相关 SQL 能正确执行的前置基础。

### 8.3 Story 1.3 `/api/admin/**` 管理员保护基础链路总结

Story 1.3 的数据库操作仍然以 `user` 表查询为中心，但业务语义从普通登录扩展为后台管理员登录和后台接口保护。管理员登录没有单独建立 `admin` 表，而是复用 `user.role` 字段，其中 `0` 表示学生，`1` 表示管理员。后台登录时，后端同样调用 `UserMapper.findByUsername()` 查询账号、密码哈希和角色字段，再执行 BCrypt 校验。与普通登录不同的是，管理员登录还必须校验 `role == 1`，只有数据库中被标记为管理员的用户才能获得管理端 JWT。访问 `/api/admin/**` 时，`JwtTokenAdminInterceptor` 使用管理端密钥解析 token，并校验 token 类型和角色。该 Story 自身主要涉及查询操作，没有插入、更新和删除，但它对后续后台数据库操作具有强约束作用：后台统计、后台笔记删除、后台评论删除等接口都必须先通过该拦截器。由于管理员身份来自 `user` 表的角色字段，因此数据库设计保持了最小化，没有额外引入复杂 RBAC 表。对课程项目而言，这种实现能清晰体现“同一用户体系、两类权限角色”的设计，并保证后台接口不是只靠前端路由隐藏，而是由后端统一保护。

### 8.4 Story 1.4 笔记与评论归属校验总结

Story 1.4 是 Epic 1 中数据库写操作和权限校验结合最紧密的 Story。它的核心思想是：凡是会修改或删除资源的数据操作，都不能只相信前端传来的参数或按钮状态，必须由后端查询数据库确认资源归属。以笔记编辑为例，`NoteServiceImpl.update()` 先校验笔记 ID，再从 `UserContextHolder` 获取当前用户 ID，随后调用 `NoteMapper.selectUserIdById(id)` 执行 `select user_id from note where id = #{id}`。如果查不到作者，说明笔记不存在；如果查到的 `user_id` 与当前用户不同，则直接抛出无权限错误，后续 `update note set title, content, course_id, update_time where id = ?` 不会执行。删除自己的笔记也是同样流程，先查 `note.user_id`，再执行 `delete from note where id = ?`。评论发布也体现了该原则：`comment.user_id` 不由前端提交，而是由后端当前登录态写入；插入评论前会查询笔记是否存在，避免向不存在的笔记插入评论。该 Story 覆盖查询、插入、更新、删除四类操作：查询用于确认资源和归属，插入用于评论写入，更新用于笔记编辑，删除用于笔记移除。它让数据库操作具备安全边界，是后续内容写入能力能够可靠演示的基础。

### 8.5 Story 2.1 课程列表前后端联通总结

Story 2.1 的数据库操作相对简单，但它是公开浏览闭环的第一个入口。后端 `CourseController` 暴露 `GET /api/course`，`CourseServiceImpl.list()` 调用 `CourseMapper.findAll()`，最终执行 `select id, name, department, create_time, update_time from course` 查询全部课程。该 Story 只涉及查询操作，不包含课程数据的插入、更新或删除；课程管理属于后续后台增强能力。虽然 SQL 简单，但它在产品流程中非常重要，因为课程是笔记归属和筛选的主维度，用户从课程列表进入笔记列表时，会携带 `courseId` 作为后续查询条件。当前 Service 层对课程列表增加了 `@Cacheable(cacheNames = "course", key = "'list'")`，表示课程数据首次读取后会进入缓存，后续相同请求可以减少数据库访问。由于本阶段没有课程写接口，所以这里暂不需要处理课程缓存失效。前端 `/courses` 页面只关心展示课程名称和院系，并提供“查看笔记”跳转。整体看，Story 2.1 是典型的只读查询模块：Controller 负责公开接口，Service 负责缓存和业务出口，Mapper XML 负责 SQL，数据库只返回页面展示所需字段，结构清晰，适合作为课程项目中最基础的数据查询示例。

### 8.6 Story 2.2 笔记列表接口与分页总结

Story 2.2 的数据库操作重点是分页查询和多表联查。笔记列表页不能只展示 `note` 表里的原始字段，还需要显示课程名和作者名，因此 `NoteMapper.list()` 使用 `note`、`course`、`user` 三表 join：`note.course_id = course.id` 用于取得课程名称，`note.user_id = user.id` 用于取得作者用户名。查询返回 `id`、`title`、`course_id`、`course_name`、`user_id`、`username`、`view_count`、`create_time` 等列表展示字段，并刻意不返回 `content` 大字段，避免分页列表加载过重。该 Story 支持 `courseId` 筛选和 `username` 模糊筛选，Service 层会对 `page`、`pageSize`、`username` 做规范化，`pageSize` 最大限制为 50，随后通过 PageHelper 完成分页。当前实现还引入 `NoteCacheService.list()`，缓存键由页码、每页条数、课程 ID 和用户名共同组成，保证不同查询条件不会互相污染。Story 2.2 不涉及插入、更新或删除，但它与后续写操作存在缓存一致性关系：笔记创建、编辑、删除后需要清理 `note:list` 缓存，否则列表可能显示旧数据。该 Story 展示了项目中典型的“面向页面 DTO 的联表查询”实现方式。

### 8.7 Story 2.3 笔记详情页与详情接口总结

Story 2.3 的数据库操作由“更新浏览量”和“查询详情”两个步骤组成。用户打开 `/notes/:id` 时，前端调用 `GET /api/note/{id}`，后端进入 `NoteServiceImpl.detail()`。Service 层先校验 ID 是否为正数，然后调用 `NoteMapper.incrementViewCount(id)` 执行 `update note set view_count = view_count + 1 where id = #{id}`。如果影响行数为 0，说明该笔记不存在，后端立即返回业务错误，不会继续查询详情。更新成功后，再调用 `NoteMapper.selectById(id)` 查询详情数据。详情查询同样使用 `note`、`course`、`user` 三表联查，但与列表不同，它会返回 `note.content` 和 `update_time`，供前端 Markdown 预览组件渲染完整正文并展示更新时间。这个流程把浏览量递增放在详情查询前，可以保证返回给前端的 `viewCount` 是递增后的最新值。该 Story 没有插入和删除操作，但同时包含更新和查询，并通过 `@Transactional(rollbackFor = Exception.class)` 把二者放在同一个业务方法内。当前实现没有单独的浏览日志表，也没有 UV 去重，适合课程项目的最小可演示目标：只要有效详情被访问，`note.view_count` 就累加一次。

### 8.8 Story 2.4 笔记浏览量支持总结

Story 2.4 是对 Story 2.3 中更新操作的进一步明确和验收固化。数据库层面，它围绕 `note.view_count` 字段实现一个非常直接的计数器：每次成功访问有效笔记详情，就执行 `view_count = view_count + 1`。该操作的实现位置不是前端，也不是单独的统计服务，而是在后端详情 Service 中完成，因此用户无法通过前端页面状态决定是否增加浏览量，浏览量口径统一绑定 `GET /api/note/{id}`。列表接口、搜索接口和编辑回显接口都不会调用 `incrementViewCount()`，避免浏览量被非阅读行为污染。该 Story 主要涉及更新操作，同时依赖详情查询返回更新后的结果；不存在笔记 ID 时，更新影响行数为 0，Service 层抛出“笔记不存在”，从而避免无效 ID 产生统计数据。当前设计没有浏览记录明细表，因此无法统计独立访客、访问来源或访问时间序列，但它换来了实现简单、性能开销低、易于演示的优点。后续后台统计和热门内容排序可以直接复用 `note.view_count` 字段。对于课程报告而言，该 Story 是一个典型的“业务计数型 update 操作”案例，体现了写操作与查询接口结合时的边界控制。

## 9. 权限与数据库操作的关系

### 9.1 后端强制权限

数据库写操作不能只靠前端守卫控制。当前实现的后端权限边界如下：

| API 范围 | 拦截器 | 作用 |
| --- | --- | --- |
| `/api/user/**` | `JwtTokenUserInterceptor` | 要求普通用户登录，解析 `userId`、`role` |
| `/api/admin/**` | `JwtTokenAdminInterceptor` | 要求管理员 token，校验 `role = 1` |
| `/api/course/**` | 无登录拦截 | 公开课程浏览 |
| `/api/note/**` | 无登录拦截 | 公开笔记列表和详情浏览 |

### 9.2 Service 层归属校验

对象级权限通过查询数据库确认。例如编辑或删除笔记时，Service 层先查询 `note.user_id`，再与当前登录用户 ID 比较。这样即使用户绕过前端按钮直接构造 HTTP 请求，后端仍然可以拒绝越权操作。

## 10. 测试与验收建议

### 10.1 Epic 1 测试建议

| 测试场景 | 操作 | 预期结果 |
| --- | --- | --- |
| 正确用户名密码登录 | 调用 `POST /api/user/login` | 返回 JWT、`userId`、`role` |
| 错误密码登录 | 调用 `POST /api/user/login` | 返回“用户名或密码错误” |
| 无 token 访问用户写接口 | 调用 `/api/user/**` | 返回 `401` |
| 普通用户访问后台接口 | 调用 `/api/admin/**` | 返回 `401` 或 `403` |
| 非作者编辑笔记 | 调用 `PUT /api/user/note/{id}` | 返回无权限错误，数据库不更新 |
| 作者删除自己的笔记 | 调用 `DELETE /api/user/note/{id}` | 删除成功，关联评论级联删除 |

### 10.2 Epic 2 测试建议

| 测试场景 | 操作 | 预期结果 |
| --- | --- | --- |
| 查询课程列表 | `GET /api/course` | 返回课程数组 |
| 查询笔记列表 | `GET /api/note?page=1&pageSize=10` | 返回 `total` 和当前页 `rows` |
| 按课程筛选笔记 | `GET /api/note?courseId=1` | 只返回对应课程笔记 |
| 查看笔记详情 | `GET /api/note/{id}` | 返回 Markdown 正文、课程、作者、浏览量 |
| 浏览量递增 | 连续请求详情接口 | `viewCount` 每次加 1 |
| 查询不存在笔记 | `GET /api/note/{不存在id}` | 返回“笔记不存在”，不返回空详情 |

### 10.3 建议执行命令

后端测试：

```powershell
cd D:\Project\Java\springboot-quickstart\SaaS\backend
.\mvnw.cmd test
```

前端类型检查：

```powershell
cd D:\Project\Java\springboot-quickstart\SaaS\frontend
pnpm type-check
```

## 11. 当前限制与后续优化

1. `GET /api/course` 当前返回全部课程，未提供分页、排序或院系筛选。
2. `GET /api/note` 列表接口不返回 Markdown 正文，这是为了控制分页数据量；如需摘要，可后续增加摘要字段或搜索专用接口。
3. 浏览量按详情请求次数累计，未做用户去重、IP 限流或 UV 统计。
4. 浏览量递增后没有立即清理 `note:list` 缓存，列表页可能在缓存 TTL 内展示旧浏览量。
5. 普通用户删除自己评论的接口尚未实现，Epic 1 只覆盖评论发布时的当前用户写入。
6. 本阶段删除自己的笔记是物理删除，当前没有软删除、审计日志和恢复机制。
7. `NoteMapper.update` 和 `deleteById` 的 SQL 只按 `id` 操作，作者归属条件由 Service 层前置校验完成；后续可考虑在 SQL 条件中加入 `user_id` 形成双保险。

## 12. 结论

Epic 1 和 Epic 2 已经覆盖项目最小可演示闭环中的核心数据库操作。Epic 1 通过 `user` 表查询、JWT 签发、登录态解析和 `note.user_id` 归属查询，建立了用户身份与资源权限边界；Epic 2 通过课程查询、笔记分页联查、笔记详情联查和浏览量更新，建立了公开内容浏览闭环。

从数据库操作角度看，当前实现具有以下特点：

1. 查询路径清晰，复杂查询集中在 MyBatis XML 中实现。
2. 写操作在 Service 层进行事务控制和业务校验。
3. 权限相关数据库操作不依赖前端状态，而是以后端拦截器和 Service 层查询为准。
4. 数据库表关系满足课程项目所需的用户、课程、笔记、评论四类核心实体。
5. 当前实现适合作为课程项目的阶段性成果展示，后续可继续补充软删除、操作审计、浏览去重和更细粒度权限模型。

## 13. 参考文件

| 类型 | 文件 |
| --- | --- |
| Epic / Story 拆分 | `docs/exec-plans/active/campus-notes-mvp-epics-stories.md` |
| Epic 1 技术报告 | `docs/技术报告/Epic1-认证与授权基础/` |
| Epic 2 技术报告 | `docs/技术报告/Epic2-课程与笔记公开浏览闭环/` |
| 后端架构 | `docs/architecture/backend.md` |
| 数据模型 | `docs/architecture/data-model.md` |
| 数据库参考 | `docs/references/database-reference.md` |
| API 契约 | `docs/references/api-contracts.md` |
| 权限矩阵 | `docs/references/permissions-matrix.md` |
| 用户 Mapper | `backend/src/main/resources/org/backend/mapper/UserMapper.xml` |
| 课程 Mapper | `backend/src/main/resources/org/backend/mapper/CourseMapper.xml` |
| 笔记 Mapper | `backend/src/main/resources/org/backend/mapper/NoteMapper.xml` |
| 评论 Mapper | `backend/src/main/resources/org/backend/mapper/CommentMapper.xml` |
| 用户 Service | `backend/src/main/java/org/backend/service/impl/UserServiceImpl.java` |
| 笔记 Service | `backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java` |
| 评论 Service | `backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java` |

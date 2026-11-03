# 接口文档

## 1. 文档说明

### 1.1 文档约定

- 本文档按当前仓库实际后端代码整理
- 不再拆分“已实现接口说明”和“未实现接口说明”
- 所有接口统一放在对应业务模块下
- 每个接口直接在正文中标注当前状态

## 2. 通用说明

### 2.1 基础约定

- 基础路径：按控制器实际映射路径
- 数据格式：`application/json`
- 字符编码：`UTF-8`
- 响应封装：统一使用 `Result`

### 2.2 通用响应数据

参数格式：`application/json`

参数说明：

| 参数名 | 类型 | 是否必须 | 备注 |
| --- | --- | --- | --- |
| code | number | 必须 | 响应码，`1` 代表成功，`0` 代表失败 |
| message | string | 必须 | 提示信息，成功时通常为 `success` |
| data | object | 非必须 | 返回的数据 |

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": []
}
```

### 2.3 课程实体数据

参数格式：`application/json`

参数说明：

| 参数名 | 类型 | 是否必须 | 备注 |
| --- | --- | --- | --- |
| id | number | 非必须 | 课程 ID |
| name | string | 非必须 | 课程名称 |
| department | string | 非必须 | 开课院系 |
| createTime | string | 非必须 | 创建时间，对应数据库字段 `create_time` |
| updateTime | string | 非必须 | 更新时间，对应数据库字段 `update_time` |

说明：

- `create_time`、`update_time` 通过 MyBatis 驼峰映射转为 `createTime`、`updateTime`
- 实体中时间类型为 `LocalDateTime`
- 当前代码中未见统一时间格式化配置，实际 JSON 时间格式以运行时 Jackson 配置为准

## 3. 用户管理

### 3.1 用户登录

#### 3.1.1 基本信息

请求路径：`/api/user/login`

请求方式：`POST`

接口描述：该接口用于用户登录。

#### 3.1.2 请求参数

参数说明：

当前仓库中未发现该接口的 Controller、Service、Mapper 和 JWT 生成逻辑，暂无实际请求参数定义。

#### 3.1.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": null
}
```

## 4. 课程管理

### 4.1 课程列表查询

#### 4.1.1 基本信息

请求路径：`/api/course`

请求方式：`GET`

接口描述：该接口用于查询全部课程数据。

#### 4.1.2 请求参数

参数说明：

该接口无请求参数。

请求参数样例：

```http
GET /api/course
```

#### 4.1.3 响应数据

参数格式：`application/json`

参数说明：

外层响应结构：

| 参数名 | 类型 | 是否必须 | 备注 |
| --- | --- | --- | --- |
| code | number | 必须 | 响应码，`1` 代表成功，`0` 代表失败 |
| message | string | 必须 | 提示信息 |
| data | array | 必须 | 课程列表数据 |

`data` 中单个课程对象结构：

| 参数名 | 类型 | 是否必须 | 备注 |
| --- | --- | --- | --- |
| id | number | 非必须 | 课程 ID |
| name | string | 非必须 | 课程名称 |
| department | string | 非必须 | 开课院系 |
| createTime | string | 非必须 | 创建时间 |
| updateTime | string | 非必须 | 更新时间 |

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": [
    {
      "id": 1,
      "name": "数据结构",
      "department": "计算机学院",
      "createTime": "2026-03-20T10:00:00",
      "updateTime": "2026-03-20T10:00:00"
    },
    {
      "id": 2,
      "name": "操作系统",
      "department": "计算机学院",
      "createTime": "2026-03-21T09:30:00",
      "updateTime": "2026-03-21T09:30:00"
    }
  ]
}
```

#### 4.1.4 补充说明

- 当前代码执行链路为 `CourseController.list -> CourseService.list -> CourseMapper.findAll`
- 当前 Mapper SQL 为：

```sql
select id, name, department, create_time, update_time
from course;
```

- 当前实现为“查询全部课程”，没有分页、关键字搜索、排序参数
- 当前实际路径只有 `/api/course`，没有 `/api/course/list` 兼容映射
- 当前接口没有登录校验、JWT 校验或管理员权限校验
- 当前代码未见统一异常处理器，数据库异常时不一定会包装成 `Result`

### 4.2 后台课程列表查询

#### 4.2.1 基本信息

请求路径：`/api/admin/course`

请求方式：`GET`

接口描述：该接口用于后台课程列表查询。

#### 4.2.2 请求参数

参数说明：

当前仓库中未发现该接口的 Controller、Service、Mapper，暂无实际请求参数定义。

#### 4.2.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": [
    {
      "id": 1,
      "name": "数据结构",
      "department": "计算机学院",
      "createTime": "2026-03-20T10:00:00",
      "updateTime": "2026-03-20T10:00:00"
    }
  ]
}
```

### 4.3 新增课程

#### 4.3.1 基本信息

请求路径：`/api/admin/course`

请求方式：`POST`

接口描述：该接口用于后台新增课程。

#### 4.3.2 请求参数

参数说明：

当前仓库中未发现该接口实现，暂无实际请求参数定义。

#### 4.3.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "id": 3,
    "name": "数据库原理",
    "department": "计算机学院",
    "createTime": "2026-03-23T20:00:00",
    "updateTime": "2026-03-23T20:00:00"
  }
}
```

### 4.4 修改课程

#### 4.4.1 基本信息

请求路径：`/api/admin/course/{id}`

请求方式：`PUT`

接口描述：该接口用于后台修改课程。

#### 4.4.2 请求参数

参数说明：

当前仓库中未发现该接口实现，暂无实际请求参数定义。

#### 4.4.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "id": 3,
    "name": "数据库系统原理",
    "department": "计算机学院",
    "createTime": "2026-03-23T20:00:00",
    "updateTime": "2026-03-23T20:10:00"
  }
}
```

### 4.5 删除课程

#### 4.5.1 基本信息

请求路径：`/api/admin/course/{id}`

请求方式：`DELETE`

接口描述：该接口用于后台删除课程。

#### 4.5.2 请求参数

参数说明：

当前仓库中未发现该接口实现，暂无实际请求参数定义。

#### 4.5.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": null
}
```

## 5. 笔记管理

### 5.1 笔记列表查询

#### 5.1.1 基本信息

请求路径：`/api/note`

请求方式：`GET`

接口描述：该接口用于查询笔记列表。

#### 5.1.2 请求参数

参数说明：

当前仓库中仅有 `Note` 实体，未发现该接口 Controller，暂无实际请求参数定义。

#### 5.1.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "total": 2,
    "rows": [
      {
        "id": 1,
        "title": "数据结构期末复习提纲",
        "content": "# 线性表\n\n重点内容整理",
        "userId": 1,
        "courseId": 1,
        "viewCount": 23,
        "createTime": "2026-03-20T10:00:00"
      },
      {
        "id": 2,
        "title": "操作系统重点总结",
        "content": "# 进程管理\n\n常见考点",
        "userId": 2,
        "courseId": 2,
        "viewCount": 17,
        "createTime": "2026-03-21T11:00:00"
      }
    ]
  }
}
```

### 5.2 根据 ID 查询笔记详情

#### 5.2.1 基本信息

请求路径：`/api/note/{id}`

请求方式：`GET`

接口描述：该接口用于查询笔记详情。

#### 5.2.2 请求参数

参数说明：

当前仓库中未发现该接口的 Controller、Service、Mapper，暂无实际请求参数定义。

#### 5.2.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "id": 1,
    "title": "数据结构期末复习提纲",
    "content": "# 线性表\n\n重点内容整理",
    "userId": 1,
    "courseId": 1,
    "viewCount": 23,
    "createTime": "2026-03-20T10:00:00"
  }
}
```

### 5.3 发布笔记

#### 5.3.1 基本信息

请求路径：`/api/note`

请求方式：`POST`

接口描述：该接口用于发布笔记。

#### 5.3.2 请求参数

参数说明：

当前仓库中未发现该接口的 Controller、Service、Mapper，暂无实际请求参数定义。

#### 5.3.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "id": 3,
    "title": "计算机网络复习笔记",
    "content": "# 应用层\n\nHTTP、DNS 重点总结",
    "userId": 1,
    "courseId": 3,
    "viewCount": 0,
    "createTime": "2026-03-23T20:30:00"
  }
}
```

### 5.4 修改笔记

#### 5.4.1 基本信息

请求路径：`/api/note/{id}`

请求方式：`PUT`

接口描述：该接口用于修改笔记。

#### 5.4.2 请求参数

参数说明：

当前仓库中未发现该接口的 Controller、Service、Mapper，暂无实际请求参数定义。

#### 5.4.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "id": 3,
    "title": "计算机网络考试重点",
    "content": "# 应用层\n\n更新后的复习内容",
    "userId": 1,
    "courseId": 3,
    "viewCount": 5,
    "createTime": "2026-03-23T20:30:00"
  }
}
```

### 5.5 删除笔记

#### 5.5.1 基本信息

请求路径：`/api/note/{id}`

请求方式：`DELETE`

接口描述：该接口用于删除笔记。

#### 5.5.2 请求参数

参数说明：

当前仓库中未发现该接口的 Controller、Service、Mapper，暂无实际请求参数定义。

#### 5.5.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": null
}
```

### 5.6 后台笔记列表查询

#### 5.6.1 基本信息

请求路径：`/api/admin/note`

请求方式：`GET`

接口描述：该接口用于后台查询笔记列表。

#### 5.6.2 请求参数

参数说明：

当前仓库中未发现该接口实现，暂无实际请求参数定义。

#### 5.6.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "total": 2,
    "rows": [
      {
        "id": 1,
        "title": "数据结构期末复习提纲",
        "content": "# 线性表\n\n重点内容整理",
        "userId": 1,
        "courseId": 1,
        "viewCount": 23,
        "createTime": "2026-03-20T10:00:00"
      },
      {
        "id": 2,
        "title": "操作系统重点总结",
        "content": "# 进程管理\n\n常见考点",
        "userId": 2,
        "courseId": 2,
        "viewCount": 17,
        "createTime": "2026-03-21T11:00:00"
      }
    ]
  }
}
```

### 5.7 后台删除笔记

#### 5.7.1 基本信息

请求路径：`/api/admin/note/{id}`

请求方式：`DELETE`

接口描述：该接口用于后台删除笔记。

#### 5.7.2 请求参数

参数说明：

当前仓库中未发现该接口实现，暂无实际请求参数定义。

#### 5.7.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": null
}
```

## 6. 评论管理

### 6.1 评论列表查询

#### 6.1.1 基本信息

请求路径：`/api/note/{noteId}/comments`

请求方式：`GET`

接口描述：该接口用于查询评论列表。

#### 6.1.2 请求参数

参数说明：

当前仓库中仅有 `Comment` 实体，未发现该接口 Controller，暂无实际请求参数定义。

#### 6.1.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": [
    {
      "id": 1,
      "noteId": 1,
      "userId": 2,
      "content": "这份复习资料整理得很清晰。",
      "createTime": "2026-03-23T19:00:00"
    },
    {
      "id": 2,
      "noteId": 1,
      "userId": 3,
      "content": "谢谢分享，期末复习很有帮助。",
      "createTime": "2026-03-23T19:10:00"
    }
  ]
}
```

### 6.2 添加评论

#### 6.2.1 基本信息

请求路径：`/api/comment`

请求方式：`POST`

接口描述：该接口用于添加评论。

#### 6.2.2 请求参数

参数说明：

当前仓库中未发现该接口的 Controller、Service、Mapper，暂无实际请求参数定义。

#### 6.2.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "id": 3,
    "noteId": 1,
    "userId": 1,
    "content": "这部分内容我再补充一下例题。",
    "createTime": "2026-03-23T20:40:00"
  }
}
```

### 6.3 删除评论

#### 6.3.1 基本信息

请求路径：`/api/comment/{id}`

请求方式：`DELETE`

接口描述：该接口用于删除评论。

#### 6.3.2 请求参数

参数说明：

当前仓库中未发现该接口的 Controller、Service、Mapper，暂无实际请求参数定义。

#### 6.3.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": null
}
```

### 6.4 后台删除评论

#### 6.4.1 基本信息

请求路径：`/api/admin/comment/{id}`

请求方式：`DELETE`

接口描述：该接口用于后台删除评论。

#### 6.4.2 请求参数

参数说明：

当前仓库中未发现该接口实现，暂无实际请求参数定义。

#### 6.4.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": null
}
```

## 7. 后台管理

### 7.1 统计面板查询

#### 7.1.1 基本信息

请求路径：`/api/admin/stats`

请求方式：`GET`

接口描述：该接口用于后台统计面板查询。

#### 7.1.2 请求参数

参数说明：

当前仓库中未发现该接口实现，暂无实际请求参数定义。

#### 7.1.3 响应数据

参数格式：`application/json`

参数说明：

当前仓库中未发现该接口实现，暂无实际响应结构定义。

响应数据样例：

```json
{
  "code": 1,
  "message": "success",
  "data": {
    "totalUsers": 12,
    "totalNotes": 35,
    "totalComments": 56,
    "totalViews": 289
  }
}
```

## 8. 备注

### 8.1 Markdown 导入方案

按项目约定，Markdown 导入默认采用前端导入方案：

- 前端通过 `FileReader` 读取 `.md` 或 `.markdown`
- 回填编辑器
- 继续走普通发布流程

当前实际后端代码中没有服务端 Markdown 导入接口。

### 8.2 当前代码现状

- 当前真实已实现的 Controller 接口只有 `GET /api/course`
- 当前未发现 JWT 登录态解析、管理员拦截器、统一异常处理器
- 当前实体 `User`、`Note`、`Comment` 已存在，但尚未形成实际接口闭环

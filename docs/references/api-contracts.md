# 接口契约

## 目的
以便于查询的方式展示当前后端接口和目标 API 面，而不把两者混写在一起。

## 何时阅读
在接入前端请求、实现新控制器或核对某个接口是否已经存在时阅读。

## 事实来源
当前 `backend/src/main/java` 下的后端代码，以及归档中的接口说明。

## 最后更新
BCrypt 密码处理说明已于 2026-04-03 加入。

## 响应包裹结构
当前已实现的后端响应统一使用 `Result`：

| 字段 | 类型 | 含义 |
| --- | --- | --- |
| `code` | number | `1` 表示成功，`0` 表示失败 |
| `message` | string | 响应消息 |
| `data` | any | 业务载荷 |

## 当前已实现接口

### 课程
| 方法 | 路径 | 状态 | 说明 |
| --- | --- | --- | --- |
| `GET` | `/api/course` | 已实现 | 通过 `CourseController.list()` 返回全部课程 |

### 当前实现补充说明
- 当前课程接口没有登录校验。
- 当前代码没有后台权限保护。
- 除显式返回 `Result` 外，没有发现统一异常包装层。

## 目标 MVP 接口

### 认证
| 方法 | 路径 | 目标状态 |
| --- | --- | --- |
| `POST` | `/api/user/login` | 计划纳入 MVP |

认证说明：
- `POST /api/user/login` 只把请求密码作为输入使用，然后与 `user.password` 中保存的 BCrypt 哈希进行比对。
- 未来若新增注册或重置密码接口，提交密码必须在持久化前通过 BCrypt 哈希。
- 认证相关响应绝不能返回 `password` 字段或其哈希值。

### 课程
| 方法 | 路径 | 目标状态 |
| --- | --- | --- |
| `GET` | `/api/course` | 已实现并保留 |
| `GET` | `/api/admin/course` | 计划纳入 P1 |
| `POST` | `/api/admin/course` | 计划纳入 P1 |
| `PUT` | `/api/admin/course/{id}` | 计划纳入 P1 |
| `DELETE` | `/api/admin/course/{id}` | 计划纳入 P1 |

### 笔记
| 方法 | 路径 | 目标状态 |
| --- | --- | --- |
| `GET` | `/api/note` | 计划纳入 MVP |
| `GET` | `/api/note/{id}` | 计划纳入 MVP |
| `POST` | `/api/note` | 计划纳入 MVP |
| `PUT` | `/api/note/{id}` | 计划纳入 MVP |
| `DELETE` | `/api/note/{id}` | 计划纳入 MVP |

### 评论
| 方法 | 路径 | 目标状态 |
| --- | --- | --- |
| `GET` | `/api/note/{noteId}/comments` | 计划纳入 MVP |
| `POST` | `/api/comment` | 计划纳入 MVP |
| `DELETE` | `/api/comment/{id}` | 计划中的扩展项 |

### 后台审核与统计
| 方法 | 路径 | 目标状态 |
| --- | --- | --- |
| `GET` | `/api/admin/stats` | 计划纳入 MVP |
| `DELETE` | `/api/admin/note/{id}` | 计划纳入 MVP |
| `DELETE` | `/api/admin/comment/{id}` | 计划纳入 MVP |

## Markdown 导入契约
- 默认行为是纯前端导入。
- 当前代码中不存在服务端导入接口。
- 只有用户明确要求时，服务端导入接口才有引入理由。

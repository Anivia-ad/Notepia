# API 路径快照

## 目的

导出当前后端控制器中已经注册的 API 路径，作为可快速查阅的事实快照。

## 事实来源

- `backend/src/main/java/org/backend/controller/*.java`
- `backend/src/main/java/org/backend/controller/admin/*.java`

## 最后更新

已根据当前代码实现更新到 2026-05-17。

## 导出范围说明

- 仅统计当前 Spring MVC 控制器中显式声明的 HTTP 接口。
- 路径按类级 `@RequestMapping` 与方法级映射合并。
- 同一方法声明多个路径时，逐条展开。

## API 列表

| HTTP 方法 | 路径 | 控制器 |
| --- | --- | --- |
| `GET` | `/api/admin/comment` | `AdminCommentController` |
| `DELETE` | `/api/admin/comment/{id}` | `AdminCommentController` |
| `GET` | `/api/admin/comment/note-titles` | `AdminCommentController` |
| `POST` | `/api/admin/login` | `AdminLoginController` |
| `DELETE` | `/api/admin/note/{id}` | `AdminNoteController` |
| `GET` | `/api/admin/stats` | `AdminStatsController` |
| `GET` | `/api/course` | `CourseController` |
| `GET` | `/api/note/{noteId}/comments` | `CommentController` |
| `GET` | `/api/note` | `NoteController` |
| `GET` | `/api/note/search` | `NoteController` |
| `GET` | `/api/note/{id}` | `NoteController` |
| `GET` | `/api/oauth/authorize/github` | `OAuthController` |
| `GET` | `/api/oauth/callback/github` | `OAuthController` |
| `POST` | `/api/oauth/exchange/github` | `OAuthController` |
| `POST` | `/api/user/comments` | `UserCommentController` |
| `POST` | `/api/user/login` | `LoginController` |
| `DELETE` | `/api/user/account` | `UserController` |
| `PUT` | `/api/user/email` | `UserController` |
| `GET` | `/api/user/notes` | `UserController` |
| `GET` | `/api/user/profile` | `UserController` |
| `PUT` | `/api/user/profile` | `UserController` |
| `POST` | `/api/user/register` | `UserController` |
| `PUT` | `/api/user/reset-password` | `UserController` |
| `GET` | `/api/user/stats` | `UserController` |
| `GET` | `/api/user/note/collections` | `UserNoteController` |
| `DELETE` | `/api/user/note/{id}` | `UserNoteController` |
| `GET` | `/api/user/note/{id}/edit` | `UserNoteController` |
| `POST` | `/api/user/note` | `UserNoteController` |
| `PUT` | `/api/user/note/{id}` | `UserNoteController` |
| `POST` | `/api/user/verification/send-code` | `VerificationController` |
| `POST` | `/api/verification/send-code` | `VerificationController` |

## 控制器汇总

| 控制器 | 类级前缀 | 接口数 |
| --- | --- | --- |
| `AdminCommentController` | `/api/admin/comment` | 3 |
| `AdminLoginController` | `/api/admin` | 1 |
| `AdminNoteController` | `/api/admin/note` | 1 |
| `AdminStatsController` | `/api/admin` | 1 |
| `CommentController` | `/api` | 1 |
| `CourseController` | `/api/course` | 1 |
| `LoginController` | 无 | 1 |
| `NoteController` | `/api/note` | 3 |
| `OAuthController` | `/api/oauth` | 3 |
| `UserCommentController` | `/api/user/comments` | 1 |
| `UserController` | `/api/user` | 7 |
| `UserNoteController` | `/api/user/note` | 5 |
| `VerificationController` | `/api` | 2 |

## 备注

- `VerificationController` 的发送验证码接口同时暴露 `/api/verification/send-code` 与 `/api/user/verification/send-code` 两个别名路径。
- `LoginController` 直接在方法上声明完整路径 `/api/user/login`，没有类级 `@RequestMapping`。
- `OAuthController` 当前只启用 GitHub provider；回调成功后先跳转前端 `/oauth/callback?ticket=...`，再由前端调用 `/api/oauth/exchange/github` 交换本项目登录态。

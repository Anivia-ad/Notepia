# 测试报告（按 Epic / Story 分类）

> 本文档汇总各 Story 的可演示测试证据，作为课程交付与答辩材料。
> 编写规范见 `docs/references/testing-strategy.md`；当前覆盖事实见 `docs/architecture/testing.md`。

## 文档约定

每个 Story 含 4 个固定区块：

| 区块 | 内容 |
|---|---|
| **后端 API 测试（ApiFox）** | 接口路径、用例清单、ApiFox 截图 |
| **前端页面测试（浏览器）** | 操作步骤、验收点、浏览器截图 |
| **后端单元测试** | 已有 / 应补的 JUnit 用例位置与跑测命令 |
| **前端 vitest** | 已有 / 应补的 vitest 用例位置与跑测命令 |

无内容的区块标注 `— 无（说明原因）`，不留空区块。

## 截图存放

所有截图在 `docs/references/screenshots/<epic-name>/<story-工具-场景>.png`，命名规则见 `screenshots/README.md`。

## 跑测命令汇总

```bash
# 后端全量（除冒烟测试，避开 MySQL/Redis 依赖）
cd backend
mvn test -Dtest='!BackendApplicationTests'

# 后端某个测试类
mvn test -Dtest=LoginControllerTest

# 前端全量
cd frontend
pnpm test:run
```

最近一次全量跑测结果：后端 `Tests run: 37, Failures: 0`；前端 `Tests 30 passed`。

---

## Epic 1：认证与授权基础

**业务定位**：负责用户登录、JWT 会话凭证签发与校验、学生/管理员两档角色控制，以及笔记/评论的归属校验。是整个系统进入受保护功能（发布、评论、后台）前必须经过的安全闸门。

### Story 1.1：登录 JWT

**状态**：done
**关键代码**：`LoginController.java`、`UserServiceImpl.login(...)`、`JwtUtils.generateUserToken(...)`
**业务说明**：学生在登录页输入账号密码，后端校验通过后签发携带 `userId` 与 `role` 的 JWT，作为后续所有受保护请求的身份凭证；同时提供错误账号/密码/空字段的标准化错误反馈，是用户进入系统的第一道入口。

#### 后端 API 测试（ApiFox）

接口：`POST /api/user/login`

| 用例 | 输入 | 期望 | 截图 |
|---|---|---|---|
| 正常登录 | `{username:"student1", password:"111"}` | 200 + `code=1` + `data.token` 非空 | `screenshots/epic-1-auth/1.1-login-apifox-success.png` |
| 密码错误 | `{username:"student1", password:"wrong"}` | 200 + `code=0` + `message="用户名或密码错误"` | `screenshots/epic-1-auth/1.1-login-apifox-wrong-password.png` |
| 用户名为空 | `{username:"", password:"111"}` | 200 + `code=0` + `message` 含 "用户名不能为空" | `screenshots/epic-1-auth/1.1-login-apifox-empty-username.png` |
| 账号不存在 | `{username:"ghost", password:"111"}` | 200 + `code=0` + `message="用户名或密码错误"` | `screenshots/epic-1-auth/1.1-login-apifox-no-user.png` |

#### 前端页面测试（浏览器）

页面：`/login`

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 不填写直接点击「登录」 | 表单字段红色边框 + 校验提示 | `screenshots/epic-1-auth/1.1-login-page-empty.png` |
| 2 | 输入正确账号密码 | 跳转 `/notes`，右上角显示用户名 | `screenshots/epic-1-auth/1.1-login-page-success.png` |
| 3 | 输入错误密码 | 红色 ElMessage 提示 | `screenshots/epic-1-auth/1.1-login-page-wrong.png` |
| 4 | DevTools Network 面板 | 后续请求 `Authorization: Bearer ...` 头存在 | `screenshots/epic-1-auth/1.1-login-page-network-token.png` |

#### 后端单元测试

- 文件：`backend/src/test/java/org/backend/controller/LoginControllerTest.java`
- 用例数：3
- 跑测：`mvn test -Dtest=LoginControllerTest`

#### 前端 vitest

— 无（登录页 UI 行为不在 vitest 覆盖范围，由浏览器测试代替）。

---

### Story 1.2：认证基础设施（JWT 拦截器）

**状态**：done
**关键代码**：`JwtTokenUserInterceptor.java`、`JwtUtils.java`、`UserContextHolder.java`
**业务说明**：在每次请求进入业务 Controller 前，由拦截器解析 `Authorization: Bearer` 中的 JWT，验证签名与有效期，并把当前 `userId` 注入到 ThreadLocal，供下游 Service 直接读取。token 缺失/过期/篡改时统一返回 401，由前端拦截器接管登出跳转。

#### 后端 API 测试（ApiFox）

接口：任意需登录接口，例如 `GET /api/user/profile`

| 用例 | 请求头 | 期望 | 截图 |
|---|---|---|---|
| 无 Authorization 头 | — | 401 + `code=0` + `message="登录已过期，请重新登录"` | `screenshots/epic-1-auth/1.2-profile-apifox-no-token.png` |
| 合法 Bearer | `Authorization: Bearer <valid>` | 200 + `code=1` + 用户信息 | `screenshots/epic-1-auth/1.2-profile-apifox-valid-token.png` |
| 过期 / 篡改 token | `Authorization: Bearer expired` | 401 + 同上 | `screenshots/epic-1-auth/1.2-profile-apifox-expired-token.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | localStorage 删除 token 后访问 `/notes/publish` | 自动跳 `/login` 并带 `?redirect=` | `screenshots/epic-1-auth/1.2-no-token-redirect.png` |
| 2 | 后端故意返回 401 | 前端清 token + 跳 `/login` + ElMessage 提示 | `screenshots/epic-1-auth/1.2-401-handler.png` |

#### 后端单元测试

- 文件：`backend/src/test/java/org/backend/interceptor/JwtTokenUserInterceptorTest.java`
- 用例数：3
- 跑测：`mvn test -Dtest=JwtTokenUserInterceptorTest`

#### 前端 vitest

— 无（鉴权跳转逻辑在 `request.ts` 拦截器中，需要 jsdom 模拟 router，不属于纯函数测试范畴）。

---

### Story 1.3：admin 后端保护

**状态**：done
**关键代码**：`JwtTokenAdminInterceptor.java`、`AdminLoginController.java`
**业务说明**：所有 `/api/admin/**` 接口都必须由后端独立的管理员拦截器校验 `role=1`，前端守卫只是体验层。该 Story 提供 admin 登录与一道强制鉴权门，防止学生 token 通过改 URL 直接调用后台接口，是后台 MVP 安全的根基。

#### 后端 API 测试（ApiFox）

接口：`GET /api/admin/stats`、`/api/admin/note`、`/api/admin/comment`、`/api/admin/course`

| 用例 | 请求头 | 期望 | 截图 |
|---|---|---|---|
| 无 token | — | 401 + `message="后台登录已过期，请重新登录"` | `screenshots/epic-1-auth/1.3-admin-apifox-no-token.png` |
| 学生 token（role=0） | 学生 Bearer | 403 + `message="没有权限访问该资源"` | `screenshots/epic-1-auth/1.3-admin-apifox-student-token.png` |
| 管理员 token（role=1） | admin Bearer | 200 + `code=1` | `screenshots/epic-1-auth/1.3-admin-apifox-admin-success.png` |
| 篡改 token | 任意伪造 | 401 + 同 1.2 | `screenshots/epic-1-auth/1.3-admin-apifox-tampered-token.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 学生登录后访问 `/admin/dashboard` | 前端守卫拦下 + 弹"无权限"提示 | `screenshots/epic-1-auth/1.3-admin-page-student-blocked.png` |
| 2 | 直接 URL 输入 `/admin/dashboard` 未登录 | 跳 `/admin/login` | `screenshots/epic-1-auth/1.3-admin-page-redirect.png` |

#### 后端单元测试

- 文件：`backend/src/test/java/org/backend/interceptor/JwtTokenAdminInterceptorTest.java`
- 用例数：4
- 跑测：`mvn test -Dtest=JwtTokenAdminInterceptorTest`

#### 前端 vitest

— 无（守卫逻辑跑在 router 钩子中）。

---

### Story 1.4：笔记/评论归属校验

**状态**：done
**关键代码**：`NoteServiceImpl.update/delete`、`CommentServiceImpl.create`
**业务说明**：保证学生只能编辑/删除自己发布的笔记，评论必须发表在合法存在的笔记上。这是数据所有权的关键防线，避免越权改写他人内容，所有归属类业务异常都通过统一返回结构提示前端。

#### 后端 API 测试（ApiFox）

接口：`PUT /api/user/note/{id}`、`DELETE /api/user/note/{id}`

| 用例 | 上下文 | 期望 | 截图 |
|---|---|---|---|
| 编辑他人笔记 | 学生 A 的 token + 学生 B 的笔记 id | 200 + `code=0` + `message="无权限编辑该笔记"` | `screenshots/epic-1-auth/1.4-update-other-note.png` |
| 删除他人笔记 | 同上 | `code=0` + `message="无权限删除该笔记"` | `screenshots/epic-1-auth/1.4-delete-other-note.png` |
| 删除不存在笔记 | 任意学生 + 不存在 id | `code=0` + `message="笔记不存在"` | `screenshots/epic-1-auth/1.4-delete-not-found.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 个人中心「我的笔记」 | 列表只显示自己的笔记，无他人笔记泄漏 | `screenshots/epic-1-auth/1.4-my-notes-page.png` |
| 2 | 篡改 URL `/notes/<他人id>/edit` 强行进入 | 前端 ElMessage 提示无权限 + 跳回 | `screenshots/epic-1-auth/1.4-edit-forbidden.png` |

#### 后端单元测试

- 文件：`backend/src/test/java/org/backend/service/impl/NoteServiceImplTest.java`
- 用例数：6（update/delete 各覆盖未登录、笔记不存在、非作者）
- 跑测：`mvn test -Dtest=NoteServiceImplTest`

#### 前端 vitest

— 无（归属校验主战场在后端）。

---

## Epic 2：课程与笔记公开浏览闭环

**业务定位**：面向所有访客（含未登录）的内容消费链路，提供课程与笔记的浏览、筛选、详情查看和热度统计。是社区从“无内容门户”进化到“可被浏览的笔记社区”的最小闭环。

### Story 2.1：课程列表

**状态**：done
**关键代码**：`CourseController.list`、`CourseServiceImpl`
**业务说明**：在首页/课程页对外展示当前所有可见课程，作为后续筛选笔记的入口维度。该接口公开免登录，承担“按课程逛笔记”这种典型的校园场景。

#### 后端 API 测试（ApiFox）

接口：`GET /api/course/list`

| 用例 | 期望 | 截图 |
|---|---|---|
| 正常返回 | `code=1` + `data` 数组（含课程 id / 名称 / 教师） | `screenshots/epic-2-browse/2.1-courses-apifox-success.png` |
| 匿名访问 | 同上（公开接口） | 同上 |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 访问 `/courses` | 课程卡片网格渲染、加载态正常 | ✅ `screenshots/epic-2-browse/2.1-courses-page.png` |
| 2 | 点击单个课程 | 跳转 `/notes?courseId=<id>` | ✅ `screenshots/epic-2-browse/2.1-courses-click.png` |

#### 后端单元测试

— 无（公开读接口、无逻辑分支，单测意义低，覆盖由 ApiFox 接口测试承担）。

#### 前端 vitest

— 无（页面渲染靠浏览器验收）。

---

### Story 2.2：笔记列表分页

**状态**：done
**关键代码**：`NoteController.list`、`NoteServiceImpl.list`、`NoteMapper.xml`
**业务说明**：在 `/notes` 列出社区所有公开笔记，支持按课程筛选与翻页。是访客发现内容的主战场，分页能力直接决定社区规模扩大后的浏览体验。

#### 后端 API 测试（ApiFox）

接口：`GET /api/note/list?page=&pageSize=&courseId=`

| 用例 | 参数 | 期望 | 截图 |
|---|---|---|---|
| 默认分页 | 无参 | 第一页，约定 pageSize | `screenshots/epic-2-browse/2.2-notes-apifox-default.png` |
| 课程筛选 | `courseId=1` | 仅返回该课程笔记 | `screenshots/epic-2-browse/2.2-notes-apifox-by-course.png` |
| 翻页 | `page=2&pageSize=5` | 第二页数据 + 总数正确 | `screenshots/epic-2-browse/2.2-notes-apifox-page2.png` |
| 空结果 | `courseId=不存在` | `code=1` + `data.records` 空数组 | `screenshots/epic-2-browse/2.2-notes-apifox-empty.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 访问 `/notes` | 列表 + 分页器 + 课程筛选下拉 | `screenshots/epic-2-browse/2.2-notes-page.png` |
| 2 | 切换课程 | 列表刷新且 URL `?courseId=` 同步 | `screenshots/epic-2-browse/2.2-notes-filter.png` |
| 3 | 翻到第 2 页 | 列表内容更新、滚动条回到顶部 | `screenshots/epic-2-browse/2.2-notes-pagination.png` |

#### 后端单元测试

— 无（分页 SQL 由 PageHelper 拦截器实现，单测价值低；建议接入持久层测试再评估）。

#### 前端 vitest

— 无（列表展示靠浏览器验收；数字格式化由 `format.spec.ts` 间接覆盖）。

---

### Story 2.3：笔记详情

**状态**：done
**关键代码**：`NoteController.detail`、`NoteServiceImpl.detail`
**业务说明**：把单条笔记的完整 Markdown 渲染给读者，含代码高亮、KaTeX 公式、Mermaid 图等富格式能力。这是“消费一篇笔记”的核心页面，也是后续 AI 对话、思维导图、评论功能的入口。

#### 后端 API 测试（ApiFox）

接口：`GET /api/note/{id}`

| 用例 | 期望 | 截图 |
|---|---|---|
| 详情存在 | `code=1` + 完整 Markdown / 作者 / 课程 | `screenshots/epic-2-browse/2.3-detail-apifox-success.png` |
| 笔记不存在 | `code=0` + `message="笔记不存在"` | `screenshots/epic-2-browse/2.3-detail-apifox-404.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 访问 `/notes/<id>` | Markdown 渲染、代码高亮、Mermaid 图渲染 | `screenshots/epic-2-browse/2.3-detail-page.png` |
| 2 | 分享含数学公式 / 代码块的笔记 | KaTeX / highlight.js 正常显示 | `screenshots/epic-2-browse/2.3-detail-markdown-features.png` |

#### 后端单元测试

— 无（公开读接口）。

#### 前端 vitest

— 无（Markdown 渲染走 md-editor-v3 第三方库）。

---

### Story 2.4：笔记浏览数

**状态**：done
**关键代码**：`NoteServiceImpl.detail` 内 `noteMapper.incrementViewCount(...)`
**业务说明**：每次访问笔记详情时自增 `viewCount`，用于排行/热度统计与作者反馈。属于轻量埋点能力，是 Epic 5 仪表盘统计数据的源头之一。

#### 后端 API 测试（ApiFox）

| 用例 | 步骤 | 期望 | 截图 |
|---|---|---|---|
| 浏览自增 | 连续 2 次 GET /api/note/{id} | 第 2 次 `viewCount` = 第 1 次 + 1 | `screenshots/epic-2-browse/2.4-view-count-apifox.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 笔记详情页刷新前后对比 | 浏览数 +1 | `screenshots/epic-2-browse/2.4-view-count-page.png` |

#### 后端单元测试

— 无（自增逻辑一行 SQL，单测价值极低）。

#### 前端 vitest

— 无。

---

### Story 9.2：Java-Python AI 对话迁移与 SSE 兼容

**状态**：review
**关键代码**：`AgentClientImpl`、`AgentRequestFactory`、`AiNoteServiceImpl`、`agent-service/app/routers/agent.py`

#### 后端 API 测试（ApiFox）

— 本地已完成 Agent `/internal/health` 与 `/internal/v1/agent/runs/stream` 联调；Spring Boot 真实用户问答因当前数据库无可用测试账号未形成 ApiFox 截图。

#### 前端页面测试（浏览器）

— 前端 API、路由和 AI 面板未修改；可复用现有 Story 6.1 浏览器路径进行最终演示。

#### 后端单元测试

- `AgentRequestFactoryTest`：真实 role、历史上限、Markdown 截断和 prompt 配置。
- `AgentSseParserTest`：任意分片、CRLF、非法事件、非法 JSON、done 顺序和缺失 done。
- `AiNoteServiceImplAgentTest`：Agent 成功、首 token 前 fallback、首 token 后失败、空答案和取消。
- 跑测：`cd backend && .\\mvnw.cmd -q test`；结果通过（Story 9.2 专项 Java 测试 16 条）。

#### Python pytest / Ruff

- `agent-service/tests/test_agent_service.py`：10 条通过，覆盖健康检查、Bearer 认证、请求校验、JSON SSE、空白问题和历史上限。
- 跑测：`uv run --group dev pytest -q`、`uv run --group dev ruff check .`；均通过。

---

## Epic 3：笔记创作与 Markdown 导入

**业务定位**：面向已登录学生的笔记生产链路，覆盖发布、编辑、删除和本地 Markdown 文件导入。是把消费者转化为创作者的核心路径，也是社区内容供给的源头。

### Story 3.1：发布笔记

**状态**：done
**关键代码**：`UserNoteController.create`、`NoteServiceImpl.create`
**业务说明**：登录学生填写标题、Markdown 正文并选定课程后调用此接口完成笔记发布，新笔记立即在公开列表/课程筛选下可见。是创作者上手的第一个动作，决定了社区内容是否能持续增长。

#### 后端 API 测试（ApiFox）

接口：`POST /api/user/note`

| 用例 | 输入 | 期望 | 截图 |
|---|---|---|---|
| 正常发布 | 含 title / content / courseId | `code=1` + `data.id` | `screenshots/epic-3-notes/3.1-create-apifox-success.png` |
| 标题为空 | title="" | `code=0` + `message` 含 "标题不能为空" | `screenshots/epic-3-notes/3.1-create-apifox-empty-title.png` |
| 课程不存在 | courseId=999 | `code=0` + `message="课程不存在"` | `screenshots/epic-3-notes/3.1-create-apifox-bad-course.png` |
| 未登录 | 无 token | 401 | `screenshots/epic-3-notes/3.1-create-apifox-no-token.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 访问 `/notes/publish` | 编辑器加载、课程下拉可选 | `screenshots/epic-3-notes/3.1-publish-page.png` |
| 2 | 填完点「发布」 | 跳转新笔记详情页 | `screenshots/epic-3-notes/3.1-publish-success.png` |
| 3 | 留空标题强制提交 | 表单红色提示 + 阻止提交 | `screenshots/epic-3-notes/3.1-publish-empty.png` |

#### 后端单元测试

— 无（创建路径无归属校验，主要逻辑是写入；写入失败已被 BusinessException 兜底）。

#### 前端 vitest

— 无（编辑器交互靠 md-editor-v3）。

---

### Story 3.2：编辑自己的笔记

**状态**：done
**关键代码**：`UserNoteController.update`、`NoteServiceImpl.update`
**业务说明**：作者可在个人中心进入编辑页，回显原内容后修改并保存；后端通过 `userId` 与 `note.userId` 比对锁住归属。让作者能持续维护和迭代自己的笔记内容。

#### 后端 API 测试（ApiFox）

接口：`PUT /api/user/note/{id}` + `GET /api/user/note/{id}/edit`

| 用例 | 上下文 | 期望 | 截图 |
|---|---|---|---|
| 正常更新 | 自己的笔记 + 合法字段 | `code=1` | `screenshots/epic-3-notes/3.2-update-apifox-success.png` |
| 编辑回显 | GET .../edit | `code=1` + 全字段含 content | `screenshots/epic-3-notes/3.2-edit-detail-apifox.png` |
| 编辑他人笔记 | 见 Story 1.4 | 同上 | （引用 1.4 截图） |
| 标题超长 | title 大于 200 字符 | `code=0` + 校验消息 | `screenshots/epic-3-notes/3.2-update-apifox-title-too-long.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 个人中心点「编辑」 | 跳 `/notes/<id>/edit`，原内容回显 | `screenshots/epic-3-notes/3.2-edit-page-prefill.png` |
| 2 | 修改后保存 | 跳详情页且改动生效 | `screenshots/epic-3-notes/3.2-edit-page-saved.png` |

#### 后端单元测试

- 文件：`backend/src/test/java/org/backend/service/impl/NoteServiceImplTest.java`
- 涉及用例：`updateShouldRejectWhenNotLoggedIn`、`updateShouldRejectWhenNoteNotFound`、`updateShouldRejectWhenCallerIsNotOwner`（共 3 条）
- 跑测：`mvn test -Dtest=NoteServiceImplTest#updateShould*`

#### 前端 vitest

— 无。

---

### Story 3.3：删除自己的笔记

**状态**：done
**关键代码**：`UserNoteController.delete`、`NoteServiceImpl.delete`
**业务说明**：作者可对自己的笔记发起软删除/硬删除（按当前实现），前端用 ElMessageBox 二次确认避免误删。给创作者“撤回错误内容”的兜底通道。

#### 后端 API 测试（ApiFox）

接口：`DELETE /api/user/note/{id}`

| 用例 | 上下文 | 期望 | 截图 |
|---|---|---|---|
| 正常删除 | 自己的笔记 | `code=1` + 列表少一条 | `screenshots/epic-3-notes/3.3-delete-apifox-success.png` |
| 删除他人笔记 | 见 Story 1.4 | `code=0` + "无权限删除该笔记" | （引用 1.4 截图） |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 个人中心点「删除」 | ElMessageBox 二次确认 | `screenshots/epic-3-notes/3.3-delete-confirm.png` |
| 2 | 确认 | ElMessage 成功提示 + 列表刷新 | `screenshots/epic-3-notes/3.3-delete-success.png` |

#### 后端单元测试

- 文件：同 3.2，`deleteShould*` 系列（3 条）
- 跑测：`mvn test -Dtest=NoteServiceImplTest#deleteShould*`

#### 前端 vitest

— 无。

---

### Story 3.4：笔记编辑器页面

**状态**：done
**业务说明**：基于 md-editor-v3 提供的 Markdown 编辑器，承载发布与编辑两个场景，集成实时预览、代码高亮、公式与图表插入。是创作者输入体验的统一载体，决定了写作过程的顺手程度。

页面 UI 类 Story，验收点已并入 Story 3.1 / 3.2 的浏览器截图清单，本 Story 不重复列。

---

### Story 3.5：Markdown 文件导入编辑器

**状态**：done
**关键代码**：`frontend/src/utils/markdownImport.ts`、`/notes/publish` 页面拖拽区
**业务说明**：作者在本地已有 `.md` 文件时，可直接通过文件选择或拖拽上传到发布页，前端 `FileReader` 解析后回填到编辑器，无需复制粘贴。是把已有学习笔记快速搬上社区的关键入口，按铁律不经后端、不引入对象存储。

#### 后端 API 测试（ApiFox）

— 无（导入主路径走前端 FileReader，不经后端，CLAUDE.md 铁律）。

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 点击「导入 .md 文件」选择合法 md | 编辑器自动填入内容 + 标题 | `screenshots/epic-3-notes/3.5-import-success.png` |
| 2 | 选择非 md 扩展名 | ElMessage 提示「仅支持 Markdown 文件」 | `screenshots/epic-3-notes/3.5-import-bad-ext.png` |
| 3 | 选择空 md 文件 | ElMessage 提示「文件内容为空」 | `screenshots/epic-3-notes/3.5-import-empty.png` |
| 4 | 拖拽上传（Story 7.4 范围） | 同 1 | `screenshots/epic-3-notes/3.5-import-drag.png` |

#### 后端单元测试

— 无。

#### 前端 vitest

— 无（涉及 `FileReader` 浏览器 API，纯函数 spec 不便覆盖；如需补充可用 jsdom + MockFileReader）。

---

## Epic 4：评论互动

**业务定位**：在笔记详情下提供围绕单条笔记的轻量讨论能力，包括评论列表与发表评论。让“消费内容”进一步演化成“互动社区”，是衡量学生粘性的关键模块。

### Story 4.1：评论列表

**状态**：done
**关键代码**：`CommentController.list`、`CommentServiceImpl.listByNoteId`
**业务说明**：在笔记详情页底部按时间倒序展示该笔记的所有评论，含评论者头像、昵称、时间。即使未登录也能阅读，是把评论区作为内容附属物对外公开的基础能力。

#### 后端 API 测试（ApiFox）

接口：`GET /api/comment?noteId=`

| 用例 | 期望 | 截图 |
|---|---|---|
| 笔记有评论 | `code=1` + 列表非空 | `screenshots/epic-4-comments/4.1-list-apifox-success.png` |
| 笔记无评论 | `code=1` + 空数组 | `screenshots/epic-4-comments/4.1-list-apifox-empty.png` |
| 笔记不存在 | `code=0` + "笔记不存在" | `screenshots/epic-4-comments/4.1-list-apifox-404.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 笔记详情页滚到底部 | 评论列表展示 + 头像 / 时间 | `screenshots/epic-4-comments/4.1-list-page.png` |
| 2 | 无评论 | 友好空态文案 | `screenshots/epic-4-comments/4.1-list-page-empty.png` |

#### 后端单元测试

— 无。

#### 前端 vitest

— 无。

---

### Story 4.2：发表评论

**状态**：done
**关键代码**：`UserCommentController.create`、`CommentServiceImpl.create`
**业务说明**：登录学生针对某条笔记发表评论，后端校验笔记存在、内容非空，并把评论关联到当前 `userId`。是“看完笔记产生回应”的核心路径，也是后台评论审核（Story 5.4）的数据源。

#### 后端 API 测试（ApiFox）

接口：`POST /api/user/comment`

| 用例 | 输入 | 期望 | 截图 |
|---|---|---|---|
| 正常发布 | 合法 noteId + content | `code=1` + `data` 含新评论 | `screenshots/epic-4-comments/4.2-create-apifox-success.png` |
| 未登录 | 无 token | 401 | `screenshots/epic-4-comments/4.2-create-apifox-no-token.png` |
| 笔记不存在 | noteId=999 | `code=0` + "笔记不存在" | `screenshots/epic-4-comments/4.2-create-apifox-bad-note.png` |
| 内容为空 | content="" | `code=0` + 校验提示 | `screenshots/epic-4-comments/4.2-create-apifox-empty.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 详情页登录后输入评论提交 | 列表立刻多一条新评论 | `screenshots/epic-4-comments/4.2-page-success.png` |
| 2 | 未登录情况下点提交 | ElMessage 提示并引导登录 | `screenshots/epic-4-comments/4.2-page-not-login.png` |

#### 后端单元测试

- 文件：`backend/src/test/java/org/backend/service/impl/CommentServiceImplTest.java`
- 用例数：3（未登录拒绝 / noteId 非法 / 笔记不存在）
- 跑测：`mvn test -Dtest=CommentServiceImplTest`

#### 前端 vitest

— 无。

---

## Epic 5：管理后台 MVP

**业务定位**：为管理员提供独立的后台空间，覆盖登录、仪表盘统计、笔记/评论审核等运营动作。后台与前台共用同一 Vue 工程，但接口走 `/api/admin/**` 并由独立拦截器把守，是产品的“治理层”。

### Story 5.1：admin 路由空间与布局

**状态**：done
**关键代码**：`frontend/src/router/index.ts`（`/admin` 子路由）、`AdminLayout.vue`、admin 守卫
**业务说明**：在同一 Vue 工程内为后台开辟 `/admin` 路由空间和独立 `AdminLayout`（左侧导航 + 顶部条），并通过路由守卫快速拦截非管理员。是把管理后台体验和前台学生体验区分开的入口骨架。

#### 后端 API 测试（ApiFox）

— 无（仅前端路由结构）。

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 访问 `/admin/login` | 后台登录页独立布局 | `screenshots/epic-5-admin/5.1-admin-login-page.png` |
| 2 | admin 登录成功 | 进入 `/admin/dashboard`，左侧导航 + 顶部信息条 | `screenshots/epic-5-admin/5.1-admin-layout.png` |
| 3 | 学生 token 直接访问 `/admin/notes` | 守卫拦下 + 跳 `/admin/login` | `screenshots/epic-5-admin/5.1-admin-guard.png` |

#### 后端单元测试

— 无（路由是前端事项；admin 拦截器由 Story 1.3 测试覆盖）。

#### 前端 vitest

— 无（router 守卫逻辑非纯函数）。

---

### Story 5.2：后台统计与仪表盘

**状态**：done
**关键代码**：`AdminStatsController`、`AdminStatsServiceImpl`、`DashboardView.vue`
**业务说明**：在管理后台首屏汇总总用户数、总笔记数、总评论数及时间序列趋势，用 ECharts 呈现。给管理员一个“一眼看清社区健康度”的数据驾驶舱。

#### 后端 API 测试（ApiFox）

接口：`GET /api/admin/stats`

| 用例 | 上下文 | 期望 | 截图 |
|---|---|---|---|
| admin 正常请求 | admin token | `code=1` + 总用户 / 总笔记 / 总评论 / 时间序列 | `screenshots/epic-5-admin/5.2-stats-apifox-success.png` |
| 学生请求 | 学生 token | 403 | `screenshots/epic-5-admin/5.2-stats-apifox-403.png` |
| 无 token | — | 401 | `screenshots/epic-5-admin/5.2-stats-apifox-401.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 访问 `/admin/dashboard` | 统计卡片 4 块 + ECharts 图表 | `screenshots/epic-5-admin/5.2-dashboard-page.png` |
| 2 | 数字格式化 | 大于 1000 自动 k/万 单位 | `screenshots/epic-5-admin/5.2-dashboard-format.png` |

#### 后端单元测试

— 无（聚合查询单测价值低，由 ApiFox 接口测试承担覆盖；Story 1.3 的 admin 拦截器测试已锁住鉴权层）。

#### 前端 vitest

- 文件：`frontend/src/utils/__tests__/format.spec.ts`（间接覆盖 `formatCompactNumber`，被仪表盘卡片复用）
- 用例数：6（万级 / 千级 / 兜底 / 临界 1000 / 临界 10000 / 9999 舍入）
- 跑测：`pnpm test:run`

---

### Story 5.3：管理员删除笔记

**状态**：done
**关键代码**：`AdminNoteController.delete`、`NoteServiceImpl.adminDelete`
**业务说明**：管理员可以越权删除任何学生发布的笔记（用于处理违规/低质内容），并触发仪表盘统计同步刷新。是后台内容治理的最小可用动作。

#### 后端 API 测试（ApiFox）

接口：`DELETE /api/admin/note/{id}`

| 用例 | 上下文 | 期望 | 截图 |
|---|---|---|---|
| 正常删除 | admin token + 存在笔记 | `code=1` + 列表少一条 | `screenshots/epic-5-admin/5.3-delete-note-apifox-success.png` |
| 笔记不存在 | admin token + id=99999 | `code=0` + "笔记不存在" | `screenshots/epic-5-admin/5.3-delete-note-apifox-404.png` |
| 学生 token 调用 | 学生 token | 403 | `screenshots/epic-5-admin/5.3-delete-note-apifox-403.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | `/admin/notes` 点笔记行「删除」 | 二次确认对话框 | `screenshots/epic-5-admin/5.3-delete-confirm.png` |
| 2 | 确认删除 | 列表刷新 + 仪表盘统计同步减少 | `screenshots/epic-5-admin/5.3-delete-success.png` |

#### 后端单元测试

- 文件：`backend/src/test/java/org/backend/controller/admin/AdminNoteControllerTest.java`
- 用例数：2（删除成功 / BusinessException 透传）
- 跑测：`mvn test -Dtest=AdminNoteControllerTest`

#### 前端 vitest

— 无。

---

### Story 5.4：管理员删除评论

**状态**：done
**关键代码**：`AdminCommentController.delete`、`CommentServiceImpl.adminDelete`
**业务说明**：管理员可在评论管理页按笔记标题筛选并越权删除任何评论，覆盖辱骂/广告/无关内容的清理场景。配合 Story 5.3 形成完整的“内容 + 互动”治理闭环。

#### 后端 API 测试（ApiFox）

接口：`DELETE /api/admin/comment/{id}`、`GET /api/admin/comment`

| 用例 | 上下文 | 期望 | 截图 |
|---|---|---|---|
| 正常删除 | admin token | `code=1` + 列表减一 | `screenshots/epic-5-admin/5.4-delete-comment-apifox-success.png` |
| 评论不存在 | admin token + id=999 | `code=0` + "评论不存在" | `screenshots/epic-5-admin/5.4-delete-comment-apifox-404.png` |
| 列表分页 + 搜索 | `?page=1&pageSize=10&noteTitle=测试` | 分页 + 过滤生效 | `screenshots/epic-5-admin/5.4-list-apifox-search.png` |
| 学生 token | 学生 token | 403 | `screenshots/epic-5-admin/5.4-delete-comment-apifox-403.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | `/admin/comments` 列出评论 | 笔记标题筛选下拉 + 评论列表 | `screenshots/epic-5-admin/5.4-list-page.png` |
| 2 | 点删除并确认 | 列表刷新 + 笔记详情页对应评论消失 | `screenshots/epic-5-admin/5.4-delete-success.png` |

#### 后端单元测试

- 文件：`backend/src/test/java/org/backend/controller/admin/AdminCommentControllerTest.java`
- 用例数：2（删除成功 / BusinessException 透传）
- 跑测：`mvn test -Dtest=AdminCommentControllerTest`

#### 前端 vitest

— 无。

---

## Epic 6：AI 学习助手

**业务定位**：把 Spring AI 接入笔记详情，提供基于当前笔记内容的对话问答、学习总结与思维导图生成。是项目的差异化亮点，目标是让笔记从“静态文档”升级成“可交互的学习材料”。

### Story 6.1：笔记 AI 对话

**状态**：done
**关键代码**：`UserNoteAiController.chat`、`AiNoteServiceImpl.chat`
**业务说明**：登录学生在笔记详情页打开 AI 抽屉，针对当前笔记的 Markdown 内容向大模型提问，回答完全围绕该笔记上下文，避免空泛回复。把笔记从“看完就关”变成“可以追问”。

#### 后端 API 测试（ApiFox）

接口：`POST /api/user/note/{id}/ai/chat`

| 用例 | 上下文 | 期望 | 截图 |
|---|---|---|---|
| 正常提问 | 自己 token + 自己笔记 + question | `code=1` + AI 回复 | `screenshots/epic-6-ai/6.1-chat-apifox-success.png` |
| 笔记不存在 | id=999 | `code=0` + "笔记不存在" | `screenshots/epic-6-ai/6.1-chat-apifox-404.png` |
| 未登录 | 无 token | 401 | `screenshots/epic-6-ai/6.1-chat-apifox-no-token.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 笔记详情页点「AI 对话」 | 抽屉打开、聚焦输入框 | `screenshots/epic-6-ai/6.1-chat-drawer.png` |
| 2 | 提问 | loading 状态 → 流式 / 一次性输出回答 | `screenshots/epic-6-ai/6.1-chat-answer.png` |
| 3 | 断网 | ElMessage "网络异常，请检查连接后重试" | `screenshots/epic-6-ai/6.1-chat-network-error.png` |

#### 后端单元测试

— 无（外部 AI 调用 mock 后失去价值；Story 1.4 已覆盖归属类校验）。

#### 前端 vitest

— 无（错误文案由 `extractErrorMessage`（Story 7.3 测试）间接覆盖）。

---

### Story 6.2：笔记学习总结

**状态**：done
**关键代码**：`UserNoteAiController.summary`、`AiNoteServiceImpl.summary`
**业务说明**：一键调用 AI 把当前笔记的关键知识点抽取为 Markdown 总结，回填到详情页。帮学生在复习/答辩前快速抓住主干，降低长笔记的阅读成本。

#### 后端 API 测试（ApiFox）

接口：`POST /api/user/note/{id}/ai/summary`（接口路径以实际为准）

| 用例 | 期望 | 截图 |
|---|---|---|
| 正常总结 | `code=1` + Markdown 总结文本 | `screenshots/epic-6-ai/6.2-summary-apifox-success.png` |
| 笔记空内容 | `code=0` + 业务消息 | `screenshots/epic-6-ai/6.2-summary-apifox-empty.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 详情页点「生成总结」 | loading → Markdown 渲染总结 | `screenshots/epic-6-ai/6.2-summary-page.png` |

#### 后端单元测试

— 无。

#### 前端 vitest

— 无。

---

### Story 6.3：思维导图渲染

**状态**：done
**关键代码**：`UserNoteAiController.mindmap`、`useNoteMindmap.ts`、Markmap.js
**业务说明**：后端基于笔记内容产出结构化 Markdown 大纲，前端用 Markmap.js 把大纲渲染为可缩放的思维导图。让学生从树状视角把握笔记骨架；该 Story 已按当前代码事实完成，Epic 6 已闭环。

#### 后端 API 测试（ApiFox）

接口：`POST /api/user/note/{id}/ai/mindmap`

| 用例 | 期望 | 截图 |
|---|---|---|
| 正常生成 | `code=1` + `data.outline`（Markdown 大纲） | `screenshots/epic-6-ai/6.3-mindmap-apifox-success.png` |
| 笔记不存在 | `code=0` + 业务消息 | `screenshots/epic-6-ai/6.3-mindmap-apifox-404.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 详情页点「思维导图」 | Markmap 树渲染、可缩放 | `screenshots/epic-6-ai/6.3-mindmap-page.png` |
| 2 | 切换到其它笔记 | 思维导图按当前笔记重新生成 | `screenshots/epic-6-ai/6.3-mindmap-switch.png` |

#### 后端单元测试

— 无。

#### 前端 vitest

— 无（Markmap 渲染依赖真实 DOM + d3）。

---

## Epic 7：后台增强与异常治理

**业务定位**：在 MVP 之上对后台管理、统一异常处理与导入体验做增强。目标是把系统从“功能能跑”推向“可以演示、可被运营”的稳态。

### Story 7.1：后台课程 CRUD

**状态**：done
**关键代码**：`AdminCourseController`、`AdminCourseServiceImpl`
**业务说明**：让管理员能够在后台维护课程数据（新增、修改、删除、按名称搜索），是发布笔记时课程下拉选项的源头数据。决定了社区的课程维度是否能跟上学校排课节奏。

#### 后端 API 测试（ApiFox）

接口：`GET/POST/PUT/DELETE /api/admin/course/...`

| 用例 | 期望 | 截图 |
|---|---|---|
| 列表（分页 + 搜索） | `code=1` + 分页结果 | `screenshots/epic-7-misc/7.1-course-list-apifox.png` |
| 新增课程 | `code=1` + 自增 id | `screenshots/epic-7-misc/7.1-course-create-apifox.png` |
| 编辑课程 | `code=1` | `screenshots/epic-7-misc/7.1-course-update-apifox.png` |
| 删除课程 | `code=1`，列表减少 | `screenshots/epic-7-misc/7.1-course-delete-apifox.png` |
| 学生调用 | 403 | `screenshots/epic-7-misc/7.1-course-apifox-403.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | `/admin/courses` 列表 | 分页器 / 搜索框正常 | `screenshots/epic-7-misc/7.1-course-list-page.png` |
| 2 | 新增 / 编辑 / 删除流 | 操作后列表实时刷新 | `screenshots/epic-7-misc/7.1-course-crud-page.png` |

#### 后端单元测试

— 无（与 5.3 / 5.4 同模式，建议视答辩需要再补；当前由 Story 1.3 admin 拦截器测试 + ApiFox 用例兜底）。

#### 前端 vitest

— 无。

---

### Story 7.2：后台更丰富图表

**状态**：done
**关键代码**：`AdminStatsController`（`/api/admin/stats`、`/stats/timeline`、`/stats/top-users`、`/stats/content-health`）、`AdminStatsServiceImpl`、`frontend/src/utils/admin-stats.ts`、`frontend/src/views/admin/DashboardView.vue`
**业务说明**：在仪表盘原有 4 块统计卡片基础上扩展为四段式工作区（概览 / 时间维度趋势 / Top 用户榜 / 内容健康度），后端按时间窗口聚合查询，前端做归一化与 ECharts 渲染。补全管理员的运营观察视角。

#### 后端 API 测试（ApiFox）

| 用例 | 接口 | 期望 | 截图 |
|---|---|---|---|
| 概览数据正常 | `GET /api/admin/stats`（admin token） | `code=1` + `totalUsers / totalNotes / totalComments / activeUserRatio` | `screenshots/epic-7-misc/7.2-overview-apifox-success.png` |
| 时间维度趋势 | `GET /api/admin/stats/timeline?range=7`（admin token） | `code=1` + `points[]`，含 `date / newUsers / newNotes` | `screenshots/epic-7-misc/7.2-timeline-apifox-success.png` |
| 时间维度参数非法 | `GET /api/admin/stats/timeline?range=abc` | `code=0` + 业务异常文案 | `screenshots/epic-7-misc/7.2-timeline-apifox-bad-range.png` |
| Top 用户榜 | `GET /api/admin/stats/top-users` | `code=1` + 按笔记数倒序的用户列表，过滤掉 0 笔记 0 评论 | `screenshots/epic-7-misc/7.2-top-users-apifox-success.png` |
| 内容健康度 | `GET /api/admin/stats/content-health` | `code=1` + `commentsPerNote / avgViewsPerNote / activeUserRatio` 等比率 | `screenshots/epic-7-misc/7.2-content-health-apifox-success.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | 访问 `/admin/dashboard` | 四段式工作区可见：概览卡片 + 时间趋势折线 + Top 用户榜 + 内容健康度 | `screenshots/epic-5-admin/7.2-dashboard-page.png` |
| 2 | 切换时间窗口（7 / 14 / 30 天） | 折线图随后端 `points` 重绘 | `screenshots/epic-5-admin/7.2-dashboard-range-switch.png` |
| 3 | 0 笔记 0 评论用户 | 不在 Top 用户榜中出现 | `screenshots/epic-5-admin/7.2-top-users-filter.png` |

#### 后端单元测试

- 文件：`backend/src/test/java/org/backend/controller/admin/AdminStatsControllerTest.java`
- 用例数：5（概览成功 / 时间序列成功并透传 range / 时间序列 range 非法走 BusinessException / Top 用户默认 limit / 内容健康度零值兜底）
- 跑测：`mvn test -Dtest=AdminStatsControllerTest`

#### 前端 vitest

- 文件：`frontend/src/utils/__tests__/admin-stats.spec.ts`
- 用例数：10（`buildTimelineSeries` 3 + `buildTopUserSeries` 3 + `buildContentHealthDisplay` 4）
- 跑测：`pnpm test:run`

---

### Story 7.3：全局异常处理优化

**状态**：done
**关键代码**：`GlobalExceptionHandler.java`、`frontend/src/utils/request.ts`、`useNoteMindmap.ts`、`useNoteAiChat.ts`
**业务说明**：把 Spring 各类常见异常（参数类型、JSON 体、404、方法不被支持、未知异常）统一收敛到 `GlobalExceptionHandler`，并在前端 `request.ts` 拦截器中根据 HTTP 状态码 / 错误形态映射成可读的中文提示和 traceId。让用户与开发者都能拿到“清晰可定位”的错误信息，是稳定性体验的关键一笔。

#### 后端 API 测试（ApiFox）

| 用例 | 触发方式 | 期望 | 截图 |
|---|---|---|---|
| 不支持的方法 | 用 GET 调 POST 接口 | `code=0` + "请求方法不被支持" | `screenshots/epic-7-misc/7.3-method-not-supported-apifox.png` |
| 路径变量类型错 | `/api/note/abc` | `code=0` + "请求参数类型不正确" | `screenshots/epic-7-misc/7.3-type-mismatch-apifox.png` |
| 请求体非 JSON | 故意发坏 JSON | `code=0` + "请求体格式不正确" | `screenshots/epic-7-misc/7.3-not-readable-apifox.png` |
| 接口不存在 | `/api/__not_exist` | `code=0` + "请求的资源不存在" | `screenshots/epic-7-misc/7.3-no-handler-apifox.png` |
| 兜底异常 | 触发任意未知异常 | `code=0` + 含 "错误编号：xxxxxxxx" | `screenshots/epic-7-misc/7.3-trace-id-apifox.png` |

#### 前端页面测试（浏览器）

| # | 操作 | 验收点 | 截图 |
|---|---|---|---|
| 1 | DevTools Offline 模式后请求 | ElMessage "网络异常，请检查连接后重试" | `screenshots/epic-7-misc/7.3-network-error-page.png` |
| 2 | 后端故意返回 504 | "网关超时，请稍后重试" | `screenshots/epic-7-misc/7.3-504-page.png` |
| 3 | 后端业务异常带 message | 直接展示后端 message | `screenshots/epic-7-misc/7.3-business-error-page.png` |

#### 后端单元测试

- 文件：`backend/src/test/java/org/backend/exception/GlobalExceptionHandlerTest.java`
- 用例数：9（每个 `@ExceptionHandler` 至少一条 + 兜底 traceId）
- 跑测：`mvn test -Dtest=GlobalExceptionHandlerTest`

#### 前端 vitest

- 文件：`frontend/src/utils/__tests__/request.spec.ts`
- 用例数：7（后端 message 优先 / ECONNABORTED / Network Error / 502 / 503 / 504 / 500 兜底 / 未知形态）
- 跑测：`pnpm test:run`

---

### Story 7.4：拖拽式 Markdown 导入

**状态**：done
**业务说明**：在 Story 3.5 文件选择导入的基础上扩展为拖拽上传，提升发布页“把本地笔记搬上来”的输入手感。实质是 3.5 的体验增强，仍走前端 `FileReader` 主路径。

页面 UI 类 Story，验收点已并入 Story 3.5 浏览器截图清单（含拖拽场景），本 Story 不重复列。

---

## 跨 Story 通用工具

### `format.ts` — 数字与日期格式化

被 Epic 2 笔记列表、Epic 5 仪表盘、Epic 6 AI 总结等多处复用。

#### 前端 vitest

- 文件：`frontend/src/utils/__tests__/format.spec.ts`
- 用例数：13（`formatCompactNumber` 6 + `formatDisplayDate` 7）
- 跑测：`pnpm test:run`

### `admin-stats.ts` — 仪表盘图表入参归一化

被 Epic 5 仪表盘 + Epic 7.2 多维度图表共用，把后端聚合接口的原始 VO 转成 ECharts 期望的 `dates / newUsers / newNotes`、Top 用户三组并行序列、内容健康度展示对象，并兜住 null / 缺字段 / NaN / 用户名空串等异常输入。

#### 前端 vitest

- 文件：`frontend/src/utils/__tests__/admin-stats.spec.ts`
- 用例数：10（`buildTimelineSeries` 3 + `buildTopUserSeries` 3 + `buildContentHealthDisplay` 4）
- 跑测：`pnpm test:run`

---

## 测试报告维护约定

- 实际截图补齐后将「截图」列的相对路径用 `![描述](路径)` 标记替换或在路径前加 ✅；保留此注记到 README 即可识别哪些已完成。
- 新 Story 验收完成后，按本文件结构补一节，并在 `docs/architecture/testing.md` 同步更新「测试覆盖」表格。
- 后端用例数据需要的 token 与 fixture 在 ApiFox 环境变量管理；不在本文件硬编码 token。
- 课程演示前重跑：`mvn test -Dtest='!BackendApplicationTests'` + `pnpm test:run` + ApiFox 自动化场景全绿。

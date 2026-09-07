# Story 5.4 管理员删除评论

## 状态

`done`

## 目标

在已完成的 `/admin` 后台路由、管理员保护、统计仪表盘和笔记治理基础上，补齐评论治理闭环：后端提供受管理员保护的 `DELETE /api/admin/comment/{id}`，前端 `/admin/comments` 展示评论治理列表并支持管理员删除评论。

## Story 边界

- 包含：后台评论列表查询、管理员删除评论接口、必要的评论联表查询、前端后台评论页真实列表、删除确认、加载态和空态。
- 不包含：学生删除自己的评论、评论审核状态流、批量删除、评论搜索高亮、课程 CRUD、AI 治理能力。
- 后台入口沿用 `Story 5.1` 已完成的 `/admin/login`、`/admin` 和前端管理员守卫；统计卡片与后台笔记删除能力沿用 `Story 5.2`、`Story 5.3` 已落地能力。

## 验收标准

1. 后端提供 `DELETE /api/admin/comment/{id}`，接口位于 `/api/admin/**` 下，并继续经过 `JwtTokenAdminInterceptor` 保护。
2. 匿名访问管理员评论删除接口返回 `401`，学生账号访问返回 `403`，管理员账号可删除成功。
3. 后端提供后台评论列表查询能力，供 `/admin/comments` 页面展示真实评论数据；列表至少包含评论 ID、笔记 ID 或笔记标题、评论作者、评论内容和创建时间。
4. 后端评论治理查询与删除逻辑放在 Service / Mapper 分层中，不在 Controller 直接拼装复杂 SQL。
5. 前端 `/admin/comments` 不再是占位页，而是调用真实后台评论接口展示表格。
6. 前端删除评论前提供确认交互，删除成功后提示并刷新列表。
7. 页面具备加载态、空态和失败态兜底。
8. API 行为变更同步更新 `docs/references/api-contracts.md` 和 `docs/references/permissions-matrix.md`。

## 建议任务

- [ ] 后端评论治理接口
  - [ ] 新增后台评论列表查询接口。
  - [ ] 新增 `DELETE /api/admin/comment/{id}`。
  - [ ] 在 Service 层校验评论存在并执行删除。
  - [ ] 在 Mapper / XML 中补齐后台评论治理查询所需联表字段。
- [ ] 前端后台评论页接入
  - [ ] 改造 `frontend/src/views/admin/AdminCommentsView.vue`，替换当前 Story 5.4 占位空态。
  - [ ] 新增或扩展后台评论 API 封装。
  - [ ] 展示真实评论表格和删除操作。
  - [ ] 补齐加载态、失败态和空数据兜底。
- [ ] 文档与验证
  - [ ] 更新 `docs/references/api-contracts.md` 和 `docs/references/permissions-matrix.md`。
  - [ ] 运行前端类型检查。
  - [ ] 尝试运行后端测试；若本地 Maven 环境仍不可用，记录具体失败原因。
  - [ ] 手工验收匿名、学生、管理员三类访问结果。

## 代码入口

- 后端权限入口：`backend/src/main/java/org/backend/utils/WebConfig.java`
- 后端管理员保护：`backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java`
- 后端评论控制器：`backend/src/main/java/org/backend/controller/CommentController.java`
- 后端评论服务：`backend/src/main/java/org/backend/service/impl/CommentServiceImpl.java`
- 后端评论 SQL：`backend/src/main/resources/org/backend/mapper/CommentMapper.xml`
- 前端后台评论页：`frontend/src/views/admin/AdminCommentsView.vue`
- 前端后台 API 封装：`frontend/src/api/admin.ts`

## 验证建议

- `cd frontend; pnpm type-check`
- 后端按当前环境尝试运行测试；若 `mvnw.cmd test` 或系统 Maven 仍不可用，保留失败输出作为验收记录。

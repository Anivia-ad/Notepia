# Story 5.1 后台路由与布局

## 状态

`in-progress`

## 目标

在同一 Vue 项目中建立管理员后台入口、路由空间、布局骨架和前端管理员守卫，为后续后台统计、笔记治理和评论治理提供统一工作区。

## 当前代码事实

- `frontend/src/router/index.ts` 已新增 `/admin/login` 和 `/admin` 路由空间。
- `/admin` 已重定向到 `/admin/dashboard`，并挂载 `AdminLayout`。
- 后台子路由已包含 `/admin/dashboard`、`/admin/notes`、`/admin/comments`、`/admin/courses`。
- `frontend/src/views/admin/AdminLoginView.vue` 已提供后台登录页，并拒绝非管理员账号进入后台。
- `frontend/src/views/admin/AdminLayout.vue` 已提供侧边导航、顶部栏、主内容区和后台退出入口。
- `frontend/src/utils/auth.ts` 已新增 `isAdmin()`，前端路由守卫已区分普通登录页和后台登录页。
- `frontend/src/App.vue` 已在后台路由下隐藏公共前台顶部栏，后台与公共前台布局已分离。

## 剩余验收缺口

- 管理员登录普通前台后，应有可见入口进入后台，例如用户下拉菜单中的“后台管理”。
- 需要补充集中验收记录：未登录访问 `/admin` 跳转 `/admin/login`，学生账号访问 `/admin` 回到前台，管理员账号可进入 `/admin/dashboard`。
- 后台统计、笔记治理、评论治理仍保持占位，不纳入 Story 5.1。

## 验收标准

- 提供 `/admin` 及子路由。
- 管理后台与公共前台布局分离。
- 管理员用户可见后台入口。
- 普通学生不能进入后台路由。
- `pnpm type-check` 通过。

## 下一步

继续收尾 `Story 5.1`，完成管理员可见入口和集中验收记录；完成后将下一条 Story 切换为 `Story 5.2 后台统计接口与仪表盘`。

# 前端架构

## 目的
描述仓库中的前端现实，以及未来前端改造必须遵守的结构约束。

## 何时阅读
在新增页面、路由、后台布局、Markdown 编辑流程或前端权限体验之前先读这里。

## 事实来源
基于仓库检查结果以及 `AGENTS.md` 中定义的项目约束整理。

## 最后更新
`/docs` 文档体系已于 2026-03-26 按 agent-first 方式重构。

## 当前现实
- `frontend/` 目录中已经存在一个提交入库的 Vue 3 + Vite + TypeScript 应用。
- `main.ts` 负责挂载 `App.vue`，并注册 Pinia 与 Vue Router。
- 项目使用 `pnpm`，包含 `dev`、`build`、`type-check`、`lint` 和 `format` 等脚本。
- 当前源码结构仍接近默认模板：
  - `src/App.vue`
  - `src/router/index.ts`
  - `src/views/HomeView.vue`
  - `src/views/AboutView.vue`
  - `src/components/` 下的起步组件
  - `src/stores/counter.ts` 示例 store

## 结构约束
- 公开页面和后台页面都必须使用同一个 Vue 3 项目。
- 不要再单独创建后台前端工程。
- 前端路由守卫只能提升体验，不能替代后端鉴权。
- Markdown 导入应在本地读取 `.md` 或 `.markdown` 后先写回编辑器，再走正常提交流程。
- 前端目标技术栈是 Vue + TypeScript + Element Plus。
- 需要思维导图时，应使用 Markmap.js 渲染笔记总结。

## 当前路由面
- `/`
- `/about`

## 目标路由面
- `/`
- `/login`
- `/note/:id`
- `/publish`
- `/note/:id/chat`
- `/admin`
- `/admin/dashboard`
- `/admin/notes`
- `/admin/courses`

## 与产品目标的差距
- 当前还没有笔记列表、笔记详情、登录、发布或后台路由。
- 已提交源码中还没有 Axios、Element Plus、ECharts、Markdown 编辑器、面向 Spring AI 的对话 UI 或 Markmap 集成。
- 前端已经存在，但还没有被重塑成校园笔记产品流程。

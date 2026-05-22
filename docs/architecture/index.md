# 架构索引

## 目的
为稳定的项目结构信息和当前实现事实提供统一入口。

## 何时阅读
在修改后端分层、前端组织方式、认证边界或 schema 假设之前先读这里。

## 事实来源
本文件是架构文档的导航索引，具体事实写在链接的子文档中。

## 最后更新
`/docs` 架构文档已于 2026-05-22 按当前代码、Sprint Plan、deferred work 和文档漂移重新复核；本轮确认相对 2026-05-21 无新增产品 Story 落地，GitHub 第三方登录与后端缓存优化已纳入代码现实，Epic 6 仍未开始实现，下一条 ready-for-dev Story 继续保持为 6.1 基于笔记内容的 AI 对话。

## 推荐阅读顺序
1. [system-overview.md](./system-overview.md)
2. [backend.md](./backend.md)
3. [frontend.md](./frontend.md)
4. [auth-and-rbac.md](./auth-and-rbac.md)
5. [data-model.md](./data-model.md)

## 本目录承载内容
- 系统边界与当前仓库形态
- 后端实现事实与分层约束
- 前端现状与目标集成限制
- 认证与 RBAC 不变量
- 数据模型目标与当前代码现实的差距

## 护栏
- 这里只记录事实，不放临时任务笔记。
- 当架构事实发生变化时，优先更新对应子文档，而不是无限扩展本索引。

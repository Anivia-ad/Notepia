# 架构索引

## 目的
为稳定的项目结构信息和当前实现事实提供统一入口。

## 何时阅读
在修改后端分层、前端组织方式、认证边界或 schema 假设之前先读这里。

## 事实来源
本文件是架构文档的导航索引，具体事实写在链接的子文档中。

## 最后更新
`/docs` 架构文档已于 2026-09-30 按当前代码和目标 RAG 设计重新复核；RAG 目标路径现包含当前笔记优先、受控外部资料兜底、来源区分和后端安全边界。Epic 1-8 已完成，Story 9.1 服务骨架和 Story 9.2 Java-Python 对话迁移已完成；原 Story 9.3 已拆为 9.3-A 至 9.3-D，当前 9.3-A 为 `ready-for-dev`。

## 推荐阅读顺序
1. [system-overview.md](./system-overview.md)
2. [backend.md](./backend.md)
3. [frontend.md](./frontend.md)
4. [auth-and-rbac.md](./auth-and-rbac.md)
5. [data-model.md](./data-model.md)
6. [agent-service.md](./agent-service.md) — Epic 9 Python Agent 服务架构与内部边界（Story 9.1、9.2 已完成，9.3-A 至 9.3-D 按依赖推进）
7. [story-9.2-agent-migration-technical-design.md](./story-9.2-agent-migration-technical-design.md) — Story 9.2 技术选型、任务拆解与逐步验收
8. [testing.md](./testing.md)

## 本目录承载内容
- 系统边界与当前仓库形态
- 后端实现事实与分层约束
- 前端现状与目标集成限制
- 认证与 RBAC 不变量
- 数据模型目标与当前代码现实的差距
- Agent Service 架构设计与 Harness Engineering 约束（Epic 9）
- 测试基建当前事实与按 Epic/Story 的覆盖清单

## 护栏
- 这里只记录事实，不放临时任务笔记。
- 当架构事实发生变化时，优先更新对应子文档，而不是无限扩展本索引。

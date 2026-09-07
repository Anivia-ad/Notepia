# 架构索引

## 目的
为稳定的项目结构信息和当前实现事实提供统一入口。

## 何时阅读
在修改后端分层、前端组织方式、认证边界或 schema 假设之前先读这里。

## 事实来源
本文件是架构文档的导航索引，具体事实写在链接的子文档中。

## 最后更新
`/docs` 架构文档已于 2026-08-25 按当前代码重新复核；除既有认证、缓存、AI、后台与异常处理能力外，现已纳入手写 AC 自动机内容合规、严格 UTF-8 配置加载、原子 runtime 替换和写入前 Service 闸门。Epic 1-8 已完成，Story 9.1 的 Python Agent 初版骨架已完成。

## 推荐阅读顺序
1. [system-overview.md](./system-overview.md)
2. [backend.md](./backend.md)
3. [frontend.md](./frontend.md)
4. [auth-and-rbac.md](./auth-and-rbac.md)
5. [data-model.md](./data-model.md)
6. [agent-service.md](./agent-service.md) — Epic 9 Python Agent 服务架构与内部边界（Story 9.1 已完成）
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

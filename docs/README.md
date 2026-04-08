# 文档知识库

## 目的
将本目录作为面向 agent 的项目知识主仓库使用。`AGENTS.md` 是导航地图，这里保存更深入、更稳定的事实来源。

## 何时阅读
当你需要先了解项目事实、范围边界、查询资料和执行计划分别存放在哪里时，先读本文件。

## 事实来源
本文件是仓库文档的顶层索引；更具体的事实以各链接文档为准。

## 最后更新
`/docs` 文档体系已于 2026-03-26 按 agent-first 方式重构。

## 知识地图
- `architecture/`：稳定的项目结构、当前实现形态、认证边界与数据模型。
- `product-specs/`：目标产品范围、用户可见行为与验收边界。
- `references/`：接口、权限、答辩演示与术语等查询型资料。
- `exec-plans/`：进行中的计划、已完成计划与技术债记录。
- `generated/`：可由代码或 schema 再生的事实快照。
- `archive/`：保留历史资料，不作为主导航入口。

## 按任务查找文档
- 改代码前想看当前结构：[architecture/index.md](./architecture/index.md)
- 判断产品该做什么：[product-specs/index.md](./product-specs/index.md)
- 更新或调用后端接口：[references/api-contracts.md](./references/api-contracts.md)
- 查看角色与权限行为：[references/permissions-matrix.md](./references/permissions-matrix.md)
- 变更表、索引或外键：[references/database-reference.md](./references/database-reference.md)
- 处理 Markdown 导入：[product-specs/markdown-import.md](./product-specs/markdown-import.md)
- 处理后台页面或后台 API：[product-specs/admin-console.md](./product-specs/admin-console.md)
- 规划新工作或接着做未完成任务：[exec-plans/active/README.md](./exec-plans/active/README.md)
- 复核当前 schema 假设：[generated/db-schema.md](./generated/db-schema.md)

## 核心事实来源
- 架构索引：[architecture/index.md](./architecture/index.md)
- 产品规格索引：[product-specs/index.md](./product-specs/index.md)
- 接口契约：[references/api-contracts.md](./references/api-contracts.md)
- 数据库参考：[references/database-reference.md](./references/database-reference.md)
- 权限矩阵：[references/permissions-matrix.md](./references/permissions-matrix.md)
- 技术债跟踪：[exec-plans/tech-debt-tracker.md](./exec-plans/tech-debt-tracker.md)

## 维护规则
- 将“当前事实”和“目标行为”分开写。
- 优先维护小而聚焦的文档，不要把所有内容堆到一个总览里。
- 只要公开契约或权限行为变化，就同步更新相关参考文档。
- 主导航不要通过 `archive/` 转发。
- 核心文档使用 ASCII 文件名，Markdown 内容保持 UTF-8 编码。

## 归档策略
- `archive/` 保留旧版中文平铺文档和历史备份材料。
- 归档文件可用于追溯上下文，但不能覆盖上面这些仍在生效的主文档。

# 数据库参考资料

## 目的

集中存放数据库相关参考材料，包括数据库总览、SQL 快照、ER 图源文件和表结构解析文档。

## 文件说明

| 文件 | 说明 |
| --- | --- |
| [database-reference.md](./database-reference.md) | 当前数据库参考主文档。 |
| [queries.sql](./queries.sql) | 数据库目录内 SQL 快照。 |
| [queries-schema.md](./queries-schema.md) | 从 SQL DDL 整理出的表结构与 ER 说明。 |
| [entity-attribute-diagrams.txt](./entity-attribute-diagrams.txt) | 实体属性图文本源。 |
| [全局ER图.drawio](./全局ER图.drawio) | 全局 ER 图 draw.io 源文件。 |
| [局部.drawio](./局部.drawio) | 局部 ER 图 draw.io 源文件。 |

## 维护说明

- 根目录 [../database-reference.md](../database-reference.md) 是兼容入口，主内容维护在本目录。
- 根目录仍保留 `queries.sql`、`queries-schema.md` 等旧链接目标，避免历史文档断链。
- 数据库结构发生变化时，同时核对 `docs/generated/db-schema.md`、Flyway 迁移脚本和本目录文档。

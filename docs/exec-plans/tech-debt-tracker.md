# 技术债跟踪

## 目的
跟踪会影响后续实现的重要仓库缺口。

## 何时阅读
在规划较大功能，或试图理解“为什么文档目标明显超前于当前实现”时阅读。

## 事实来源
基于 2026-03-26 文档重构期间的仓库检查结果整理。

## 最后更新
`/docs` 技术债状态已于 2026-04-24 按当前代码、Sprint Plan、deferred work 和文档漂移重新对齐。

## 未解决债项
| 领域 | 债项 | 影响 |
| --- | --- | --- |
| 资源归属校验 | 笔记编辑和笔记删除已形成 Service 层所有者校验；评论侧归属校验仍待随评论链路补齐 | 评论写操作与后续治理能力仍需继续收口安全边界 |
| 后端领域覆盖 | 已实现登录、注册、课程、笔记列表、顶部后端分页搜索、笔记详情、发布笔记、编辑笔记、删除自己的笔记和测试鉴权接口；尚未实现评论、后台统计、AI 接口 | MVP 仍缺少互动、治理和 AI 闭环 |
| 数据库基线 | `AGENTS.md` 指向的 `sheme.sql` 当前未在仓库中找到；当前可核对 schema 快照为 `docs/references/console_13.sql`、`docs/references/notepia.sql` 和 Flyway `V1__init_schema.sql` | 新 agent 容易误用不存在的 bootstrap 文件，需要继续在数据模型文档中显式提示 |
| 实体对齐 | `User` 已包含 `email`、`role` 和时间字段；`Note` 已支撑列表、详情、浏览量递增、创建和编辑更新 | 后续删除仍需核对外键和级联边界 |
| 归属校验 | `Story 1.4` 已补回计划文档，笔记编辑归属校验已随 Story 3.2 落地，笔记删除归属校验已随 Story 3.3 落地；评论侧归属校验仍待补齐 | 评论相关 Story 落地时必须继续同步验收 Service 层校验 |
| Sprint 状态文件 | `_bmad/bmm/config.yaml` 与 `_bmad-output/implementation-artifacts/sprint-status.yaml` 均存在；2026-04-24 已复核 `3-3-note-delete-own` 为 `done`、`1-4-note-comment-ownership` 为 `in-progress`，并与 active 计划、Sprint Plan、Story Order 和 Story 完成跟踪表对齐 | 后续变更 Story 状态时必须同时更新 BMAD 状态文件和 `/docs` 跟踪文档 |
| 前端应用 | 正式 Vue 页面已覆盖登录、注册、课程、笔记列表、顶部后端分页搜索、笔记详情、`/note/publish` 发布页、`/notes/:id/edit` 编辑页和 `/user/personal-center` 个人中心；发布、编辑、删除主路径已在代码中落地；管理后台、AI、Markmap 流程仍未落地 | 下一阶段需继续推进评论和后台治理 |
| 验证缺口 | Story 3.1 后端发布链路、Story 3.2 编辑链路、Story 3.4 发布页和 Story 3.5 Markdown 导入均已通过主路径联调；2026-04-24 前端 `pnpm type-check` 再次通过，后端测试仍受 Maven wrapper 启动问题限制 | 后续修复 Maven wrapper 或在可用 Maven 环境复跑后端测试，并补评论 / 删除链路的集中联调记录 |
| 前端性能 | 2026-04-18 `pnpm build` 通过，但 Vite 提示 `NotePublishView` 和主 chunk 超过 500 kB；详情页已改用 `md-editor-v3` `MdPreview` 并清理项目显式 Markdown / KaTeX 直接依赖，但 `md-editor-v3` 仍可能保留相关传递依赖 | 后续可考虑对编辑器、预览器、语言包或 Markdown 相关依赖做动态加载 / manual chunks |
| AI 集成 | 还没有 Spring AI、基于笔记的对话流或 Markmap 渲染 | 更新后的课程项目目标尚未实现 |
| 异常处理 | 已存在 `GlobalExceptionHandler` 和 `BusinessException`，但仍缺少更完整的业务接口场景联调 | 接口增长后仍需持续验证失败响应是否稳定、可被前端消费 |

## 跟踪规则
当某项技术债被解决或发生实质变化时，应在同一次变更中同步更新本文件。

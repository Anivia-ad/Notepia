# 技术债跟踪

## 目的
跟踪会影响后续实现的重要仓库缺口。

## 何时阅读
在规划较大功能，或试图理解“为什么文档目标明显超前于当前实现”时阅读。

## 事实来源
基于 2026-03-26 文档重构期间的仓库检查结果整理。

## 最后更新
`/docs` 技术债状态已于 2026-06-14 按当前代码、Sprint Plan、deferred work 和文档漂移重新复核；本轮确认 Story 6.1 基于笔记内容的 AI 对话、Story 6.2 学习总结、Story 6.3 Markmap 思维导图、Story 7.2 后台更丰富图表与 Story 7.3 全局异常处理优化均已落地并关闭。课程项目 MVP 开发主线已完成，当前没有新的 `ready-for-dev` Story。

## 未解决债项
| 领域 | 债项 | 影响 |
| --- | --- | --- |
| 资源归属校验 | 现有已落地的笔记编辑、笔记删除和评论发布链路均已收口到后端登录态 / Service 边界；若后续新增学生侧评论删除能力，仍需补作者归属校验 | 当前主链路安全边界已基本闭合，但评论删除类能力实现时不能跳过 Service 层所有者校验 |
| 后端领域覆盖 | 已实现登录、注册、GitHub 第三方登录、课程、笔记列表、顶部后端分页搜索、笔记详情、发布笔记、编辑笔记、删除自己的笔记、评论列表接口、评论发布接口、后台统计接口、后台丰富图表接口、管理员删除笔记接口、管理员评论治理接口、测试鉴权接口，以及 AI 会话历史、流式问答、通过会话完成的笔记学习总结和 Markmap 思维导图接口 | MVP 主功能闭环已完成；当前剩余风险集中在联调证据、AI grounding guardrails 与少量测试补强 |
| 数据库基线 | `AGENTS.md` 指向的 `sheme.sql` 当前未在仓库中找到；当前可核对 schema 快照为 `docs/references/console_13.sql`、`docs/references/notepia.sql` 和 Flyway `V1__init_schema.sql` | 新 agent 容易误用不存在的 bootstrap 文件，需要继续在数据模型文档中显式提示 |
| 实体对齐 | `User` 已包含 `email`、`role` 和时间字段；`Note` 已支撑列表、详情、浏览量递增、创建和编辑更新 | 后续删除仍需核对外键和级联边界 |
| 归属校验 | `Story 1.4` 已按当前已落地接口范围对齐为完成状态；若未来新增学生侧评论删除接口，需复用同一 Service 层归属校验约束 | 后续新增评论删除相关 Story 时，要明确继承当前资源所有者约束而不是退回前端按钮控制 |
| Sprint 状态文件 | `_bmad/bmm/config.yaml` 存在；`_bmad-output/implementation-artifacts/sprint-status.yaml` 已自 commit `df2ef33` 起移出版本控制，当前状态以 `docs/exec-plans/active/README.md`、Sprint Plan、Story Order 与完成跟踪表交叉对齐。2026-06-14 已复核 `Epic 6 = done`、`Epic 7 = done`，并确认当前无新的 `ready-for-dev` Story | 后续变更 Story 状态时必须同时更新 active 计划与 `/docs` 跟踪文档；如恢复 BMAD 状态文件版本化，也要同步更新，避免“下一个 story”被旧键值误导 |
| 前端应用 | 正式 Vue 页面已覆盖登录、注册、GitHub 登录入口与回调页、课程、笔记列表、顶部后端分页搜索、笔记详情、`/note/publish` 发布页、`/notes/:id/edit` 编辑页、`/user/personal-center` 个人中心、详情页评论区、AI 会话侧栏、Markmap 思维导图面板、`/admin/login`、后台四段式统计仪表盘、后台笔记管理页、后台评论管理页和后台课程管理页 | 项目进入演示 / 答辩回归阶段，后续只按新增需求开新 Story |
| 验证缺口 | Story 3.1 后端发布链路、Story 3.2 编辑链路、Story 3.4 发布页、Story 3.5 Markdown 导入、Story 5.2 后台统计页和 Story 5.3 后台笔记治理前端代码均已通过 `pnpm type-check` 或主路径核对，但后端测试仍受 Maven wrapper 启动问题限制，后台管理员链路集中验收记录仍主要依赖手工核对 | 后续修复 Maven wrapper 或在可用 Maven 环境复跑后端测试，并补后台治理相关 Story 的集中联调记录 |
| 前端性能 | 2026-04-18 `pnpm build` 通过，但 Vite 提示 `NotePublishView` 和主 chunk 超过 500 kB；详情页已改用 `md-editor-v3` `MdPreview` 并清理项目显式 Markdown / KaTeX 直接依赖，但 `md-editor-v3` 仍可能保留相关传递依赖 | 后续可考虑对编辑器、预览器、语言包或 Markdown 相关依赖做动态加载 / manual chunks |
| AI 集成 | `backend/pom.xml` 已引入 Spring AI OpenAI 兼容模型依赖；当前已实现 AI 会话表、`/api/user/note/{id}/ai/sessions/**` 接口、AI Service、SSE 流式问答、详情页 AI 入口、通过用户提示完成的笔记学习总结，以及 `POST /api/user/note/{id}/ai/mindmap` + 前端 Markmap 渲染；当前系统提示词对“笔记内容不足”场景仍允许有限扩展，若要严格收敛回答边界需要继续加固 | 后续优先补 AI grounding guardrails 与联调证据，而非新增思维导图主线 |
| 异常处理 | 已存在 `GlobalExceptionHandler` 和 `BusinessException`，但仍缺少更完整的业务接口场景联调 | 接口增长后仍需持续验证失败响应是否稳定、可被前端消费 |

## 跟踪规则
当某项技术债被解决或发生实质变化时，应在同一次变更中同步更新本文件。

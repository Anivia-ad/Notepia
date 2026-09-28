# 项目进度追踪

> 最后更新：2026-09-28
> 当前阶段：课程项目 MVP 已完成，正在推进 Epic 9 Python Agent 升级。

## 一眼看懂

| 项目 | 当前状态 |
| --- | --- |
| MVP 主线 | 已完成 |
| Epic 1-8 | 已完成 |
| Epic 9 | 进行中，Story 9.1 已完成 |
| 当前重点 | Story 9.2 Java-Python AI 对话迁移与 SSE 兼容 |
| 当前待验收 Story | 无 |
| 当前工作区 | Story 9.2 Java-Python AI 对话迁移实现与测试变更 |

## Epic 总览

| Epic | 交付范围 | 状态 |
| --- | --- | --- |
| 1 | 登录、注册、JWT、权限与账号能力 | 已完成 |
| 2 | 课程、笔记列表、搜索与详情 | 已完成 |
| 3 | 笔记发布、编辑、删除与 Markdown 导入 | 已完成 |
| 4 | 评论列表与评论发布 | 已完成 |
| 5 | 管理后台、统计与内容治理 | 已完成 |
| 6 | AI 会话、流式问答、总结与思维导图 | 已完成 |
| 7 | 课程管理、图表、异常处理与体验增强 | 已完成 |
| 8 | 敏感词检测、写入闸门与安全重载 | 已完成 |
| 9 | 独立 Python Agent 服务与工具编排 | 进行中 |

## Epic 9 进度

| Story | 状态 | 已有成果 | 剩余工作 |
| --- | --- | --- | --- |
| 9.1 Python Agent 服务基础与内部协议 | 已完成 | FastAPI、Pydantic、服务认证、健康检查、内部协议、Python pytest 12 项和 Ruff | - |
| 9.2 Java-Python AI 对话迁移与 SSE 兼容 | 已完成 | Agent Client、UTF-8 分片 SSE、首 token 前错误降级、取消、共享上下文截断、事务化成功落库；Python/Java 自动化测试和本地 SSE 联调 | P2 后续项：隔离 Python provider 测试、补充上游请求边界断言 |
| 9.3 Agent 工具编排与学习能力扩展 | 待开始 | 已有候选工具和安全边界设计 | 冻结最小工具集，实现白名单、轮次限制、审计、幂等及跨请求熔断 |

## 当前代码现实

- 前端只调用 Spring Boot，尚未直接接触 Python Agent。
- Java 侧 `AiNoteServiceImpl` 已支持按配置优先调用 Python Agent，并保留 Spring AI 回退。
- Python Agent 已通过 OpenAI 兼容客户端按配置调用 DeepSeek API；工具编排仍未实现。
- Java 继续负责 JWT、笔记读取、会话归属、消息持久化和前端 SSE 契约。
- Python Agent 必须保持无状态，不访问业务数据库，也不解析前端 JWT。

## 验证状态

| 检查 | 结果 | 说明 |
| --- | --- | --- |
| `pnpm test:run` | 通过 | 3 个测试文件，30 个测试通过 |
| `pnpm type-check` | 通过 | 当前 TSX 改动类型检查通过 |
| `pnpm build` | 通过 | 构建成功，仍有既有的大 chunk 警告 |
| Agent pytest / Ruff | 通过 | `uv run --group dev pytest -q`：12 passed；`uv run --group dev ruff check .` 通过 |
| 后端 Maven 测试 | 通过 | 2026-09-28 最新代码：定向 Java 回归 21 项通过，`backend/.\mvnw.cmd -q test` 全量 83 项通过 |

## 接下来做什么

1. 审查并独立提交当前前端 TSX 与 PRD 改动。
2. 将 Python provider 测试隔离于真实上游，并补充 Java 上游请求边界断言（Story 9.2 P2 跟进项）。
3. Story 9.3 冻结最小工具集合，并在该 Story 设计跨请求熔断和健康检查路由。

## 更新规则

- Story 开始、进入评审或完成时更新本页。
- 只记录当前状态和下一步，不追加流水账式历史。
- 公开 API、权限或架构边界变化时，同时更新对应参考文档。
- 状态冲突时，以代码、自动化验证和 `docs/exec-plans/active/README.md` 为准。

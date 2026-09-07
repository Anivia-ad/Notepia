# 项目进度追踪

> 最后更新：2026-09-07  
> 当前阶段：课程项目 MVP 已完成，正在推进 Epic 9 Python Agent 升级。

## 一眼看懂

| 项目 | 当前状态 |
| --- | --- |
| MVP 主线 | 已完成 |
| Epic 1-8 | 已完成 |
| Epic 9 | 进行中，Story 9.1 已完成 |
| 当前重点 | Story 9.2 Java-Python AI 对话迁移与 SSE 兼容 |
| 当前待验收 Story | 无 |
| 当前工作区 | 有 20 个未提交路径，主要是前端 TSX 迁移和新版 PRD |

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
| 9.1 Python Agent 服务基础与内部协议 | 已完成 | FastAPI、Pydantic、服务认证、健康检查、模拟 SSE、自动化测试 | 修复本机 Python 虚拟环境后复跑测试 |
| 9.2 Java-Python AI 对话迁移与 SSE 兼容 | 准备中 | Java 已有 `AgentRunRequest` 和 `AgentRequestFactory` | Agent HTTP Client、配置开关、SSE 映射、超时、取消、降级和测试 |
| 9.3 Agent 工具编排与学习能力扩展 | 待开始 | 已有候选工具和安全边界设计 | 冻结最小工具集，实现白名单、轮次限制、审计和幂等 |

## 当前代码现实

- 前端只调用 Spring Boot，尚未直接接触 Python Agent。
- Java 侧 AI 对话仍由 `AiNoteServiceImpl` 直接调用 Spring AI。
- Python Agent 当前只返回模拟 SSE，没有接入真实模型或工具。
- Java 继续负责 JWT、笔记读取、会话归属、消息持久化和前端 SSE 契约。
- Python Agent 必须保持无状态，不访问业务数据库，也不解析前端 JWT。

## 当前工作区

当前分支 `main` 比 `origin/main` 领先 1 个提交，并存在 20 个未提交路径：

- 前端搜索结果面板迁移到 TSX。
- AI 消息项迁移到 TSX。
- 默认图标组件从 Vue SFC 迁移到 TSX。
- 新增 `@vitejs/plugin-vue-jsx` 及锁文件变更。
- 新增 `docs/PRD.md`。
- `SensitiveWordMatcher.java` 存在格式调整。

这些改动不属于 Story 9.2，进入 Agent 开发前应先独立审查和提交。

## 验证状态

| 检查 | 结果 | 说明 |
| --- | --- | --- |
| `pnpm test:run` | 通过 | 3 个测试文件，30 个测试通过 |
| `pnpm type-check` | 通过 | 当前 TSX 改动类型检查通过 |
| `pnpm build` | 通过 | 构建成功，仍有既有的大 chunk 警告 |
| Agent pytest / Ruff | 未复跑 | `.venv` 指向已不存在的 Python 运行时 |
| 后端 Maven 测试 | 未复跑 | Maven Wrapper 当前无法启动，系统未安装 Maven |

## 接下来做什么

1. 审查并独立提交当前前端 TSX 与 PRD 改动。
2. 修复 Agent Python 虚拟环境，复跑 `pytest` 和 `ruff check .`。
3. 为 Story 9.2 建立独立执行计划和验收清单。
4. 实现 Java Agent Client，并保持现有前端 API 与 `chunk`、`done`、`error` 事件不变。
5. 增加实现选择开关、超时、取消传播和首 token 前安全降级。
6. 补齐 Python 成功、401、422、超时、断连以及 Java SSE 映射回归测试。
7. Story 9.2 验收后，再冻结 Story 9.3 的最小工具集合。

## 更新规则

- Story 开始、进入评审或完成时更新本页。
- 只记录当前状态和下一步，不追加流水账式历史。
- 公开 API、权限或架构边界变化时，同时更新对应参考文档。
- 状态冲突时，以代码、自动化验证和 `docs/exec-plans/active/README.md` 为准。

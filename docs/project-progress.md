# 项目进度

> 本页由 `docs/STATUS.md` 生成，当前进度请直接查看：
> [打开项目进度看板](STATUS.md)

---

# 项目进度看板

> 最后更新：**2026-10-08 22:49**　|　数据源：[`progress/status.json`](progress/status.json)
> 运行 `python tools/progress_status.py check` 可检查状态是否过期。

## 当前结论

**课程项目 MVP 已完成，Story 9.3-A 工具协议与 Python 白名单执行已实现并通过验证，进入验收复核。**

| 指标 | 当前值 |
| --- | --- |
| 总体进度 | **30/34 (88%)** [█████████████████████░░░] |
| 当前 Epic | **Epic 9：Python Agent 升级能力** |
| 当前 Story | **Story 9.3-A：工具协议与 Python 白名单执行**（🟣 待评审） |
| 下一步 | 复核 Story 9.3-A 的工具协议、安全边界和真实 provider 验证记录。 |
| 阻塞项 | Python PR 自动质量检查尚未接入；当前已完成全量本地验证。；累积工具转录的 provider 上下文容量风险尚未实测确认，后续按具体模型限额制定策略。；Java 响应等待期限应大于 Python 工具路径 30 秒预算并留网络余量，当前默认 60 秒。 |

## Epic 总览

| Epic | 主题 | 完成度 | 状态 |
| --- | --- | ---: | --- |
| Epic 1 | 项目基础与认证能力 | 4/4 | ✅ 已完成 |
| Epic 2 | 课程与笔记公共浏览能力 | 4/4 | ✅ 已完成 |
| Epic 3 | 笔记创作与 Markdown 导入能力 | 5/5 | ✅ 已完成 |
| Epic 4 | 评论与内容互动能力 | 2/2 | ✅ 已完成 |
| Epic 5 | 管理后台与治理能力 | 4/4 | ✅ 已完成 |
| Epic 6 | AI 学习助手能力 | 3/3 | ✅ 已完成 |
| Epic 7 | P1 增强能力 | 4/4 | ✅ 已完成 |
| Epic 8 | 内容合规基础能力 | 2/2 | ✅ 已完成 |
| Epic 9 | Python Agent 升级能力 | 2/6 | 🟡 进行中 |

## 当前 Epic 的 Story

### Epic 9：Python Agent 升级能力

| Story | 状态 | 说明 |
| --- | --- | --- |
| 9.1 Python Agent 服务基础与内部协议 | ✅ 已完成 | FastAPI、Pydantic、服务认证、健康检查、内部协议、pytest 12 项和 Ruff 已完成。 |
| 9.2 Java-Python AI 对话迁移与 SSE 兼容 | ✅ 已完成 | Java-Python 对话迁移、SSE 兼容、首 token 前安全降级、取消、消息落库和真实联调已完成；P0/P1 已关闭。 |
| 9.3-A 工具协议与 Python 白名单执行 | 🟣 待评审 | summarize、quiz、mindmap 的 v1 工具协议、双重白名单、有限轮次与安全回填已实现；Java 93 项、Python 105 项及真实 HTTP 验证通过。 |
| 9.3-B Java 工具执行边界与权限校验 | ⚪ 待开始 | Java 工具执行边界与权限校验，依赖 9.3-A。 |
| 9.3-C 工具审计、幂等、Prompt 版本与合规闸门 | ⚪ 待开始 | 工具审计、幂等、Prompt 版本与合规闸门，依赖 9.3-A、9.3-B。 |
| 9.3-D Agent 跨请求熔断与健康检查路由 | ⚪ 待开始 | Agent 跨请求熔断与健康检查路由，依赖 9.3-B。 |

## 接下来做什么

1. 复核 Story 9.3-A 的工具协议、安全错误不降级和实际 HTTP 验证记录。
2. 实现 Java 工具执行边界、认证、权限校验和业务结果回传。
3. 补齐工具审计与幂等、Prompt 版本、输入和最终结果合规闸门。
4. 实现跨请求熔断与健康检查路由，并完成 Python、Java 回归和真实登录态验证。

## 最近验证

| 检查 | 结果 | 日期 | 备注 |
| --- | --- | --- | --- |
| `pnpm test:run` | 通过 | 2026-09-28 | 30 个测试通过。 |
| `pnpm type-check` | 通过 | 2026-09-28 | TypeScript 类型检查通过。 |
| `pnpm build` | 通过 | 2026-09-28 | 保留既有大 chunk 警告。 |
| `Agent pytest / Ruff` | 通过 | 2026-10-08 | pytest 105 passed，Ruff 和 compileall 通过；覆盖三工具实际 SDK 消费、整批校验、安全上限及累计期限。 |
| `后端 Maven 测试` | 通过 | 2026-10-08 | 全量 93 项通过，0 失败、0 错误、0 跳过；包含安全工具错误和 422 不降级及 9.2 回归。 |
| `真实 SSE 联调` | 通过 | 2026-09-28 | 浏览器收到 chunk / done，assistant 消息成功落库。 |
| `Story 9.3-A 真实 HTTP / provider 验证` | 通过 | 2026-10-08 | 真实 provider 分别执行三工具并成功续轮，普通问答和 422 通过；实际延迟 HTTP 场景在 30.13 秒输出安全 error/done。 |

## 如何更新

```powershell
python tools/progress_status.py set-story 9.3a in-progress
python tools/progress_status.py sync
python tools/progress_status.py check
```

状态文件只维护当前事实；Sprint Plan、Story 文档和回顾文件保留范围、决策与历史证据。

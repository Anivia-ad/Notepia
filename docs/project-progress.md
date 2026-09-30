# 项目进度

> 本页由 `docs/STATUS.md` 生成，当前进度请直接查看：
> [打开项目进度看板](STATUS.md)

---

# 项目进度看板

> 最后更新：**2026-09-30 13:42**　|　数据源：[`progress/status.json`](progress/status.json)
> 运行 `python tools/progress_status.py check` 可检查状态是否过期。

## 当前结论

**课程项目 MVP 已完成，Epic 9 Python Agent 升级进入 Story 9.3-A 开发准备。**

| 指标 | 当前值 |
| --- | --- |
| 总体进度 | **30/34 (88%)** [█████████████████████░░░] |
| 当前 Epic | **Epic 9：Python Agent 升级能力** |
| 当前 Story | **Story 9.3-A：工具协议与 Python 白名单执行**（🔵 待开发） |
| 下一步 | 实现 summarize、quiz、mindmap 的工具协议与 Python 双重白名单执行。 |
| 阻塞项 | 暂无 |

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
| 9.3-A 工具协议与 Python 白名单执行 | 🔵 待开发 | 工具协议与 Python 白名单执行，正式工具名为 summarize、quiz、mindmap。 |
| 9.3-B Java 工具执行边界与权限校验 | ⚪ 待开始 | Java 工具执行边界与权限校验，依赖 9.3-A。 |
| 9.3-C 工具审计、幂等、Prompt 版本与合规闸门 | ⚪ 待开始 | 工具审计、幂等、Prompt 版本与合规闸门，依赖 9.3-A、9.3-B。 |
| 9.3-D Agent 跨请求熔断与健康检查路由 | ⚪ 待开始 | Agent 跨请求熔断与健康检查路由，依赖 9.3-B。 |

## 接下来做什么

1. 实现 summarize、quiz、mindmap 的工具协议、注册表、双重白名单、轮次与超时限制。
2. 实现 Java 工具执行边界、认证、权限校验和业务结果回传。
3. 补齐工具审计与幂等、Prompt 版本、输入和最终结果合规闸门。
4. 实现跨请求熔断与健康检查路由，并完成 Python、Java 回归和真实登录态验证。

## 最近验证

| 检查 | 结果 | 日期 | 备注 |
| --- | --- | --- | --- |
| `pnpm test:run` | 通过 | 2026-09-28 | 30 个测试通过。 |
| `pnpm type-check` | 通过 | 2026-09-28 | TypeScript 类型检查通过。 |
| `pnpm build` | 通过 | 2026-09-28 | 保留既有大 chunk 警告。 |
| `Agent pytest / Ruff` | 通过 | 2026-09-28 | pytest 12 passed，Ruff 通过。 |
| `后端 Maven 测试` | 通过 | 2026-09-28 | 定向 21 项、全量 83 项通过。 |
| `真实 SSE 联调` | 通过 | 2026-09-28 | 浏览器收到 chunk / done，assistant 消息成功落库。 |

## 如何更新

```powershell
python tools/progress_status.py set-story 9.3a in-progress
python tools/progress_status.py sync
python tools/progress_status.py check
```

状态文件只维护当前事实；Sprint Plan、Story 文档和回顾文件保留范围、决策与历史证据。

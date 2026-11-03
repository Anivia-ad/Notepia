# 项目进度

> 本页由 `docs/STATUS.md` 生成，当前进度请直接查看：
> [打开项目进度看板](STATUS.md)

---

# 项目进度看板

> 最后更新：**2026-10-26 13:05**　|　数据源：[`progress/status.json`](progress/status.json)
> 运行 `python tools/progress_status.py check` 可检查状态是否过期。

## 当前结论

**课程项目 MVP 已完成，Story 9.3-A 保持审查状态；Story 9.3-B 已修正共享笔记 AI 权限并通过后端回归，真实正常工具调用验收通过，其他权限与异常验收待完成。**

| 指标 | 当前值 |
| --- | --- |
| 总体进度 | **30/34 (88%)** [█████████████████████░░░] |
| 当前 Epic | **Epic 9：Python Agent 升级能力** |
| 当前 Story | **Story 9.3-B：Java 工具执行边界与权限校验**（🟣 待评审） |
| 下一步 | 继续验收 Story 9.3-B 的跨用户/跨笔记会话拒绝、capability 过期重放和异常处理；正常共享笔记工具调用已通过。 |
| 阻塞项 | Python PR 自动质量检查尚未接入；当前已完成全量本地验证。；累积工具转录的 provider 上下文容量风险尚未实测确认，后续按具体模型限额制定策略。；Java 响应等待期限应大于 Python 工具路径 30 秒预算并留网络余量，当前默认 60 秒。；Story 9.3-B callback 只支持单 Java 实例直连，进程重启会使未消费 grant 失效。；真实共享笔记正常调用已验收；跨用户/跨笔记、过期、重放及异常场景仍待人工验收，此前 timeout 原因未确认。 |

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
| 9.3-A 工具协议与 Python 白名单执行 | 🟣 待评审 | summarize、quiz、mindmap 的 v1 工具协议、双重白名单、有限轮次与安全回填已实现；当前保留审查延期项。 |
| 9.3-B Java 工具执行边界与权限校验 | 🟣 待评审 | 共享笔记权限已修复，Java 定向 201 / 全量 273 项通过；2026-10-26 13:05 真实正常调用已验收，boku 在 ami 的笔记上成功读取本人会话 3 条消息，其他权限与异常验收待完成。 |
| 9.3-C 工具审计、幂等、Prompt 版本与合规闸门 | ⚪ 待开始 | 工具审计、幂等、Prompt 版本与合规闸门，依赖 9.3-A、9.3-B。 |
| 9.3-D Agent 跨请求熔断与健康检查路由 | ⚪ 待开始 | Agent 跨请求熔断与健康检查路由，依赖 9.3-B。 |

## 接下来做什么

1. 继续验收 Story 9.3-B 跨用户/跨笔记会话拒绝与安全 SSE；共享笔记本人会话正常读取已通过。
2. 在单 Java 实例直连配置下补充 capability 过期、重放与异常路径的人工验收证据。
3. 规划 Story 9.3-C 工具审计、幂等、Prompt 版本和合规闸门。
4. 按 Story 9.3-D 范围推进跨请求熔断与健康检查路由。

## 最近验证

| 检查 | 结果 | 日期 | 备注 |
| --- | --- | --- | --- |
| `pnpm test:run` | 通过 | 2026-09-28 | 30 个测试通过。 |
| `pnpm type-check` | 通过 | 2026-09-28 | TypeScript 类型检查通过。 |
| `pnpm build` | 通过 | 2026-09-28 | 保留既有大 chunk 警告。 |
| `Agent pytest / Ruff` | 通过 | 2026-10-08 | pytest 140 passed，Ruff 和 compileall 通过；覆盖三工具实际 SDK 消费、整批校验、安全上限及累计期限。 |
| `后端 Maven 测试` | 通过 | 2026-10-08 | 全量 93 项通过，0 失败、0 错误、0 跳过；包含安全工具错误和 422 不降级及 9.2 回归。 |
| `真实 SSE 联调` | 通过 | 2026-09-28 | 浏览器收到 chunk / done，assistant 消息成功落库。 |
| `Story 9.3-A 真实 HTTP / provider 验证` | 通过 | 2026-10-08 | 真实 provider 分别执行三工具并成功续轮，普通问答和 422 通过；实际延迟 HTTP 场景在 30.13 秒输出安全 error/done。 |
| `Story 9.3-B Java 验证` | 通过 | 2026-10-14 | 定向 190 项、全量 262 项，0 失败/错误/跳过；包括空 secret 安全 SSE、一次性 capability 与生产 WebConfig 接线。 |
| `Story 9.3-B Python 验证` | 通过 | 2026-10-14 | 定向 277 passed、全量 431 passed；Ruff、compileall 通过，数据库代码与依赖扫描无匹配。 |
| `Story 9.3-B 共享笔记 AI 权限修复（Java）` | 通过 | 2026-10-26 | 独立审查补丁后定向 201 项、全量 273 项，0 失败/错误/跳过；真实 capability 下作者/非作者及管理员本人会话成功，他人/跨笔记会话和删除笔记拒绝且不读取消息；生产 MVC 验证共享笔记本人会话 200、他人会话 403。Python 未修改，未重复其历史测试。 |
| `Story 9.3-B 正常工具调用真实人工验收` | 通过 | 2026-10-26 | 用户提供运行日志和页面证据；13:04:57–13:05:03，requestId=6b2cd37a-795e-4706-a283-e8c3a456ae38。boku(userId=3) 在 ami(userId=2) 的笔记59上使用本人会话21；Agent请求后工具按limit=3返回消息111/112/113，页面概括对应，回复114成功落库。仅正常路径通过，Story仍为review。 |

## 如何更新

```powershell
python tools/progress_status.py set-story 9.3a in-progress
python tools/progress_status.py sync
python tools/progress_status.py check
```

状态文件只维护当前事实；Sprint Plan、Story 文档和回顾文件保留范围、决策与历史证据。

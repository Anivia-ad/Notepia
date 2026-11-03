# Story 9.2 简化版设计方案

## 方案概述

基于对原设计的深度分析，发现 14 个冗余/过度设计问题。本方案针对其中最严重的 8 个问题提出简化措施，预计可节约 35-45% 实现成本，同时保留核心教学价值。

## 简化原则

1. 保留核心：Java-Python 集成、SSE 流式处理、服务边界设计
2. 移除工业级复杂度：完整熔断器、分布式追踪、细粒度状态机
3. 适配课程项目：本地/内网环境、演示为主、2-4 周开发周期

## 核心简化措施

### 1. 状态机简化（高优先级）

**原设计问题：** 9 个状态，区分空 chunk/空白 chunk/HTTP 200/done 的细微差别

**简化方案：**
- 4 个核心状态：
  - `INIT`：初始
  - `AGENT_STREAMING`：Agent 已输出内容，锁定实现
  - `FALLBACK`：降级到 Spring AI
  - `COMPLETED`：终止（成功/失败/取消）
- 首个非空内容规则：第一个包含非空白字符的 chunk 到达后锁定实现
- 不再细分空 chunk、空白 chunk、连续空 chunk 的组合
- Python 返回 done 但无内容：视为失败

**修改位置：**
- 技术设计 § 6.3 首 token 状态机
- PRD § 5.2 FR-6

**节约：** 20-30% 状态管理代码，减少 15 个状态转换测试

---

### 2. 移除完整熔断器（高优先级）

**原设计问题：** 引入 Resilience4j，配置 failure-threshold/wait-duration/half-open-max-calls

**简化方案：**
- **方案 A（推荐）：** 移除熔断器，仅保留超时 + fallback
  - 每次请求独立判断：超时或连接失败 → 首个 token 前 fallback 或返回错误
  - 移除 Resilience4j 依赖
- **方案 B（保守）：** 简单计数替代
  - 连续失败 3 次 → 30 秒内不再尝试 Agent
  - 用内存计数器 + AtomicInteger，不引入外部框架

**修改位置：**
- PRD § 5.2 FR-7
- 技术设计 § 5.3
- 技术设计 § 8 T5（任务直接删除）

**节约：** 10-15% 总实现成本

---

### 3. 配置项简化（中优先级）

**原设计问题：** 12+ 个配置项

**简化方案：**
保留 5 个核心配置：
```yaml
agent:
  service:
    enabled: false                    # 开关
    url: ${AGENT_SERVICE_URL}         # Python 服务地址
    token: ${AGENT_SERVICE_TOKEN}     # 服务凭证
    timeout: 60s                      # 统一超时（连接+响应）
    fallback-enabled: true            # 首 token 前是否降级
```

硬编码合理默认值：
- `memory-message-limit = 10`（历史消息窗口）
- `prompt-version = "v1"`（提示词版本）

**修改位置：**
- PRD § 6.4 FR-12
- 技术设计 § 5.3
- application.yml

**节约：** 8-10% 实现工作量

---

### 4. 任务拆解简化（中优先级）

**原设计问题：** T1-T7 七个任务，瀑布式验收

**简化方案：**
合并为 3 个 Phase：

**Phase 1：协议 + 配置 + Client**
- 冻结 Java-Python 请求协议（原 T1）
- 建立 Agent 配置（原 T2）
- 实现 Agent Client 与 SSE 解析（原 T3）
- 验收：Client 能正确调用 Python，解析 chunk/done/error

**Phase 2：编排 + Fallback**
- 接入统一问答编排（原 T4）
- 首 token 前 fallback 逻辑
- 验收：Agent 成功路径、fallback 路径、权限校验通过

**Phase 3：测试 + 联调**
- 补齐自动化测试（原 T6）
- 端到端联调与验收（原 T7）
- 验收：核心路径测试通过，前端无需改动即可使用

**修改位置：**
- 技术设计 § 8 任务拆解与逐步验收

**节约：** 5-8% 项目管理成本

---

### 5. 验收矩阵简化（低优先级）

**原设计问题：** 15+ 个场景，每个都要求明确验证

**简化方案：**
聚焦 6 个核心场景：

必须验收：
1. Agent 成功：多个 chunk + done
2. Agent 首 token 前失败：fallback 或快速失败
3. Agent 首 token 后断连：不 fallback，保存失败消息
4. 超时处理
5. 权限校验（未登录、越权）
6. 前端兼容性（无需改动即可使用）

可选验收（联调时手工确认）：
- 401/422/5xx 错误
- 连续空 chunk
- Python done 空答案
- 客户端取消
- 超长笔记截断

**修改位置：**
- 技术设计 § 8 T6 最小测试矩阵
- PRD § 9 验收清单

**节约：** 40-50% 测试用例编写工作量

---

### 6. 边界处理简化（中优先级）

**原设计问题：** 区分空 chunk/空白 chunk/连续空 chunk/HTTP 200/done

**简化方案：**
- 首个非空内容锁定规则：第一个 `trim()` 后非空的 chunk 锁定实现
- 不区分空/空白 chunk 的多种组合
- Python done 但累计内容为空：视为失败
- HTTP 200、done、空 chunk 均不锁定实现

**修改位置：**
- PRD § 5.2 FR-6
- 技术设计 § 6.3

**节约：** 5% 实现工作量，减少 6-8 个边界测试

---

### 7. 移除 requestId（低优先级）

**原设计问题：** 每次请求生成 UUID requestId，贯穿 Java-Python

**简化方案：**
- 使用现有 `sessionId` 作为请求关联标识
- 日志记录格式：`sessionId + timestamp + messageId`
- 移除 UUID 生成、传递、校验逻辑

**修改位置：**
- PRD § 4 术语表
- PRD § 5.1 FR-1
- 技术设计 § 6.1 Agent 请求

**节约：** 2-3% 实现工作量

---

### 8. 协议字段简化（中优先级）

**原设计问题：** AgentRunRequest 包含 requestId, user.userId, user.role, note.noteId, note.title, note.courseName, note.content, conversationHistory, currentQuestion, allowedTools, promptVersion

**简化方案：**
保留核心字段：
```json
{
  "sessionId": "long",
  "user": {"userId": 123, "role": 0},
  "note": {"content": "Java 侧已截断的 Markdown"},
  "conversationHistory": [{"role": "user", "content": "..."}],
  "currentQuestion": "..."
}
```

移除字段：
- `requestId`（已用 sessionId 替代）
- `note.noteId`（Python 不需要）
- `note.title`（可选，合并到 content context）
- `note.courseName`（可选，合并到 content context）
- `allowedTools`（Story 9.2 不开放工具）
- `promptVersion`（改为 Python 侧默认值）

**修改位置：**
- 技术设计 § 6.1 Agent 请求
- agent-service/app/model.py

**节约：** 3-5% 实现工作量

---

## 不简化的部分（保留原设计）

以下设计虽然复杂，但对教学价值和核心功能有重要意义，保持不变：

1. **Java-Python 服务边界：** Python 不访问业务数据库，Java 负责权限和持久化
2. **SSE 流式处理：** Agent chunk 映射为对外 chunk，done 在落库后发送
3. **Fallback 机制：** 首 token 前可降级，首 token 后禁止切换
4. **消息持久化：** 一次请求只保存一条用户消息和一条助手消息
5. **Markdown 截断和历史窗口：** Java 侧控制上下文大小

---

## 文档简化建议

**原文档：** PRD 380 行 + 技术设计 629 行 = 1009 行

**简化目标：** PRD ≤ 200 行，技术设计 ≤ 350 行，总计 ≤ 550 行

**具体措施：**

1. **合并重复内容：** 首 token 边界在 PRD § 5.2、§ 4、技术设计 § 6.3 中重复定义 → 统一在技术设计 § 6.3 详述，PRD 仅引用
2. **删减章节：**
   - PRD § 12 假设索引 → 删除
   - PRD § 11 开放问题 → 移至技术设计或删除
   - 技术设计 § 10 风险与回滚 → 压缩为 3-5 条核心风险
   - 技术设计 § 11 文档同步要求 → 删除，改为"保持关键文档同步"
3. **简化非功能需求：** PRD § 6 从 17 条压缩为 6-8 条核心约束
4. **简化验收清单：** PRD § 9 从 15 条压缩为 8 条必须验收项

---

## 实施计划

### Step 1：更新设计文档（本次执行）
- 修改 PRD：简化配置、状态机、验收清单
- 修改技术设计：简化任务拆解、测试矩阵、协议字段
- 删除熔断器相关章节
- 压缩文档篇幅

### Step 2：同步 Python 协议模型
- 修改 `agent-service/app/model.py`
- 移除 requestId、allowedTools、promptVersion
- 调整字段校验

### Step 3：验证一致性
- 确认 PRD、技术设计、Python 模型三者协议一致
- 生成差异对比报告

---

## 预期收益

**实现成本节约：**
- 代码量：-30-40%
- 测试用例：-40-50%
- 文档工作量：-15-20%
- 配置管理：-10-15%
- 总计：35-45%

**教学价值保留：**
- ✅ Java-Python 服务集成
- ✅ SSE 流式处理
- ✅ 服务边界设计
- ✅ 容错和降级策略
- ✅ 权限和数据边界
- ❌ Story 9.2 内的完整熔断器模式（跨请求熔断移至 Story 9.3）
- ❌ 分布式追踪
- ❌ 复杂状态机设计

**适配课程项目定位：**
- 本地/内网环境（无需重度容错）
- 2-4 周开发周期（任务拆解合理化）
- 演示为主（聚焦核心路径）

---

## 决策记录

- 日期：2026-09-13
- 决策依据：深度分析报告 `agent://RedundantTuna`
- 决策人：用户于 2026-09-28 确认熔断归 Story 9.3
- 批准范围：仅将跨请求熔断、半开探测和健康检查路由移出 Story 9.2；其他简化提案不由此视为批准
- 下一步：按本决策更新 Story 9.2/9.3 需求、技术设计与状态记录

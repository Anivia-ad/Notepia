# Epic 8 内容合规实施计划：AC 自动机敏感词过滤

## 计划状态

- Story 8.1：AC 自动机敏感词检测与写入闸门 — `done`
- Story 8.2：内容合规配置重载与运行保障 — `done`
- 当前动作：Epic 8 已完成独立代码审查和 follow-up 收口 → 9.1 Python Agent 服务基础

## 功能概要

为评论内容和笔记 Markdown 正文增加敏感词过滤。过滤发生在后端服务层写入数据库之前，命中敏感词时拒绝保存，并通过现有统一 `Result` 错误响应返回中文提示。

Story 8.1 核心实现与专项测试已落地：敏感词来自 UTF-8 配置资源，使用手写 AC 自动机、canonical 归一化和拼音候选通道，不新增数据库表或后台管理页面。Story 8.2 已完成受管理员保护的运行期重载入口、非阻塞只读状态、成功/失败观测、安全日志、原子切换并发验证和运维说明；Epic 8 独立代码审查与 follow-up 已收口。

详细开发上下文见 [story-8.1-sensitive-word-ac-write-gate.md](./story-8.1-sensitive-word-ac-write-gate.md)。

## 后端关键改动

- 新增最小 `SensitiveWordMatcher`，自行实现 AC 自动机：
  - 启动或 reload 时构建 Trie 和 fail 指针。
  - 请求检查时只复用已构建 matcher，不重复建树。
  - 提供 `contains(String text)` 判断文本是否命中敏感词。
- 新增敏感词过滤服务：
  - 内部用 `volatile ComplianceRuntime runtime` 保存 normalizer 与两套 matcher 的不可变快照。
  - 初始化时从 UTF-8 资源构建 canonical / pinyin matcher。
  - reload 时先完整构建新 runtime，构建完成后一次性替换 volatile 引用，失败时保留旧实例。
- 服务层写入前增加检查：
  - `NoteServiceImpl.create(...)`：发布笔记时检查 `title` 与 `content`。
  - `NoteServiceImpl.update(...)`：更新笔记时检查 `title` 与 `content`。
  - `CommentServiceImpl.create(...)`：发布评论时检查 `content`。
- 命中敏感词时抛出 `BusinessException`，错误文案使用：
  - `内容包含敏感词，请修改后再提交`
- 复用现有 `GlobalExceptionHandler` 和 `Result` 响应结构，不新增控制器特殊处理。

## 文档更新点

- 更新 `docs/references/api-contracts.md`：
  - 说明 `POST /api/user/note`、`PUT /api/user/note/{id}`、`POST /api/user/comments` 在内容命中敏感词时返回业务失败。
  - 记录统一错误文案。
- 如果新增配置项，更新后端架构相关文档：
  - 记录敏感词配置来源。
  - 记录 matcher 构建一次、请求复用、reload 原子替换的行为。

## 测试与验证命令

- 新增 `SensitiveWordMatcher` 单元测试：
  - 普通命中。
  - 重叠词命中。
  - fail 指针跳转命中。
  - 安全文本不命中。
  - 空敏感词列表不命中。
- 扩展服务层测试：
  - 发布笔记正文命中敏感词时拒绝保存，且不调用 `insert`。
  - 更新笔记正文命中敏感词时拒绝保存，且不调用 `update`。
  - 发布评论内容命中敏感词时拒绝保存，且不调用 `insert`。
- 最小后端验证命令：

```powershell
cd backend
.\mvnw.cmd test -Dtest="SensitiveWordMatcherTest,NoteServiceImplTest,CommentServiceImplTest"
```

- 可选扩展验证命令：

```powershell
cd backend
.\mvnw.cmd test -Dtest="!BackendApplicationTests"
```

## 明确假设

- 本次过滤笔记标题、Markdown 正文和评论内容。
- canonical 通道覆盖 Unicode、繁简、拆字/形近字和 Markdown 可见文本；拼音通道只记录 `MEDIUM` 候选，不直接拒绝写入。
- 错误响应不暴露具体命中的敏感词。
- 不新增第三方依赖。
- 不新增数据库表、后台管理页面或前端适配，除非现有前端无法展示后端 `message`。
- Story 8.1 不检测 AI 流式输出；Python Agent 的输入安全复用安排在 Story 9.3。
- Story 8.2 默认仍不增加后台词库管理，除非后续明确扩展产品范围。

## 与 Python Agent 计划的关系

- Story 8.1 先提供 Java 侧不可绕过的用户生成内容写入闸门。
- Story 9.1 建立 Python Agent 内部服务，但不复制 AC 词库和业务权限。
- Story 9.2 迁移 AI 对话时，用户问题在 Java 转发 Python 前可以复用合规服务。
- Story 9.3 对非流式 AI 结果增加最终合规检查；流式输出治理需单独设计，不混入 Story 8.1。

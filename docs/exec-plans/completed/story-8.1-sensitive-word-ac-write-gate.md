# Story 8.1：AC 自动机敏感词检测与写入闸门

Status: done

## Story

作为平台维护者，
我希望系统在笔记正文和评论写入数据库前使用 AC 自动机检测配置型敏感词，
以便在不引入重型审核框架的情况下提供最小、可测试、不可由前端绕过的内容合规能力。

## 业务价值

- 把治理能力从“管理员事后删除”前移到“写入前拒绝”。
- 为后续 Python Agent 的输入安全和工具调用安全提供可复用基础能力。
- 保持课程项目轻量，不新增数据库词库、后台审核台或第三方匹配依赖。

## Acceptance Criteria

### AC1：AC 自动机核心匹配器

**Given** 后端获得一个去空白、去重后的敏感词集合

**When** 构建 `SensitiveWordMatcher`

**Then** matcher 必须一次性建立 Trie、fail 指针和输出状态

**And** 单次文本检查不得重新构建自动机

**And** 必须正确处理普通命中、重叠词和 fail 指针跳转命中。

### AC2：UTF-8 词表配置

**Given** 后端启动并读取敏感词资源

**When** 资源包含空行、前后空白或重复词

**Then** 系统必须以 UTF-8 读取并完成规范化

**And** 首次启动遇到空词表必须 fail-closed 并拒绝启动，运行期重载失败时必须保留旧 runtime。

### AC3：笔记发布合规检查

**Given** 已登录学生发布笔记

**When** Markdown 正文命中敏感词

**Then** `NoteServiceImpl.create(...)` 必须在 Mapper 写入前拒绝请求

**And** 返回业务提示“内容包含敏感词，请修改后再提交”

**And** 不得调用笔记插入 SQL。

### AC4：笔记编辑合规检查

**Given** 笔记作者编辑自己的笔记

**When** 新 Markdown 正文命中敏感词

**Then** `NoteServiceImpl.update(...)` 必须在 Mapper 更新前拒绝请求

**And** 原笔记内容保持不变。

### AC5：评论发布合规检查

**Given** 已登录学生发表评论

**When** 评论内容命中敏感词

**Then** `CommentServiceImpl.create(...)` 必须在 Mapper 写入前拒绝请求

**And** 不得新增评论或触发成功后的缓存失效逻辑。

### AC6：统一异常与信息最小化

**Given** 任一写路径命中敏感词

**When** 服务抛出业务异常

**Then** 必须复用现有 `BusinessException`、`GlobalExceptionHandler` 和 `Result` 结构

**And** 响应不得暴露具体命中的敏感词、词表路径或自动机内部状态。

### AC7：测试与文档

**Given** Story 完成

**Then** 必须包含 matcher 单元测试和笔记/评论服务层拒绝写入测试

**And** 更新 `docs/references/api-contracts.md` 记录三个写接口的新失败行为

**And** 更新后端架构文档记录词表来源、构建一次和请求复用策略。

## Tasks

- [x] 设计并实现不依赖第三方库的 `SensitiveWordMatcher`。
- [x] 实现敏感词资源加载、规范化和 matcher 初始化服务。
- [x] 在笔记创建、笔记更新、评论创建的 Service 写入前接入检查。
- [x] 将统一错误文案收敛到现有消息常量体系。
- [x] 添加 matcher 与业务服务测试。
- [x] 更新 API 合同和后端架构文档。
- [x] 按项目要求将全部新增/修改文件保存为 UTF-8 无 BOM + CRLF。

### Review Findings

- [x] [Review][Patch] 创建和更新笔记时同时检测标题与 Markdown 正文，避免通过标题绕过写入闸门 [backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java:120]
- [x] [Review][Patch] `CANONICAL/HIGH` 命中直接拒绝；`PINYIN/MEDIUM` 保留有效文本边界并作为候选记录，不直接拒绝，避免“论文待写”等同音文本及跨代码块、URL、段落拼接误杀 [backend/src/main/java/org/backend/service/impl/ContentComplianceServiceImpl.java:108]
- [x] [Review][Patch] 删除 `菠菜平台推广`、`冰糖交易` 等语义替换规则，只保留拆字、异体字和形近字符映射，避免正常课程内容被确定性改写为高风险词 [backend/src/main/resources/compliance/variant-character-map.txt:10]
- [x] [Review][Patch] 空词表采用 fail-closed：首次启动加载为空时启动失败；运行时重载为空或加载失败时保留旧 matcher 并报错，不得替换为全部放行的 runtime [backend/src/main/java/org/backend/service/impl/ContentComplianceServiceImpl.java:163]
- [x] [Review][Defer] 超长 Markdown 的分块扫描与执行预算 [backend/src/main/java/org/backend/service/impl/ContentComplianceServiceImpl.java:84] — deferred，课程项目当前正文规模有限，后续性能优化时统一处理
- [x] [Review][Patch] 调整归一化顺序，防止拆字 key 内插空白、标点或零宽字符后绕过映射 [backend/src/main/java/org/backend/utils/ComplianceTextNormalizer.java:65]
- [x] [Review][Patch] 补齐 matcher、归一化、三条写路径拒绝写入与安全放行专项测试 [backend/src/test:1]
- [x] [Review][Patch] canonical 清理规则需覆盖换行、Tab 等控制类空白及可利用的组合标记 [backend/src/main/java/org/backend/utils/ComplianceTextNormalizer.java:26]
- [x] [Review][Patch] Note/Comment 写路径改为依赖 `ContentComplianceService` 接口而非实现类 [backend/src/main/java/org/backend/service/impl/NoteServiceImpl.java:53]
- [x] [Review][Patch] 加载映射时规范化 key/value，并消除循环 `String.replace` 的顺序敏感与级联语义 [backend/src/main/java/org/backend/service/impl/ContentComplianceServiceImpl.java:326]
- [x] [Review][Patch] 校验 `min-pinyin-keyword-length` 的合法范围及构建后的拼音词数，避免误配置静默关闭通道 [backend/src/main/java/org/backend/service/impl/ContentComplianceServiceImpl.java:56]
- [x] [Review][Patch] 使用严格 UTF-8 decoder，使非法字节导致加载失败而不是静默替换词库内容 [backend/src/main/java/org/backend/service/impl/ContentComplianceServiceImpl.java:285]
- [x] [Review][Patch] 将检测结果的可空 `Boolean hit` 改为原始类型 `boolean` 并校验状态组合 [backend/src/main/java/org/backend/vo/ComplianceDetectionResult.java:10]
- [x] [Review][Patch] 同步 Story 8.1 与后续已确认的手写 AC、Unicode、繁简、拼音候选和拆字范围，移除相反约束 [docs/exec-plans/completed/story-8.1-sensitive-word-ac-write-gate.md:15]
- [x] [Review][Patch] 删除 pom.xml 中已无使用的 org.ahocorasick 依赖，手写实现后该库不再需要 [backend/pom.xml:131]
- [x] [Review][Patch] buildAuto 中显式初始化 `root.fail = root`，使自动机结构自洽 [backend/src/main/java/org/backend/utils/SensitiveWordMatcher.java:buildAuto]
- [x] [Review][Defer] wordCount 字段被删除导致词库加载数量可观测性丢失 [backend/src/main/java/org/backend/utils/SensitiveWordMatcher.java] — fixed，字段已恢复
- [x] [Review][Patch] 在替换 runtime 前校验规范化后的 `canonicalKeywords` 非空，避免仅含标点/符号的非空词表安装空 matcher 并 fail-open [backend/src/main/java/org/backend/service/impl/ContentComplianceServiceImpl.java:190]
- [x] [Review][Patch] 修正 API 合同：笔记标题实际参与检测，`PINYIN/MEDIUM` 当前仅记录候选而不拒绝写入 [docs/references/api-contracts.md:125]
- [x] [Review][Patch] 删除或实现未使用的 `pinyin-confirmation-rules-location` 配置；当前默认资源不存在且 reload 从不读取该配置 [backend/src/main/java/org/backend/config/ContentComplianceProperties.java:33]
- [x] [Review][Patch] 合并拆字与异体字映射时检测重复规范化 key，避免后一份配置静默覆盖既有安全规则 [backend/src/main/java/org/backend/service/impl/ContentComplianceServiceImpl.java:164]
- [x] [Review][Patch] 将 `SensitiveWordMatcher.java` 转换为 UTF-8 无 BOM + CRLF，满足项目和本 Story 已勾选的文件格式要求 [backend/src/main/java/org/backend/utils/SensitiveWordMatcher.java:1]
- [x] [Review][Patch] 在 canonical 检测前处理 Markdown 可见文本中的 HTML 字符实体，避免 `论&#25991;代写` 等内容渲染为敏感词却绕过写入闸门 [backend/src/main/java/org/backend/utils/ComplianceTextNormalizer.java:65]
- [x] [Review][Patch] 同时检测原始 Markdown 与去除链接目标、HTML 标签后的可见文本，关闭链接/标签拆分敏感词的绕过路径 [backend/src/main/java/org/backend/utils/ComplianceTextNormalizer.java:61]
- [x] [Review][Patch] 配置加载异常改为安全摘要，启动和 reload 均不暴露资源路径、映射 key 或底层解码消息 [backend/src/main/java/org/backend/service/impl/ContentComplianceServiceImpl.java:188]
- [x] [Review][Patch] 状态读取移除与 reload 共用的实例锁，重载 I/O 阻塞时仍可读取旧 runtime 状态 [backend/src/main/java/org/backend/service/impl/ContentComplianceServiceImpl.java:151]
- [x] [Review][Patch] 映射 key/value 与正文共享 NFKC、繁转简和小写化规则，避免配置被接受但永远无法命中 [backend/src/main/java/org/backend/utils/ComplianceTextNormalizer.java:94]
- [x] [Review][Patch] 为两个新管理端点补匿名 401、学生 403、管理员 200 的实际拦截器回归 [backend/src/test/java/org/backend/controller/admin/AdminContentComplianceControllerTest.java:117]
- [x] [Review][Patch] 补非法 UTF-8 reload 失败保留旧 runtime 且异常信息脱敏测试 [backend/src/test/java/org/backend/service/impl/ContentComplianceServiceImplTest.java:184]
- [x] [Review][Patch] 运维说明明确默认 classpath 资源只能重新部署更新，热重载需使用外部 file: 配置和原子替换 [docs/references/content-compliance-operations.md:29]
- [x] [Review][Patch] 统一 Epic 8 当前状态、标题检测、双通道策略、测试覆盖和 application-dev 配置事实 [docs/exec-plans/completed/sensitive-word-filter-ac.md:3]

## Developer Context

### 当前代码边界

- 合规检查必须位于 Service 层，不能只依赖前端校验或 Controller。
- 笔记创建与更新继续保留课程存在性、当前用户和作者归属校验。
- 评论创建继续从 `UserContextHolder` 获取用户身份，不信任前端用户 ID。
- 命中失败不得继续执行 Mapper，也不得产生成功路径缓存失效副作用。
- 当前真实方法为 `NoteServiceImpl.create(NoteCreateRequest)`、`NoteServiceImpl.update(Integer, NoteUpdateRequest)` 和 `CommentServiceImpl.create(CommentCreateRequest)`；不得另建平行写入链路。
- 合规检查顺序必须保留现有安全语义：先完成登录、资源存在性、作者归属和空内容校验，再检查正文/评论，最后才调用 Mapper。
- 现有 `@Caching/@CacheEvict` 默认只在方法成功返回后执行；不得改成 `beforeInvocation = true`，否则合规拒绝也会清空缓存。

### 建议文件位置

- 新增：`backend/src/main/java/org/backend/utils/SensitiveWordMatcher.java`
- 新增：`backend/src/main/java/org/backend/service/ContentComplianceService.java`
- 新增：`backend/src/main/java/org/backend/service/impl/ContentComplianceServiceImpl.java`
- 新增：`backend/src/main/resources/sensitive-words.txt`
- 修改：`NoteServiceImpl.java`、`CommentServiceImpl.java`、`MessageConstant.java`
- 测试：matcher 独立测试，以及现有 `NoteServiceImplTest`、`CommentServiceImplTest` 扩展。

文件名和包位置允许开发时根据现有代码组织小幅调整，但不得把 matcher 构建放到每次请求中。

### Matcher 精确语义

- 第一版提供 `contains(String text)` 即可，返回是否存在至少一个命中。
- `null`、空文本、空词表返回 `false`。
- 词表加载时去除 UTF-8 BOM、前后空白、空行和重复项。
- 当前实现先做 Unicode NFKC、繁转简、英文小写化、噪声处理和拆字 / 形近字映射，再进入手写 AC 自动机匹配。
- 节点内部实现不得暴露给业务 Service；业务层只依赖内容合规服务接口。
- 统一消息常量建议命名为 `CONTENT_CONTAINS_SENSITIVE_WORDS`，值固定为“内容包含敏感词，请修改后再提交”。

### 并发与重载预留

- Story 8.1 只要求启动时构建和请求复用。
- Service API 应避免把 Trie 节点暴露给调用方。
- 可为 Story 8.2 预留 `reloadSensitiveWords(...)`，但本 Story 不要求开放管理 API。
- 如果实现重载预留，应先完整构建新 matcher，再一次性替换引用，不能原地修改正在被请求读取的自动机。

### 明确不在本 Story 内

- 笔记标题与 Markdown 正文均执行 canonical 检测；评论检测评论正文。
- 拼音通道当前只产生 `MEDIUM` 候选，不直接拒绝；不做分词、图片或附件识别。
- 不新增敏感词数据库表、后台管理页面或审核状态流。
- 不检测 AI 流式输出。
- 不引入 RuoYi、Spring Security 内容审核扩展或第三方 AC 自动机依赖。

## Testing Requirements

matcher 至少覆盖：

- 普通命中。
- 多个模式串共享前缀。
- 重叠词命中。
- fail 指针跨层跳转。
- 安全文本。
- `null`、空文本和空词表。
- 中文字符与 Markdown 标记混合文本。

Service 至少覆盖：

- 发布笔记命中时不调用 `insert`。
- 更新笔记命中时不调用 `update`。
- 评论命中时不调用 `insert`。
- 安全内容继续执行现有成功路径。
- 现有测试使用 `ReflectionTestUtils` 注入 Mockito mock；新增合规服务依赖时应沿用该模式，避免为了本 Story 拉起 Spring 上下文。
- 对拒绝路径同时验证合规服务调用和 Mapper `never()`，不要只断言异常文案。

建议验证命令：

```powershell
cd backend
.\mvnw.cmd test -Dtest="SensitiveWordMatcherTest,NoteServiceImplTest,CommentServiceImplTest"
```

完整回归：

```powershell
cd backend
.\mvnw.cmd test -Dtest="!BackendApplicationTests"
```

## Dependencies

- 依赖现有 `BusinessException`、`GlobalExceptionHandler`、`Result` 和 Service 层写入流程。
- 完成后为 Story 8.2 和 Story 9.3 提供合规检测基础。

## Completion Note

Ultimate context engine analysis completed - comprehensive developer guide created。

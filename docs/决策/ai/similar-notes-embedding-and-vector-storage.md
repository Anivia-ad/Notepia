# 关联笔记推荐与研讨技术选型决策：向量嵌入与轻量嵌入式存储

决策日期：2026-11-02

决策状态：方案确定，待实施。

本文记录面向“基于当前笔记查找相近笔记并开展 AI 研讨/头脑风暴”功能的技术路线决策。主要明确引入向量嵌入模型的必要性，确定采用 Python 进程内轻量嵌入式存储（如 ChromaDB 嵌入模式）的技术选型，并界定 Java 业务后端与 Python AI 后端的职责边界。

## 背景与面临问题

系统计划新增 AI 关联研讨功能：用户在阅读某篇笔记时，可以让 AI 查找与当前笔记内容相近的其他公开笔记，并围绕多篇笔记的异同、互补点展开头脑风暴与深度讨论。

在方案设计过程中面临以下技术挑战与权衡：

1. 传统检索的语义局限。基于 MySQL 关键词模糊匹配或同课程分类的粗筛，无法识别深层语义关联与跨学科联系。例如“快速排序”与“分治思想”、“操作系统虚拟内存”与“计算机组成原理 Cache”，在字面和课程维度可能毫无重合，必须依赖高维语义表征。
2. 架构复杂度与重型中间件权衡。常规 RAG 方案常引入独立部署的向量数据库集群（如 Milvus、Qdrant、Pinecone）。对于当前校园 Markdown 笔记系统（体量在数千至数万篇级别），引入独立向量集群会显著增加服务器资源开销与运维复杂度。
3. 笔记关联的时机与写放大风险。若在用户发布新笔记时立即全库两两比对并固化“笔记-笔记关联表”，会导致 $O(N^2)$ 的写放大，且笔记被编辑后历史关系极易失效。

## 已确认的决策

### 1. 必须引入向量嵌入模型（Embedding）

确认必须引入文本向量嵌入模型，将 Markdown 笔记转换为高维稠密向量。
通过余弦相似度等距离度量算法计算笔记间的语义坐标距离，打破死板的关键词与课程边界，实现真正的语义理解与跨学科联想。

### 2. 采用 Python 进程内轻量嵌入式存储（如 ChromaDB 嵌入模式）

坚决不引入独立运行的外部专业向量数据库集群服务。
技术选型确定为在现有的独立 Python AI 后端内，引入轻量级进程内向量库（首选 ChromaDB 嵌入模式，或 FAISS / 本地向量索引）：

- 零独立进程：随 Python AI 进程运行，无独立服务端口和网络连接开销。
- 本地磁盘持久化：向量与元数据直接落盘在 Python 项目本地目录，备份与迁移仅需管理本地文件夹。
- 极简集成与极致性能：Python 原生支持，几行代码即可完成集合初始化与增删改查；在数万篇笔记规模下，本地余弦距离检索耗时在毫秒级。

### 3. 特征预计算与检索时动态测距（动态召回）

- 写入期（Write-time）：笔记新建或修改时，仅异步计算该笔记自身的切片向量并写入本地向量库，不预先计算与其他笔记的多对多关联网络。
- 查询期（Query-time）：当用户在当前笔记下触发“寻找相似”或发起研讨时，在运行时根据当前笔记或用户提问的向量，动态检索 Top-K 最相似笔记，并由大模型进行重排与关联理由提取。

### 4. 超长笔记治理：标题树切片与语法原子保护

- 切片区间调整：针对中文语境，将切片基准长度设定为 600 到 1000 字符，避免 300–500 字符过碎导致上下文语境丢失。
- 标题优先与重叠补偿：优先以 Markdown 二级与三级标题为切分边界；仅在单个小节超过 1200 字符时，执行带 100 字符重叠的平滑二次切分。
- 语法原子保护：代码块（```）与数学公式块视为不可分割的整体，禁止跨块机械截断破坏语法。

### 5. 双层索引与低成本规则大纲

- 篇级宏观索引：每篇笔记维护一份全局摘要。第一阶段采用纯规则零成本提取（`笔记标题 + 所有二级标题文本 + 开头前200字`），不增加模型调用开销；后续视情况再升级为后台小模型生成。
- 块级微观索引：正文微切片在入库前自动拼接层级面包屑路径（如 `[笔记名 > 章节名 > 子小节]`），以零 API 成本赋予切片全局语义坐标。

### 6. 动态瀑布流 Token 预算门控

- 拒绝机械固定分配，设立严格的 4000 Token 输入安全上限，采用优先级瀑布流分配：
  1. 优先级一（硬性满足）：系统角色与研讨指令预留 400 Tokens。
  2. 优先级二（主笔记核心）：提取 Markdown 纯目录大纲树（约 150 Tokens），并根据用户提问在主笔记切片中检索最相关的 1–2 个切片（约 1200–1500 Tokens）。
  3. 优先级三（参考笔记门槛）：计算候选参考笔记相似度，设置安全阈值（如相似度 >= 0.72）；未达标者直接分配 0 预算，达标者每篇提取最相关切片（各分配约 500 Tokens）。
  4. 优先级四（历史回流）：未使用的剩余预算全额回流给最近的多轮会话历史，保证追问记忆连续。

## 职责边界与协作架构

### Java 业务后端

1. 保持业务数据与权限的唯一事实源。MySQL 存储笔记、用户、评论及审核状态。
2. 会话生命周期与隔离。复用现有的 `ai_chat_session` 与 `ai_chat_message` 机制，关联研讨会话严格按当前用户和当前笔记隔离。
3. 异步索引通知。在笔记发布、修改或软删除事务提交后，通过异步非阻塞机制通知 Python 端更新向量索引；Python 服务的暂时不可用不得阻塞用户正常笔记发布。
4. 权限与合规兜底。对 Python 端召回的相似笔记 ID 进行状态二次校验，确保未过审、私密或已删除的笔记绝不进入 AI 上下文。

### Python AI 后端

1. 文本切片与向量化。负责加载轻量中文 Embedding 模型（如 `bge-small-zh-v1.5`），对接收到的 Markdown 文本进行结构化切片与向量生成。
2. 向量检索与过滤。维护 ChromaDB 本地集合，执行带元数据过滤的向量相似度检索。
3. 提示词编排与流式生成。将当前笔记与检索到的 2 到 3 篇相似笔记核心切片注入研讨提示词，通过 SSE（Server-Sent Events）向 Java 端流式推送观点比对、思路启发与延伸思考题。

## UML 架构图与协作设计

### 1. UML 组件架构图

```mermaid
flowchart TB
    subgraph Frontend["前端展示层 (Vue 3 + TypeScript)"]
        UI_NoteDetail["NoteDetailView<br/>«View»"]
        UI_AiPanel["NoteAiPanel (关联研讨 Tab)<br/>«Component»"]
        UI_Hook["useNoteAiChat / useBrainstorm<br/>«Composable»"]
        UI_Api["ai.ts (SSE Stream / REST)<br/>«API Client»"]

        UI_NoteDetail --> UI_AiPanel
        UI_AiPanel --> UI_Hook
        UI_Hook --> UI_Api
    end

    subgraph JavaBackend["业务与权限边界层 (Java Spring Boot)"]
        Controller["UserNoteAiController<br/>«REST Controller»"]
        Service["AiNoteService / BrainstormService<br/>«Service»"]
        SyncService["AsyncNoteVectorSyncService<br/>«Async Service»"]
        Persistence["AiChatPersistenceService<br/>«Service»"]
        AgentClient["AgentClient<br/>«HTTP / SSE Client»"]
        Mapper["NoteMapper / AiChatMapper<br/>«MyBatis Mapper»"]
        DB[("MySQL Database<br/>«Database»")]

        Controller --> Service
        Service --> AgentClient
        Service --> Persistence
        Service --> Mapper
        SyncService --> Mapper
        Persistence --> Mapper
        Mapper --> DB
    end

    subgraph PythonAI["AI 推理与向量存储层 (Python AI Service)"]
        PyRouter["API Router<br/>«FastAPI Service»"]
        Chunker["MarkdownChunker<br/>«Processor»"]
        EmbedEngine["EmbeddingEngine (bge-small-zh)<br/>«Model Runtime»"]
        ChromaStore[("ChromaDB 本地持久化库<br/>«Vector Store»")]
        Orchestrator["BrainstormOrchestrator<br/>«Agent Engine»"]
        LLM["LLM Service<br/>«Model Provider»"]

        PyRouter --> Chunker
        PyRouter --> Orchestrator
        Chunker --> EmbedEngine
        EmbedEngine --> ChromaStore
        Orchestrator --> ChromaStore
        Orchestrator --> LLM
    end

    UI_Api -->|"1. 发起关联研讨请求 (HTTP/SSE)"| Controller
    AgentClient -->|"2. 调度研讨任务 (SSE Stream)"| PyRouter
    SyncService -.->|"笔记变更时异步同步向量"| PyRouter
    Orchestrator -.->|"SSE 增量数据流回传"| AgentClient
    AgentClient -.->|"SSE 穿透透传"| UI_Api
```

### 2. UML 时序交互图

```mermaid
sequenceDiagram
    autonumber
    actor User as 用户
    participant FE as 前端 (NoteAiPanel)
    participant Java as Java 后端 (UserNoteAiController)
    participant MySQL as MySQL 数据库
    participant Py as Python AI 后端 (FastAPI)
    participant Chroma as ChromaDB (本地嵌入式)
    participant LLM as 大语言模型

    Note over User,Chroma: 场景一：笔记发布/更新时的异步向量索引
    User->>Java: 保存/更新公开笔记
    Java->>MySQL: 提交事务落库
    Java-->>User: 响应保存成功
    Java-)Py: 异步触发向量同步 (noteId, title, content)
    Py->>Py: 按 Markdown 标题层级切片 (Chunking)
    Py->>Py: 生成切片向量 (Embedding)
    Py->>Chroma: 写入/更新向量及元数据 (noteId, courseId)

    Note over User,LLM: 场景二：用户发起关联研讨与头脑风暴
    User->>FE: 点击【关联研讨】或输入发散提问
    FE->>Java: 发起流式研讨请求 (noteId, sessionId, query)
    Java->>MySQL: 校验用户权限并读取当前笔记
    Java->>Py: 转发研讨请求 (当前笔记正文切片 + 研讨意图)
    Py->>Chroma: 向量余弦检索 Top-K (排除当前 noteId, 仅限公开笔记)
    Chroma-->>Py: 返回相近笔记切片 (标题, 内容, 相似度得分)
    Py->>LLM: 组装当前笔记 + 关联笔记核心切片，注入头脑风暴 Prompt
    LLM-->>Py: 流式输出对比分析、观点碰撞与启发问题
    Py-->>Java: SSE 流式回传 (包含关联笔记引用元信息)
    Java->>MySQL: 异步落库本次助手回答记录
    Java-->>FE: SSE 透传至前端
    FE-->>User: 动态呈现关联卡片与研讨回答
```

## 数据切片与同步规范

1. 工具选用与切片策略：在 Python 端直接采用成熟解析库（如 `markdown-it-py`）解析 Markdown 结构；基准切片 600 到 1000 字符，代码块作为原子块独立保留。
2. 面包屑路径前缀：每个切片正文前置注入完整标题路径（`[所属笔记: X | 路径: A > B]`），确保孤立切片在向量空间具备完整语境。
3. 异步更新与防抖机制：
   - Java 业务端对高频保存操作执行 30 秒至 1 分钟防抖，确认无后续修改或哈希发生实质变更后再推送 Python 异步队列。
   - Python 端更新索引时执行“先删后插”（按 `note_id` 清除旧切片再写入新切片），杜绝脏数据堆积。
4. 存量冷启动：上线前通过 Python 离线脚本，批量读取公开合规笔记完成规则大纲抽取与向量化写入。

## 实施演进路线（降低难度的渐进落地）

为了降低开发复杂度并保证交付确定性，避免一开始陷入单篇切片与跨笔记关联相互耦合的调试泥潭，落地划分为三个明确阶段：

### 第一阶段：单篇长笔记无损精准问答（MVP）

- 目标：替换掉现有的单篇笔记 10000 字符强行截断逻辑，解决长笔记后半段丢失问题。
- 范围：仅针对当前主笔记。
- 落地要点：
  1. Python 端引入本地嵌入式 ChromaDB，免部署独立集群。
  2. 用 `markdown-it-py` 实现 600–1000 字符的标题切片与面包屑注入。
  3. 提问时，基于用户问题在当前笔记自身切片中检索 Top 1–2 关键段落喂给大模型，跑通单篇长笔记的精准流式问答。

### 第二阶段：跨笔记关联研讨与头脑风暴

- 目标：打通跨笔记的知识联想与协同研讨。
- 范围：当前笔记 + 2 篇相似参考笔记。
- 落地要点：
  1. 引入规则化简介（标题 + 二级标题 + 前200字）写入 ChromaDB 的 summary 集合。
  2. 实现两阶段检索：先通过简介向量召回 2 篇相似笔记，再基于讨论焦点提取参考笔记的局部切片。
  3. 启用动态瀑布流 Token 预算（4000 Token 上限与 0.72 相似度门槛）。
  4. 前端在 `NoteAiPanel` 增加【关联研讨】Tab，渲染引用笔记卡片与异同对比输出。

### 第三阶段：体验精细化与深度辅助

- 目标：提升研讨可控性与自动化程度。
- 落地要点：
  1. 视需求将规则简介升级为后台便宜小模型自动异步生成。
  2. 前端支持用户手动取消勾选某篇参考笔记，动态调整研讨范围。
  3. 增加关联笔记悬浮抽屉预览与正文划词追问联动。

## 大致实施步骤

1. 搭建 Python 端切片与向量底座：引入本地嵌入式 ChromaDB，利用 `markdown-it-py` 完成 600–1000 字符的标题切片并注入面包屑路径，同时提取规则化大纲简介。
2. 跑通单篇长笔记精准问答：替换现有的一万字硬截断逻辑，在用户提问时按需检索当前笔记内部的相关切片，完成单篇长笔记无损问答的闭环。
3. 建立数据异步同步与防抖机制：在 Java 业务端笔记保存、更新与删除时增加 30 秒保存防抖，异步触发 Python 端向量数据的更新与清理。
4. 实现跨笔记关联研讨逻辑：在 Python 端实现双阶段检索（先比对简介找相似笔记，再定向抽取微观对齐段落），通过 4000 Token 动态瀑布流预算调用模型，流式返回异同对比与反思提问。
5. 前端交互集成与存量初始化：在 Vue 3 的 `NoteAiPanel` 增加【关联研讨】选项卡并集成引用抽屉，运行一次性初始化脚本对存量公开笔记完成向量化冷启动。

其他模型的建议

### 降低难度的建议

- **第一阶段只做主笔记**：先把「按标题切分 + 面包屑 + 硬预算」跑通，只处理当前笔记提问。参考笔记的非对称逻辑放第二阶段。
- **切分库可以先简单实现**：用 markdown-it-py 或先转成 HTML 再用 BeautifulSoup 提取标题和代码块，不必一上来就追求完美。
- **向量库选轻量的**：毕设阶段用 Chroma（本地）或 Qdrant 单机版就够，别上太重的集群方案。
- **摘要先用规则或便宜模型**：第一版可以先用「提取所有二级标题 + 前 200 字」当简介，后面再换成 LLM 生成。

| 模块                                      | 难度  | 预估工作量 | 说明                                                         |
| ----------------------------------------- | ----- | ---------- | ------------------------------------------------------------ |
| Markdown 结构化切分 + 代码块保护 + 面包屑 | 中    | 2–4 天     | 最核心也最容易出坑的地方。需要自己写或改造解析逻辑，确保代码块、公式、表格不被切断，同时正确提取标题层级。 |
| 微切片存向量库 + 元数据                   | 低–中 | 1–2 天     | 常规操作。用 Chroma / Qdrant / pgvector 都行，关键是把面包屑、笔记 ID、标题路径一起存进去。 |
| 简介（全局摘要）生成与更新                | 中    | 1–2 天     | 需要异步任务。笔记保存后后台调便宜模型生成 150–200 字简介，再单独做向量。同步做会拖慢上传。 |
| 非对称检索逻辑（主笔记优先）              | 中    | 2–3 天     | 需要设计两套召回策略：主笔记取大纲 + 相关切片，参考笔记只取 Top-1 相关切片。逻辑不难，但要调相关度阈值和排序。 |
| 硬 Token 预算门控                         | 低    | 0.5–1 天   | 纯工程。用 `tiktoken` 或模型对应的 tokenizer 计数，按优先级截断即可。 |
| 异步流水线 + 与 Java 对接                 | 中    | 2–3 天     | 笔记新增/更新时发消息给 Python 服务重新切分；问答时 Java 把笔记 ID 和问题传给 Python，拿回组装好的上下文。 |
| 异常与边界处理                            | 中–高 | 贯穿全程   | 无标题笔记、超长代码块、纯图片笔记、频繁更新导致重复嵌入等，都要单独处理。 |

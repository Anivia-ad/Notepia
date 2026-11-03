# Pele 调查与前端替换评估

调查日期：2026-10-19。结论针对当前 Vue 3 项目、已安装的 md-editor-v3 6.4.2，以及本次查阅的 Pele 1.6.0 发布记录和官方文档。网页访问日期均为 2026-10-19。

**建议：保留 md-editor-v3 和 Markmap，目前没有充分依据立即替换现有 Mermaid 渲染。Pele 可以作为 Mermaid.js 的候选替代引擎，适合在确认图表加载慢、渲染卡顿或窄屏体验问题后，单独进行小范围试用。**

**Pele 是什么**

用户提到的库确实叫 [Pele](https://github.com/obsidianmd/pele)，仓库位于 Obsidian 的 GitHub 组织下，作者字段为 kepano，采用 MIT 许可。它接收 Mermaid 图表语法，输出 SVG；主入口提供同步渲染、零运行时依赖，也提供按图表类型注册和异步加载入口。它不提供 Markdown 编辑器或整篇 Markdown 文档渲染。[官方 README](https://github.com/obsidianmd/pele/blob/main/README.md)、[package.json](https://github.com/obsidianmd/pele/blob/main/package.json)

本次查看的最新发布页为 **1.6.0，发布于 2026-10-17**。该版本调整了 `mount()` / `update()` 的错误处理，增加挂载图表的唯一 SVG ID 等行为。接入时需要锁定并验证具体版本，不能仅凭“已经到 1.x”判断接口行为稳定。[1.6.0 发布记录](https://github.com/obsidianmd/pele/releases/tag/1.6.0)

**它能替换项目里的哪一部分**

| 当前能力 | 当前实现 | Pele 是否适合作为替代 |
| --- | --- | --- |
| 发布、编辑笔记 | md-editor-v3 的 `MdEditor` | 不适合；Pele 没有 Markdown 编辑器 |
| 笔记正文、AI 消息的 Markdown 预览 | md-editor-v3 的 `MdPreview` | 不适合；标题、列表、表格、代码等仍需要原有渲染器 |
| Markdown 中的 Mermaid 图表 | md-editor-v3 集成的 Mermaid.js | 可以评估，需要接口和主题适配 |
| AI 总结的 Markdown 思维导图 | markmap-lib + markmap-view | 保留；当前输入和交互围绕 Markmap，项目也明确要求使用 Markmap.js |

本地依据：[发布页](../../frontend/src/views/notes/NotePublishView.vue)、[编辑页](../../frontend/src/views/notes/NoteEditView.vue)、[笔记详情](../../frontend/src/views/notes/NoteDetailView.vue)、[AI 消息](../../frontend/src/components/notes/AiMessageItem.tsx)、[思维导图面板](../../frontend/src/components/notes/NoteMindmapPanel.vue)、[AI 产品规格](../product-specs/ai-chat.md)。Pele 自身虽然支持 Mermaid 的 `mindmap` 类型，但这不等于能直接消费当前 Markmap 使用的 Markdown 大纲。

**值得关注的收益，以及数字的适用范围**

| 维度 | Pele 官方信息 | 对当前项目的意义 |
| --- | --- | --- |
| 体积 | 官网比较表给出 gzip 约 230 kB，对比 Mermaid.js 约 1.6 MB | 有减少图表引擎下载和解析成本的潜力；不能当作项目最终产物的实测差值 |
| 渲染 | 官网给出 0.05–0.3 ms，对比 Mermaid.js 6–82 ms | 是值得验证的性能线索；不能据此断言本项目整体或所有图表会按此比例加速 |
| 主题 | SVG 使用 CSS 变量，可以随主题变化调整颜色 | 有利于统一明暗主题，需要重新映射现有主题配置 |
| 窄屏 | 支持按可用宽度调整部分图表布局 | 对 AI 侧栏、手机页面可能有帮助；直接接入 `render()` 不会自动获得 `mount()` 的尺寸监听能力 |

数字来自 [Pele 官网](https://pele.run/)，属于项目方提供的比较，本次没有独立复测。查阅的 [scripts/bench.mjs](https://github.com/obsidianmd/pele/blob/main/scripts/bench.mjs) 在 Node 中对流程图样例和生成图计时，取多次运行的中位数，比较选项使用 beautiful-mermaid；该脚本本身不能直接复现官网与 Mermaid.js 的比较，也没有覆盖本项目的 CDN 请求、浏览器 DOM 插入和 AI 流式更新全过程。

当前 md-editor-v3 6.4.2 默认从 `https://unpkg.com/mermaid@11.12.3/dist/mermaid.min.js` 加载 Mermaid；它没有作为项目直接依赖打进前端主包。这个默认行为已经核对本地安装包的 `lib/es/chunks/config.mjs` 和 `index3.mjs`。若改为在主入口静态导入 Pele，反而可能把新的引擎放进首次加载路径；评估时应采用按需加载，并比较实际网络请求及 Vite 构建产物。`md-editor-v3`、CodeMirror 等既有功能依赖仍然需要保留。

**兼容性和接入成本**

Pele 官方声明覆盖 Mermaid 12.1.0 内置的图表类型，但使用自己的布局和视觉风格。节点位置、边线路径、间距可能变化；Mermaid 的主题和 `themeVariables` 颜色不适用。标签支持 SVG 文本、换行、粗体和斜体，不支持任意 HTML 标签；JavaScript 点击回调被忽略，外部 Mermaid 插件不支持。因此“支持全部内置图表类型”不能理解为输出和功能完全等价。[兼容性说明](https://pele.run/compatibility)

本地已安装的 md-editor-v3 6.4.2 在 `lib/es/chunks/index3.mjs` 中读取 `editorExtensions.mermaid.instance`，调用 `instance.initialize(config)`，再调用 `await instance.render(id, source, container)`。Pele 的接口为 `render(source, options)` 或 `mount(element, source, options)`。**不能只把 CDN 地址换成 Pele，也不能直接把 Pele 模块当作 Mermaid 实例传入。**

可行的候选方案是在项目中增加一个适配器，通过 `editorExtensions.mermaid.instance` 注入兼容的调用入口，内部调用 Pele `render()`，映射唯一 ID、字体、配置和返回的 SVG。现有 `mermaidConfig` 需要重新解释，尤其不能将 `securityLevel: 'strict'` 视作 Pele 的配置已经生效。图表外链、图片、SVG 处理等行为应按 Pele 的选项确认。[Pele API](https://pele.run/api)、[安全说明](https://pele.run/security)、[项目初始化配置](../../frontend/src/main.ts)

这是一条经源码判断可尝试的接入路径，尚未实现或验证。若还要使用 Pele 的自动布局和容器变化监听，需要另行对接真实预览容器；仅包装 `render()` 不等于完整复用 `mount()` 的功能。适配应放在项目自己的文件中，不修改 node_modules。

AI 消息当前将 `message.content` 直接交给 `MdPreview`。更换图表引擎不会自动解决流式 Markdown 解析、未闭合代码块或消息更新调度问题。本地 md-editor-v3 已检查 Mermaid 围栏是否闭合后才绘制；任何迁移都应验证这项现有行为。

**建议如何决策**

1. 当前保留编辑器、Markdown 预览和 Markmap，继续使用现有 Mermaid 渲染。用户这轮没有报告可复现的图表性能故障，本次也没有测得必须迁移的瓶颈。
2. 若主要问题是 Mermaid CDN 在目标环境加载不稳定，先比较本地按需加载 Mermaid 的方案；这个问题本身不要求更换布局引擎。
3. 若确认图表渲染耗时、图表数量或窄屏布局影响体验，再做 Pele 单独预览页试验。使用项目真实的中文流程图、时序图、类图、ER 图，覆盖长标签、子图、明暗主题、窄屏及多个图表同页的情况。
4. 试验比较首次请求字节数和耗时、首次可见图表时间、重复渲染耗时、中文标签显示及既有语法兼容情况。Pele 的速度优势需在这些实际输入上成立，并且能够接受布局与主题变化，才值得替换 Mermaid 部分。
5. 之后如进入实现，通过统一适配层或开关试点，保留切回原引擎的路径。需要重新验证发布页、编辑页、详情页和 AI 消息四个入口。

以上为基于官方资料与本地调用代码作出的工程判断。保留 md-editor-v3 / Markmap 的依据充分；Pele 在本项目中的净性能收益和适配工作量尚未实测，不给出虚假的加速倍数或工期。

**本次交付与验证状态**

仅新增此调查文档，没有修改前端代码、依赖、配置、接口或数据库。已核对官方 README、版本发布记录、API、兼容性说明、性能声明与基准脚本，并检查本地安装版本及渲染入口。未安装 Pele，未进行浏览器对比或性能测试；本轮是资料与源码调查，无代码变更需要执行构建或回归测试。迁移前应重新检查 Pele 最新版本及兼容性文档。

# 前端依赖审计与选择建议

审计日期：2026-10-19。范围为 frontend/package.json 的 11 个运行时依赖、25 个开发依赖，以及相关源码、配置、提交钩子、CI 和本轮构建产物。仅提出建议，不调整依赖或业务代码。

**结论：当前运行时依赖均有实际用途，整体选型适合本项目。优先清理 3 个未发现仓库内调用入口的开发依赖，再优化首屏加载、OpenCC 词典和 Element Plus 引入方式，收益比整体更换技术栈更明确。**

**1. 可以清理的候选**

| 依赖 | 本轮证据 | 建议 |
| --- | --- | --- |
| @commitlint/cli | 前端清单中存在；未发现 commitlint 配置、commit-msg 自定义钩子或 CI 调用 | 如果没有仓库外的手动调用约定，可移除 |
| @commitlint/config-conventional | 未发现配置引用；与上项成组使用 | 随上项一起移除 |
| lint-staged | 未发现配置、脚本或钩子调用 | 如果不准备接入暂存文件检查，可移除 |

本地依据：[依赖清单](../../frontend/package.json)、[pre-commit](../../frontend/.husky/pre-commit)、[CI](../../.github/workflows/quality.yml)。当前 Git hooksPath 是 frontend/.husky/_，自定义 pre-commit 仅执行 pnpm --dir frontend test:run。项目根目录的本地 package.json 也检查过，没有上述工具的脚本或配置；该文件被 Git 忽略，不计入前端产品清单。

这里的结论是“仓库内未发现入口”，不把它等同于从未有人手动运行。清理这 3 项主要减少开发工具维护和安装负担，不会明显减少生产页面的 JavaScript。

**2. 比换库更应先做的优化**

| 优先级 | 项目现状 | 更合适的处理 |
| --- | --- | --- |
| 高 | 个人中心通过静态路由导入，将 ECharts 带进入口 | 将个人中心改为与其他业务页一致的路由懒加载，复查图表块是否脱离初始依赖图 |
| 高 | main.ts 从 md-editor-v3 全局导入 config，手动分包又将该库集中到同一块 | 评估将配置初始化移到统一的 Markdown 功能入口，并改善编辑器与预览的分包边界；保留使用前完成配置的要求 |
| 高 | OpenCC 从完整入口导入，只使用 cn ↔ tw 两个方向 | 保留库，优先采用官方 ConverterFactory + 所需区域词典方式，比较构建体积 |
| 中 | Element Plus 全量注册，并导入整套 CSS | 保留组件库，评估按需组件和样式引入 |
| 低 | BaseChart 注册 PieChart，但本轮源码扫描未发现饼图选项 | 确认没有动态注入的饼图需求后，删掉这一项注册和导入；继续保留实际使用的柱状图、折线图 |

首屏图表加载的实际源码路径是：

main.ts → router/index.ts → PersonalCenter.vue → UserCourseShareChart.vue → BaseChart.vue → echarts/core

这解释了为什么仅把后台路由写成动态 import，还不能让图表引擎脱离入口。[路由](../../frontend/src/router/index.ts)、[个人中心](../../frontend/src/views/user/PersonalCenter.vue)、[课程分享图表](../../frontend/src/components/personal/UserCourseShareChart.vue)

本轮成功运行 pnpm build 后，读取 dist/index.html 的入口，并用 TypeScript AST 递归分析生成文件的静态 import/export，得到 **26 个静态 JavaScript 文件，合计 4,198,815 字节，约 4.20 MB（压缩前）**。这是静态依赖图的大小，排除了动态 import、CSS 和外部 CDN 脚本；不是浏览器实测的传输量或首屏耗时。

| 本轮产物 | 压缩前 | Vite 报告的 gzip |
| --- | ---: | ---: |
| vendor-CZkcKHqJ.js | 1,911.72 kB | 760.92 kB |
| element-plus-D9W-FOGh.js | 772.04 kB | 244.47 kB |
| charts-BQgEZ5TQ.js | 546.69 kB | 184.29 kB |
| markdown-editor-UP6oYh1D.js | 145.32 kB | 43.13 kB |

表中的 4 个文件都位于本轮入口静态依赖图中。vendor 是多个库的混合块，不能把它的全部体积归给 OpenCC；markdown-editor 的数字也不包含独立的 CodeMirror、Lezer 块。[分包配置](../../frontend/vite.config.ts)

OpenCC 官方建议以 ESM、ConverterFactory 和区域词典改善裁剪。当前代码已经选用 cn/tw 区域，不需要改转换目标，重点是避免从完整入口构造所有可选区域配置。[官方体积优化说明](https://github.com/nk2028/opencc-js#bundle-optimization)、[当前转换逻辑](../../frontend/src/composables/useChineseConversion.ts)

如果进一步延迟加载转换逻辑，需要保留默认简体及已保存繁体偏好的行为；不能为了延迟加载，直接取消当前首次页面转换。

Element Plus 官方提供按需组件引入方案。可以先评估模板组件自动按需解析，现有代码已经显式导入许多 API，不必为了“按需”再一律引入自动 API 导入工具。实施时需要保留中文 locale、暗色变量，以及 ElMessage / ElMessageBox 等服务组件的样式。[官方快速开始](https://element-plus.org/en-US/guide/quickstart.html)、[当前全量注册](../../frontend/src/main.ts)

**3. 现有运行时选型是否需要替换**

| 当前依赖 | 判断 | 理由 |
| --- | --- | --- |
| vue、vue-router、pinia | 保留 | 已构成页面、路由、登录及 UI 偏好的基础；没有本轮证据支持更换 |
| element-plus、@element-plus/icons-vue | 保留，改进引入方式 | 多个业务页、后台和反馈组件实际使用；图标采用具名导入 |
| axios | 保留 | 请求层已有 token、超时、鉴权状态、业务错误处理；改为原生 fetch 需要迁移现有封装，没有已证明的净收益 |
| echarts | 保留，改善加载边界 | 已通过 core/charts/components/renderers 模块化引入；柱状图和折线图实际使用，问题主要在提前加载 |
| md-editor-v3 | 保留 | 同时承担编辑和预览，优先处理加载和分包，不为了减包另换整套编辑器 |
| markmap-lib、markmap-view | 保留 | 分别负责 Markdown 大纲转换和 SVG 思维导图；项目规格明确使用 Markmap |
| opencc-js | 保留并裁剪 | 简繁转换是现有功能；完整入口值得优化，不能按“仅引用一次”判定无用 |

Axios 与 AI 对话使用的 fetch 不构成简单重复：业务请求复用 Axios 封装，AI 流式读取有自己的需求。本轮没有理由统一重写它们。[请求封装](../../frontend/src/utils/request.ts)、[AI 对话组合函数](../../frontend/src/composables/useNoteAiChat.ts)

如果以后只保留少量简单统计图，可以另行比较 Chart.js 等图表方案，但本轮没有做同一数据和交互下的实测，不据此推荐迁移。当前更便宜的选项是继续使用已模块化的 ECharts，将其从不需要图表的页面加载路径中移走。

Pele 的适用边界仍是 Mermaid 图表引擎；它不能替换整套 md-editor-v3，也不直接替换当前的 Markmap 大纲流程。详见[先前的 Pele 调查](pele-evaluation.md)。

**4. 看起来重复、实际上不应直接删除的开发依赖**

| 依赖或组合 | 本地用途 | 建议 |
| --- | --- | --- |
| ESLint + Oxlint + eslint-plugin-oxlint | lint 脚本依次执行两套检查；配置通过插件关闭重叠规则 | 当前是有意协作，不是两个完全重复的工具；先保留 |
| Prettier + eslint-config-prettier | 独立格式化，关闭与 ESLint 冲突的格式规则 | 保留 |
| jiti | Node 下加载 eslint.config.ts 的依赖 | 不是靠业务源码直接 import 的包，不能按“零引用”删除 |
| @vitejs/plugin-vue-jsx | 实际的 SearchResultsPanel.tsx、AiMessageItem.tsx 等组件需要 JSX 编译 | 保留；除非先把实际使用的 TSX 组件改为 Vue SFC |
| Vitest + jsdom | 已有测试，配置使用 jsdom；request 测试还会导入使用 createWebHistory 的真实 router | 当前不能直接删除 jsdom；可先隔离纯函数与浏览器依赖，再考虑逐文件环境 |
| Husky | 实际 pre-commit 执行测试 | 保留 |
| npm-run-all2 | build 使用 run-p，lint 使用 run-s | 正在使用；包名带 npm 不代表项目正在用 npm 管理依赖 |
| only-allow | preinstall 执行 only-allow pnpm | 与项目必须使用 pnpm 的要求一致，保留 |
| @types/node、@vue/tsconfig、vue-tsc 等 | tsconfig、构建和类型检查使用 | 保留，另行对齐 Node 目标 |
| vite-plugin-vue-devtools | Vite 中启用的开发调试插件 | 如果团队不用该体验，可作为可选项删掉；不列为生产包优化的首要手段 |

Oxlint 官方说明支持与 ESLint 共用，并由 eslint-plugin-oxlint 关闭重叠规则；其框架文件检查仍有范围限制，因此不因为它速度快就直接删除 Vue 的 ESLint 规则链。[Oxlint 官方说明](https://oxc.rs/docs/guide/usage/linter)

ESLint 官方说明 Node 环境加载 TypeScript 配置可使用 jiti；当前仓库没有配置绕开该加载方式的 Node 原生类型剥离参数。[ESLint 配置说明](https://eslint.org/docs/latest/use/configure/configuration-files#typescript-configuration-files)、[当前配置](../../frontend/eslint.config.ts)

**5. 需要优先对齐的 Node 约束**

当前环境存在几组不一致，均来自本地配置或已安装包的 package.json：

- mise.toml 固定 Node 22.17.0；CI 和 Docker 使用 Node 22。
- 已安装 lint-staged 17.6.0 要求 Node >=22.22.1，高于 mise 固定版本。如果保留它，需要提高并统一 Node 版本；如果删除未使用的 lint-staged，则这项约束随之消失。
- 前端 engines 允许 Node 20，并允许从 22.12.0 起的 Node 22；已安装 commitlint 21.2.3 要求 >=22.12.0，ESLint 10.0.3 对 Node 22 的要求是 ^22.13.0。因此当前声明范围不能代表所有开发依赖均支持。
- 构建配置却扩展 @tsconfig/node24，@types/node 也是 24.x。即使编译通过，也不能据此证明 Node 22 支持 Node 24 类型所允许的全部 API。

建议先决定保留哪些工具，然后以实际选定的 Node 主版本统一 mise、engines、CI、Docker、类型和 tsconfig；目前围绕 Node 22 的项目，可以优先评估将类型配置对齐到 22。也可以整体选择 Node 24，但需要完整验证，不能只把类型包改成 24。[运行时固定](../../mise.toml)、[前端 engines](../../frontend/package.json)、[Node tsconfig](../../frontend/tsconfig.node.json)、[CI](../../.github/workflows/quality.yml)、[Dockerfile](../../frontend/Dockerfile)

**6. 推荐实施顺序与验证边界**

1. 确认仓库外没有调用约定后，清理 commitlint 的两个包和 lint-staged，并统一 Node 约束。
2. 处理个人中心路由懒加载、Markdown 功能入口和手动分包，重测入口静态图及真实网络请求。
3. 裁剪 OpenCC 词典，评估 Element Plus 按需引入；分别对比构建产物并验证简繁、中文 locale、暗色及消息样式。
4. 移除确认未使用的 PieChart 注册；再根据实际调试习惯决定是否保留 Vue DevTools 插件。
5. 只有性能或维护问题仍然存在时，再比较新的 UI、图表或 Markdown 库。

本次仅新增此审计报告。没有修改依赖清单、锁文件、业务代码或 CI；运行构建刷新了被忽略的 dist 等构建产物。

| 验证 | 状态 |
| --- | --- |
| 在 frontend 执行 pnpm build | 通过，退出码 0；包含既有类型检查和 Vite 构建 |
| 构建提示 | vendor 块超过项目设置的 1000 kB 警告阈值 |
| 本轮构建实际 Node | v24.19.0；没有宣称已在 mise 固定的 22.17.0 上验证 |
| 依赖引用、钩子、CI、引擎约束和产物静态图检查 | 已完成，结论和边界见上文 |
| 删除或替换后的回归、浏览器网络与性能对比 | 尚未执行，本轮没有删除或替换依赖 |

本报告不是安全漏洞扫描或完整版本升级审计；新方案的实际体积收益尚待各自实施后比较。所有外部文档于 2026-10-19 查阅，库与工具升级后应重新确认兼容条件。

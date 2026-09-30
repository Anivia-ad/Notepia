 BMad 在项目开发中的完整流程分为三个阶段：

 规划阶段（plan）

 这个阶段把想法变成可执行的计划，必需步骤是：

 1. bmad-prd（必需）创建产品需求文档，明确要做什么、为谁做、解决什么问题。
 2. bmad-architecture（必需）根据 PRD 决定技术架构和关键设计决策。
 3. bmad-create-epics-and-stories（必需）把 PRD
    和架构分解成史诗和用户故事，每个故事都有验收标准。
 4. bmad-sprint-planning（必需）检查规划完整度，生成冲刺状态文件供实施时使用。你的项目已完成这一
    步。

 可选但推荐的步骤：bmad-ux 适合界面是项目重点时使用，bmad-product-brief 或 bmad-prfaq 在 PRD
 之前可以帮助理清思路。

 实施阶段（ship）

 你的项目当前在这个阶段。核心技能是：

 1. bmad-build（必需）这是标准实施流程，包含澄清意图、规划、实施、审查、呈现五个环节。每个故事都
    通过这个流程完成。调用方式：直接说"dev lets build story X.X"或"帮我实现某某功能"。
 2. bmad-code-review（可选）在 Build 之外额外进行代码审查，适合高风险变更。
 3. bmad-walkthrough（可选）为人工审查准备的引导性讲解，说明改动的目的、重点和测试方法。
 4. bmad-qa-generate-e2e-tests（可选）为已实现的功能生成自动化测试。
 5. bmad-retrospective（可选）在史诗完成后回顾经验教训。

 随时可用（anytime）

 1. 直接打开`docs/STATUS.md` 查看当前进度；用 `python tools/progress_status.py check` 检查状态页是否过期。
 2. bmad-sprint-planning status 随时查看冲刺进度、风险和下一步建议。
 3. bmad-correct-course 当需求或方向发生重大变化时，评估影响并生成变更提案。
 4. bmad-spec 把任何输入（想法、PRD、对话记录）压缩成精简的 SPEC.md，适合新功能或独立模块。
 5. bmad-project-context 设置或刷新仓库的 AI
    代理指令（AGENTS.md），记录验证命令、约定、已知问题。

 你现在应该做什么

 你的项目已完成规划，正在实施阶段。最常用的操作是：

 直接说"帮我实现 story X.X"或描述具体要做的功能，系统会自动调用 bmad-build 完成实施流程。

 如果不确定下一步做哪个故事，说"检查冲刺状态"或"sprint status"，系统会调用 bmad-sprint-planning
 status 给出建议。

 如果需求变了，说"评估变更影响"或"correct course"，系统会分析影响范围并给出调整方案。
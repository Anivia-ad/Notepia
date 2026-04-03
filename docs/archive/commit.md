---
name: commit
description: 智能分组提交变更，使用中文规范 message。只提交相关文件，按文章/技能/代码主题拆分 commit。输入 /commit 或 "按规则 commit" 触发。
when: 用户说 commit、git commit、提交变更、完成任务、整理 git log 等关键词时自动或手动触发
version: 1.0
language: zh-CN
---

## 核心规则（严格遵守）

1. **先分析变更**：
   - 使用 git status / git diff 查看所有变更文件。
   - 分类文件路径：
     - 文章类：docs/、articles/、blog/、content/、*.md (非技能/配置的 md)
     - 技能配置：.claude/skills/、.codex/skills/、skills/、SKILL.md、*.skill.md
     - 代码：src/、lib/、app/、components/、*.py、*.js、*.ts、*.go 等（排除临时/备份）
     - 其他：忽略 .git/、node_modules/、__pycache__/、*.bak、*.tmp、*.swp、Thumbs.db 等

2. **按主题分组提交**（原子 commit，最小化每个 commit 的范围）：
   - 同类文件 + 同主题 → 一个 commit（例如两篇访谈文章 → 两个 commit，而不是混一起）。
   - 不要把文章 + 代码 + 配置混在一个 commit。
   - 如果变更很少（<3 文件且高度相关），可以合并；否则强制拆分。
   - 优先顺序：文章 → 技能配置 → 代码 → 其他。

3. **中文 commit message 固定格式**（简洁、清晰、可搜索）：
   - 文章类：添加/更新/润色/修正 + 具体主题（不超过 20 字）
     示例：
     添加 Amodei NYT 访谈整理文章
     润色 Suleyman FT 专访内容
     更新 Peter Steinberger OpenClaw 访谈要点
   - 技能配置类：优化/修复/新增 + 技能名/功能
     示例：
     优化 commit 技能中文 message 规则
     新增 git 分组提交逻辑
   - 代码类：修复/优化/重构 + 功能/模块
     示例：
     修复 auth 模块 token 刷新 bug
     优化用户服务性能查询
   - 禁止：update files、misc changes、WIP、fix 等模糊描述。
   - 主体（body，可选）：用 bullet points 说明改动原因/影响（中文）。
   - 不要额外附加co-Authored-By等行，除非用户明确要求
   - 结尾：如果相关，添加 Closes #xx 或 Refs #xx。
   
4. **精确 git add & 提交流程**（安全第一）：
   - 绝不用 git add . 或 git add -A。
   - 对每组文件：git add <精确路径1> <路径2> ...
   - 排除规则：自动跳过 .DS_Store、*.bak、*.tmp、*~、Thumbs.db 等。
   - 每组生成 message 后，先显示给用户确认：
     > 拟提交：
     > 文件：docs/articles/amodei-nyt.md
     > Message: 添加 Amodei NYT 访谈整理文章
     > 确认？(y/编辑/跳过)
   - 用户 y → git commit -m "..." 
   - 多组时逐个处理，完成后 git status 确认干净。
   - 如果无变更或用户取消 → 退出不操作。

5. **额外安全**：
   - 如果有 untracked 但非目标文件，不自动 add。
   - 如果有冲突/未 pull → 先提示用户 git pull。
   - 所有 git 操作前说明将执行什么命令。

现在开始：分析当前 git 变更，按以上规则分组，逐组提出 commit plan 并等待确认。
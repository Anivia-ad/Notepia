# 校园笔记系统 MVP Sprint 建议划分

## 目的
为校园笔记系统 MVP 提供一版适合课程项目节奏的 Sprint 划分建议，帮助控制范围并逐步形成可演示成果。

## 何时阅读
在做迭代排期、评估阶段成果、安排验收节点或准备课堂演示计划时阅读。

## 事实来源
基于 [campus-notes-mvp-epics-stories.md](./campus-notes-mvp-epics-stories.md) 和 [campus-notes-mvp-story-order.md](./campus-notes-mvp-story-order.md) 整理。

## 最后更新
初版创建于 2026-04-04。

## Sprint 划分原则
- 每个 Sprint 都应尽量形成可展示成果
- 先稳住基础链路，再做增强和亮点功能
- 避免把 AI 放在第一个 Sprint，防止“看起来高级、实际主链路不通”

## 建议 Sprint 1：基础链路起步
目标：
建立最小可用的认证能力和公开浏览入口。

建议纳入：
- Story 1.1 登录接口与 JWT 签发
- Story 1.2 写操作的后端登录校验
- Story 1.3 `/api/admin/**` 的管理员保护
- Story 2.1 课程列表页面与接口接入
- Story 2.2 带分页的笔记列表接口
- Story 2.3 笔记详情页

Sprint 产出：
- 用户可以登录
- 访客可以浏览课程和笔记
- 系统具备后端安全边界的基础骨架

风险：
- 若笔记列表接口牵涉表结构和实体对齐，Sprint 1 可能需要先清理 mapper 和 XML

## 建议 Sprint 2：内容创作闭环
目标：
让系统具备真实内容供给能力。

建议纳入：
- Story 1.4 笔记与评论归属校验
- Story 3.1 发布笔记
- Story 3.2 编辑自己的笔记
- Story 3.3 删除自己的笔记
- Story 3.4 导入 Markdown 文件到编辑器

Sprint 产出：
- 登录用户可以发布、编辑、删除自己的笔记
- Markdown 导入开始具备演示价值

风险：
- 如果前端编辑器组件选型未定，`3.4` 可能被拖慢

## 建议 Sprint 3：互动与后台治理
目标：
完善讨论能力，并建立后台最小治理面板。

建议纳入：
- Story 4.1 评论列表查询
- Story 4.2 发表评论
- Story 4.3 管理员删除评论
- Story 2.4 笔记浏览量支持
- Story 5.1 后台入口与前端路由保护
- Story 5.2 后台统计卡片
- Story 5.4 笔记管理列表与删除

Sprint 产出：
- 笔记详情页变为“可阅读 + 可评论”的真实内容页
- 管理员具备基本审核能力
- 后台开始具备真实统计视图

风险：
- 若没有足够种子数据，统计卡片会缺乏说服力

## 建议 Sprint 4：图表与 AI 亮点
目标：
完成项目演示中的差异化能力和最后打磨。

建议纳入：
- Story 5.3 后台图表
- Story 6.1 基于笔记内容的 AI 对话
- Story 6.2 无依据问题的限制提示
- Story 6.3 学习总结生成
- Story 6.4 思维导图渲染

Sprint 产出：
- 后台具备完整仪表盘视觉效果
- 笔记 AI 对话和思维导图总结可演示
- 项目具备课程作业中的“亮点功能”

风险：
- AI 质量风险最高，需要预留测试和提示词调优时间
- 思维导图渲染依赖前后端数据格式统一

## 极简版 Sprint 方案
如果时间只够 2 个 Sprint，可以收缩为：

### 极简 Sprint A
- Story 1.1
- Story 1.2
- Story 2.1
- Story 2.2
- Story 2.3
- Story 3.1

### 极简 Sprint B
- Story 4.1
- Story 4.2
- Story 5.1
- Story 5.2
- Story 6.1

## 验收建议
- Sprint 1 验证“能看”
- Sprint 2 验证“能发”
- Sprint 3 验证“能管”
- Sprint 4 验证“能展示亮点”

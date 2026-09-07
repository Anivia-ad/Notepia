# 前端页面与页面状态设计清单

## 目的

本文列出 Notepia 前端做设计稿时需要覆盖的页面与页面状态。凡是会明显改变页面呈现的状态都单独计入，例如评论区“暂无评论”和“已有评论列表”按两个设计状态处理。

## 来源

基于 `frontend/src/router/index.ts`、`frontend/src/views/**` 和 `frontend/src/components/**` 中关键有状态组件整理。

## 概览

- 路由级页面：20 个，包含 `/` 与 `/admin` 两个重定向入口。
- 需要准备的设计状态：约 132 个。
- 后台页面仍保留在现有 Vue 项目内，不单独拆后台前端。
- 顶部栏、弹窗、浮窗、加载态、空态、错误态都单独计数，因为它们影响真实用户流程。

## 路由级页面

| 完成 | 编号 | 模块 | 路由 | 页面 | 权限 | 来源 |
| --- | --- | --- | --- | --- | --- | --- |
| ✅ | 1 | 首页 | `/` | 重定向到课程广场 | 公开访问 | `frontend/src/router/index.ts` |
| ✅ | 2 | 认证 | `/login` | 用户登录 | 仅未登录用户可访问 | `frontend/src/views/auth/LoginView.vue` |
| ✅ | 3 | 认证 | `/register` | 用户注册 | 仅未登录用户可访问 | `frontend/src/views/auth/RegisterView.vue` |
| ✅ | 4 | 认证 | `/reset-password` | 重置密码 | 仅未登录用户可访问 | `frontend/src/views/auth/ResetPasswordView.vue` |
| ✅ | 5 | 认证 | `/oauth/callback` | GitHub 第三方登录回调 | 仅未登录用户可访问 | `frontend/src/views/auth/OAuthCallbackView.vue` |
| ✅ | 6 | 课程 | `/courses` | 课程广场 | 公开访问 | `frontend/src/views/courses/CourseListView.vue` |
| ✅ | 7 | 笔记 | `/notes` | 笔记广场 / 按课程筛选笔记 | 公开访问 | `frontend/src/views/notes/NoteListView.vue` |
| ✅ | 8 | 笔记 | `/notes/:id` | 笔记详情 | 公开访问 | `frontend/src/views/notes/NoteDetailView.vue` |
| [ ] | 9 | 笔记 | `/note/publish` | 发布笔记 | 需要登录 | `frontend/src/views/notes/NotePublishView.vue` |
| [ ] | 10 | 笔记 | `/notes/:id/edit` | 编辑笔记 | 需要登录 | `frontend/src/views/notes/NoteEditView.vue` |
| ✅ | 11 | 用户 | `/user/personal-center` | 个人中心 | 需要登录 | `frontend/src/views/user/PersonalCenter.vue` |
| [ ] | 12 | 用户 | `/user/update` | 修改个人信息 | 需要登录 | `frontend/src/views/user/UpdateView.vue` |
| [ ] | 13 | 用户 | `/user/my-notes` | 某课程下我的笔记 | 需要登录 | `frontend/src/views/user/MyCourseNotes.vue` |
| ✅ | 14 | 用户 | `/user/security` | 安全设置 | 需要登录 | `frontend/src/views/user/SecuritySettings.vue` |
| ✅ | 15 | 后台 | `/admin/login` | 管理员登录 | 仅未登录管理员可访问 | `frontend/src/views/admin/AdminLoginView.vue` |
| [ ] | 16 | 后台 | `/admin` | 重定向到后台数据概览 | 需要管理员权限 | `frontend/src/router/index.ts` |
| ✅ | 17 | 后台 | `/admin/dashboard` | 后台数据概览 | 需要管理员权限 | `frontend/src/views/admin/DashboardView.vue` |
| ✅ | 18 | 后台 | `/admin/notes` | 后台笔记管理 | 需要管理员权限 | `frontend/src/views/admin/AdminNotesView.vue` |
| ✅ | 19 | 后台 | `/admin/comments` | 后台评论管理 | 需要管理员权限 | `frontend/src/views/admin/AdminCommentsView.vue` |
| ✅ | 20 | 后台 | `/admin/courses` | 后台课程管理 | 需要管理员权限 | `frontend/src/views/admin/AdminCoursesView.vue` |

## 公共壳层与全局状态

| 编号 | 区域 | 需设计状态 | 说明 | 来源 |
| --- | --- | --- | --- | --- |
| G1 | Public top bar | Logged-out navigation | Shows course/note links, search, login entry, floating tools. | `frontend/src/App.vue` |
| G2 | Public top bar | Logged-in navigation | Adds publish-note entry and user dropdown. | `frontend/src/App.vue` |
| G3 | User dropdown | Profile / logout menu open | Click state from avatar area. | `frontend/src/App.vue` |
| G4 | Global search | Input focused with keyword, loading | Panel says search is in progress. | `frontend/src/components/GlobalNoteSearch.vue` |
| G5 | Global search | Search error | Error text in dropdown panel. | `frontend/src/components/GlobalNoteSearch.vue` |
| G6 | Global search | No result | Empty text inside dropdown panel. | `frontend/src/components/GlobalNoteSearch.vue` |
| G7 | Global search | Results list | Up to 6 results with title, author/course, snippet. | `frontend/src/components/GlobalNoteSearch.vue` |
| G8 | Global search | Results with pagination | Compact pagination appears when total exceeds page size. | `frontend/src/components/GlobalNoteSearch.vue` |
| G9 | Floating tools | Back-to-top visible | Appears after scroll threshold. | `frontend/src/components/AppFloatingTools.vue` |
| G10 | Floating tools | Chinese mode toggle | Simplified/traditional mode switch. | `frontend/src/components/AppFloatingTools.vue` |
| G11 | Floating tools | Light/dark theme toggle | Theme state changes global visual treatment. | `frontend/src/components/AppFloatingTools.vue` |

## 认证页面

| 编号 | 页面 | 需设计状态 | 说明 | 来源 |
| --- | --- | --- | --- | --- |
| A1 | User login | Default form | Username/password, GitHub login, reset password, register link. | `frontend/src/views/auth/LoginView.vue` |
| A2 | User login | Form validation errors | Required account/password errors. | `frontend/src/views/auth/LoginView.vue` |
| A3 | User login | Submitting | Login button loading. | `frontend/src/views/auth/LoginView.vue` |
| A4 | User login | Non-admin tries admin redirect | Error message then redirect to course page. | `frontend/src/views/auth/LoginView.vue` |
| A5 | Register | Default form | Account, email, password, email code, confirm password. | `frontend/src/views/auth/RegisterView.vue` |
| A6 | Register | Sending code | Verification button loading. | `frontend/src/views/auth/RegisterView.vue` |
| A7 | Register | Code countdown | Button disabled with countdown text. | `frontend/src/views/auth/RegisterView.vue` |
| A8 | Register | Validation errors | Email, password length, code and confirm-password errors. | `frontend/src/views/auth/RegisterView.vue` |
| A9 | Register | Submitting | Register button loading. | `frontend/src/views/auth/RegisterView.vue` |
| A10 | Reset password | Default form | Email, code, new password, confirm password. | `frontend/src/views/auth/ResetPasswordView.vue` |
| A11 | Reset password | Sending code / countdown | Same email-code interaction as registration. | `frontend/src/views/auth/ResetPasswordView.vue` |
| A12 | Reset password | Validation or submit error | Field errors and request error message. | `frontend/src/views/auth/ResetPasswordView.vue` |
| A13 | OAuth callback | Processing | Centered syncing status card. | `frontend/src/views/auth/OAuthCallbackView.vue` |
| A14 | OAuth callback | Missing or invalid ticket | Error toast then back to login. | `frontend/src/views/auth/OAuthCallbackView.vue` |
| A15 | Admin login | Default form | Admin account and password. | `frontend/src/views/admin/AdminLoginView.vue` |
| A16 | Admin login | Validation / loading / no permission | Required-field errors, loading button, non-admin rejection. | `frontend/src/views/admin/AdminLoginView.vue` |

## 课程与笔记浏览

| 编号 | 页面 | 需设计状态 | 说明 | 来源 |
| --- | --- | --- | --- | --- |
| C1 | Course plaza | Loading | Skeleton list. | `frontend/src/views/courses/CourseListView.vue` |
| C2 | Course plaza | Error | Alert above content. | `frontend/src/views/courses/CourseListView.vue` |
| C3 | Course plaza | Empty | `暂无课程`. | `frontend/src/views/courses/CourseListView.vue` |
| C4 | Course plaza | Course grid | Cards with course name, department, view-notes action. | `frontend/src/views/courses/CourseListView.vue` |
| N1 | Note plaza | All notes | Header says note plaza; paginated note cards. | `frontend/src/views/notes/NoteListView.vue` |
| N2 | Note plaza | Course-filtered notes | Header changes to course notes via `courseId`. | `frontend/src/views/notes/NoteListView.vue` |
| N3 | Note plaza | Loading | Skeleton. | `frontend/src/views/notes/NoteListView.vue` |
| N4 | Note plaza | Error | Alert and no list. | `frontend/src/views/notes/NoteListView.vue` |
| N5 | Note plaza | Empty | `暂无笔记`. | `frontend/src/views/notes/NoteListView.vue` |
| N6 | Note plaza | Pagination | Page size and page controls. | `frontend/src/views/notes/NoteListView.vue` |
| N7 | Note detail | Loading | Detail skeleton. | `frontend/src/views/notes/NoteDetailView.vue` |
| N8 | Note detail | Error / invalid note | Error alert, such as note missing. | `frontend/src/views/notes/NoteDetailView.vue` |
| N9 | Note detail | Empty body | Note metadata shown, content area says body is empty. | `frontend/src/views/notes/NoteDetailView.vue` |
| N10 | Note detail | Markdown content | Metadata, rendered Markdown, comments, AI panel. | `frontend/src/views/notes/NoteDetailView.vue` |

## 评论区

| 编号 | 页面区域 | 需设计状态 | 说明 | 来源 |
| --- | --- | --- | --- | --- |
| CM1 | Note detail comments | Logged out | Info alert: login required to comment. | `frontend/src/components/notes/NoteCommentsSection.vue` |
| CM2 | Note detail comments | Logged in editor | Textarea, word limit, submit button, current user. | `frontend/src/components/notes/NoteCommentsSection.vue` |
| CM3 | Note detail comments | Submitting comment | Submit button loading. | `frontend/src/components/notes/NoteCommentsSection.vue` |
| CM4 | Note detail comments | Loading list | Skeleton under editor/login tip. | `frontend/src/components/notes/NoteCommentsSection.vue` |
| CM5 | Note detail comments | Load error | Error alert. | `frontend/src/components/notes/NoteCommentsSection.vue` |
| CM6 | Note detail comments | No comments | Empty state: first-comment prompt. | `frontend/src/components/notes/NoteCommentsSection.vue` |
| CM7 | Note detail comments | Has comments | Comment cards with author, time, content. | `frontend/src/components/notes/NoteCommentsSection.vue` |

## 发布与编辑笔记

| 编号 | 页面 | 需设计状态 | 说明 | 来源 |
| --- | --- | --- | --- | --- |
| P1 | Publish note | Default form | Title, course select, Markdown import area, editor, actions. | `frontend/src/views/notes/NotePublishView.vue` |
| P2 | Publish note | Course select loading | Course dropdown loading state. | `frontend/src/views/notes/NotePublishView.vue` |
| P3 | Publish note | Draft restored | Success toast after local draft restore. | `frontend/src/views/notes/NotePublishView.vue` |
| P4 | Publish note | Markdown drag hover | Import zone `is-dragging`. | `frontend/src/views/notes/NotePublishView.vue` |
| P5 | Publish note | Importing Markdown | Import area says file is being read. | `frontend/src/views/notes/NotePublishView.vue` |
| P6 | Publish note | Imported file | Import area shows imported filename. | `frontend/src/views/notes/NotePublishView.vue` |
| P7 | Publish note | Import error | Invalid extension, empty file, or read failure toast. | `frontend/src/views/notes/NotePublishView.vue` |
| P8 | Publish note | Validation errors | Missing title/course/body, title max length. | `frontend/src/views/notes/NotePublishView.vue` |
| P9 | Publish note | Submitting | Publish button loading. | `frontend/src/views/notes/NotePublishView.vue` |
| E1 | Edit note | Loading | Skeleton. | `frontend/src/views/notes/NoteEditView.vue` |
| E2 | Edit note | Error | Missing note, load failure, or not own note. | `frontend/src/views/notes/NoteEditView.vue` |
| E3 | Edit note | Form loaded | Pre-filled title, course, Markdown editor. | `frontend/src/views/notes/NoteEditView.vue` |
| E4 | Edit note | Saving | Save button loading. | `frontend/src/views/notes/NoteEditView.vue` |

## AI 学习助手

| 编号 | 页面区域 | 需设计状态 | 说明 | 来源 |
| --- | --- | --- | --- | --- |
| AI1 | AI panel | Minimized launcher | Floating AI button. | `frontend/src/components/notes/NoteAiPanel.vue` |
| AI2 | AI panel | Expanded, logged out | Info alert and disabled new-session action. | `frontend/src/components/notes/NoteAiPanel.vue` |
| AI3 | AI panel | Chat tab, session loading | Session skeleton. | `frontend/src/components/notes/NoteAiSessionList.vue` |
| AI4 | AI panel | Chat tab, no sessions | Empty session list. | `frontend/src/components/notes/NoteAiSessionList.vue` |
| AI5 | AI panel | Chat tab, session list | Active session, message count, delete action. | `frontend/src/components/notes/NoteAiSessionList.vue` |
| AI6 | AI panel | Chat tab, no active session | Message area prompts user to create a session. | `frontend/src/components/notes/NoteAiMessageList.vue` |
| AI7 | AI panel | Chat tab, active session no messages | Prompt to ask around the note. | `frontend/src/components/notes/NoteAiMessageList.vue` |
| AI8 | AI panel | Chat tab, messages | User bubbles and AI Markdown responses. | `frontend/src/components/notes/NoteAiMessageList.vue` |
| AI9 | AI panel | Chat tab, streaming | Composer disabled/loading and pending AI answer. | `frontend/src/components/notes/NoteAiPanel.vue` |
| AI10 | AI panel | Chat tab, error | Error alert above session/message areas. | `frontend/src/components/notes/NoteAiPanel.vue` |
| AI11 | Mind map tab | Logged out | Info alert. | `frontend/src/components/notes/NoteMindmapPanel.vue` |
| AI12 | Mind map tab | Idle | Placeholder asks user to generate. | `frontend/src/components/notes/NoteMindmapPanel.vue` |
| AI13 | Mind map tab | Generating | Loading icon and text. | `frontend/src/components/notes/NoteMindmapPanel.vue` |
| AI14 | Mind map tab | Failed | Error alert. | `frontend/src/components/notes/NoteMindmapPanel.vue` |
| AI15 | Mind map tab | Success | Rendered Markmap SVG with regenerate button. | `frontend/src/components/notes/NoteMindmapPanel.vue` |

## 用户中心

| 编号 | 页面 | 需设计状态 | 说明 | 来源 |
| --- | --- | --- | --- | --- |
| U1 | Personal center | Header with user data | Avatar, email, role, note/view stats, edit/security actions. | `frontend/src/components/personal/PersonalHeader.vue` |
| U2 | Personal center | Home tab loading | My-notes skeleton. | `frontend/src/components/personal/UserNotesPanel.vue` |
| U3 | Personal center | Home tab no notes | Empty state: no published notes. | `frontend/src/components/personal/UserNotesPanel.vue` |
| U4 | Personal center | Home tab search no result | Empty state: no matching notes. | `frontend/src/components/personal/UserNotesPanel.vue` |
| U5 | Personal center | Home tab note cards | View/edit/delete actions. | `frontend/src/components/personal/UserNotesPanel.vue` |
| U6 | Personal center | Delete own note confirm | Confirmation dialog before delete. | `frontend/src/views/user/PersonalCenter.vue` |
| U7 | Personal center | Detail data no chart | Empty state when no notes exist. | `frontend/src/components/personal/UserCourseShareChart.vue` |
| U8 | Personal center | Detail data charts | Summary cards and two course charts. | `frontend/src/components/personal/UserCourseShareChart.vue` |
| U9 | Personal center | Collections loading | Skeleton. | `frontend/src/components/personal/UserCollectionsPanel.vue` |
| U10 | Personal center | Collections empty | Empty state when user has no notes. | `frontend/src/components/personal/UserCollectionsPanel.vue` |
| U11 | Personal center | Collections search no result | Empty state when course search misses. | `frontend/src/components/personal/UserCollectionsPanel.vue` |
| U12 | Personal center | Collections grid | Course collection cards with note count and views. | `frontend/src/components/personal/UserCollectionsPanel.vue` |
| U13 | Edit profile | Loading | Skeleton. | `frontend/src/views/user/UpdateView.vue` |
| U14 | Edit profile | Error | Profile load error alert. | `frontend/src/views/user/UpdateView.vue` |
| U15 | Edit profile | Default form | Avatar preview, nickname, bio, disabled username. | `frontend/src/views/user/UpdateView.vue` |
| U16 | Edit profile | Avatar placeholder / image preview | Different avatar display states. | `frontend/src/views/user/UpdateView.vue` |
| U17 | Edit profile | Invalid avatar | Non-image or file larger than 2 MB toast. | `frontend/src/views/user/UpdateView.vue` |
| U18 | Edit profile | Submitting | Save button loading. | `frontend/src/views/user/UpdateView.vue` |
| U19 | My course notes | Missing course parameter | Error alert. | `frontend/src/views/user/MyCourseNotes.vue` |
| U20 | My course notes | Loading | Skeleton. | `frontend/src/views/user/MyCourseNotes.vue` |
| U21 | My course notes | Empty course notes | User has no notes under this course. | `frontend/src/views/user/MyCourseNotes.vue` |
| U22 | My course notes | Search no result | Empty state for unmatched title keyword. | `frontend/src/views/user/MyCourseNotes.vue` |
| U23 | My course notes | Note grid | Cards with edit/delete, publish-course-note action. | `frontend/src/views/user/MyCourseNotes.vue` |
| U24 | Security settings | Loading | Skeleton. | `frontend/src/views/user/SecuritySettings.vue` |
| U25 | Security settings | Error | Profile load error alert. | `frontend/src/views/user/SecuritySettings.vue` |
| U26 | Security settings | Password change form | Current password, new password, email code. | `frontend/src/views/user/SecuritySettings.vue` |
| U27 | Security settings | Code sending/countdown | Send-code loading and countdown. | `frontend/src/views/user/SecuritySettings.vue` |
| U28 | Security settings | Account info card | Username, email, register and login time. | `frontend/src/views/user/SecuritySettings.vue` |
| U29 | Security settings | Delete account dialog | Password confirmation modal. | `frontend/src/views/user/SecuritySettings.vue` |
| U30 | Security settings | Deleting account | Dialog confirm button loading. | `frontend/src/views/user/SecuritySettings.vue` |

## 后台管理

| 编号 | 页面 | 需设计状态 | 说明 | 来源 |
| --- | --- | --- | --- | --- |
| AD1 | Admin layout | Default shell | Sidebar, top header, active menu, logout. | `frontend/src/views/admin/AdminLayout.vue` |
| AD2 | Admin dashboard | Loading each dashboard block | Overview, timeline, top users, health blocks can load separately. | `frontend/src/views/admin/DashboardView.vue` |
| AD3 | Admin dashboard | Aggregated error | Error alert combines failed dashboard sections. | `frontend/src/views/admin/DashboardView.vue` |
| AD4 | Admin dashboard | KPI and charts | Stats cards, timeline chart, top-user chart, course chart, health cards. | `frontend/src/views/admin/DashboardView.vue` |
| AD5 | Admin dashboard | Empty chart states | Timeline, top users, course distribution, health blocks each have empty states. | `frontend/src/views/admin/DashboardView.vue` |
| AD6 | Admin notes | Filter form | Course and author filters, selected filter summary. | `frontend/src/views/admin/AdminNotesView.vue` |
| AD7 | Admin notes | Table loading | `el-table` loading. | `frontend/src/views/admin/AdminNotesView.vue` |
| AD8 | Admin notes | Empty table | `暂无笔记数据`. | `frontend/src/views/admin/AdminNotesView.vue` |
| AD9 | Admin notes | Table with pagination | Note list and page controls. | `frontend/src/views/admin/AdminNotesView.vue` |
| AD10 | Admin notes | Delete confirmation/loading | Confirm dialog and row delete loading. | `frontend/src/views/admin/AdminNotesView.vue` |
| AD11 | Admin comments | Filter form | Note-title selector with allow-create search. | `frontend/src/views/admin/AdminCommentsView.vue` |
| AD12 | Admin comments | Loading table/options | Comment table loading and note-title option loading fallback. | `frontend/src/views/admin/AdminCommentsView.vue` |
| AD13 | Admin comments | Load error | Error alert with reload link and failed empty text. | `frontend/src/views/admin/AdminCommentsView.vue` |
| AD14 | Admin comments | Empty table | `暂无评论数据`. | `frontend/src/views/admin/AdminCommentsView.vue` |
| AD15 | Admin comments | Table with pagination | Comment list and page controls. | `frontend/src/views/admin/AdminCommentsView.vue` |
| AD16 | Admin comments | Delete confirmation/loading | Confirm dialog and row delete loading. | `frontend/src/views/admin/AdminCommentsView.vue` |
| AD17 | Admin courses | Filter form | Course-name search, add-course button, batch-mode toggle. | `frontend/src/views/admin/AdminCoursesView.vue` |
| AD18 | Admin courses | Table loading | `el-table` loading. | `frontend/src/views/admin/AdminCoursesView.vue` |
| AD19 | Admin courses | Empty table | `暂无课程数据`. | `frontend/src/views/admin/AdminCoursesView.vue` |
| AD20 | Admin courses | Normal table | Course rows with edit/delete actions and pagination. | `frontend/src/views/admin/AdminCoursesView.vue` |
| AD21 | Admin courses | Add course dialog | Name and department fields, department loading/empty state. | `frontend/src/views/admin/AdminCoursesView.vue` |
| AD22 | Admin courses | Edit course dialog | Pre-filled form and submit loading. | `frontend/src/views/admin/AdminCoursesView.vue` |
| AD23 | Admin courses | Single delete confirmation | Confirm dialog and success/error messages. | `frontend/src/views/admin/AdminCoursesView.vue` |
| AD24 | Admin courses | Batch mode no selection | Selection column visible, delete-selected disabled. | `frontend/src/views/admin/AdminCoursesView.vue` |
| AD25 | Admin courses | Batch mode with selection | Delete-selected count and confirmation dialog. | `frontend/src/views/admin/AdminCoursesView.vue` |
| AD26 | Admin courses | Batch delete partial failure | Success/warning/error toast states. | `frontend/src/views/admin/AdminCoursesView.vue` |

## 设计优先级建议

1. 核心演示链路：登录、课程广场、笔记广场、笔记详情与评论、发布笔记、AI 面板。
2. 用户管理链路：个人中心、修改资料、安全设置、我的课程笔记。
3. 后台链路：后台登录、数据概览、笔记管理、评论管理、课程管理。
4. 共享状态：全局搜索、顶部栏登录状态、弹窗、空态、加载态、错误态。

## 备注

- `frontend/demo/` 下的静态文件属于原型资产，不计入当前正式 Vue 路由页面。
- 前端路由守卫只负责体验，`/api/admin/**` 仍必须依赖后端权限校验。
- 如果后续单独设计移动端稿，在流程和信息架构不变时，按这些状态的响应式变体处理，不另算新页面。

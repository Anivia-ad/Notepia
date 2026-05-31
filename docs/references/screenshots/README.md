# 测试报告截图目录

> 本目录用于存放 `docs/references/testing-report.md` 引用的所有测试证据截图。

## 目录约定

按 Epic 分子目录：

```
screenshots/
├── epic-1-auth/        # 认证与授权
├── epic-2-browse/      # 公开浏览
├── epic-3-notes/       # 笔记 CRUD + 导入
├── epic-4-comments/    # 评论
├── epic-5-admin/       # 后台
├── epic-6-ai/          # AI 学习助手
└── epic-7-misc/        # 后台增强 + 异常处理
```

## 命名规则

`<storyID>-<功能>-<工具>-<场景>.png`

例：

- `1.1-login-apifox-success.png` — Story 1.1 登录接口 ApiFox 正常路径
- `1.1-login-page-wrong.png` — Story 1.1 登录页面密码错误
- `5.3-admin-delete-note-apifox-403.png` — Story 5.3 学生角色访问被拒

## 工具枚举

- `apifox` — ApiFox 接口测试截图
- `page` — 浏览器页面截图
- `console` — 浏览器开发者工具截图
- `db` — 数据库验证截图（如评论删除后表中行数变化）

## 状态

当前为占位目录，截图待补。

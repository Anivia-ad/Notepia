# 架构与技术决策知识库 (Architecture Decision Records)

本文档是系统技术选型与重大架构决策的统一索引目录。决策文档按照业务领域分目录收敛归档，静态资源图片统一隔离在对应域的 `assets/` 目录下。

## 目录结构索引

```
docs/决策/
├── README.md                      # 决策库总览与快速导航
├── wechat/                        # 微信生态与公众号能力
│   ├── wechat-token-verification-architecture.md
│   ├── wechat-custom-menu-architecture-and-design.md
│   └── assets/
│       ├── wechat-token-verification-class-diagram.png
│       └── wechat-token-verification-sequence-diagram.png
├── ai/                            # AI 研讨、向量检索与 RAG 架构
│   ├── similar-notes-embedding-and-vector-storage.md
│   └── assets/
│       └── RAG.jpg
├── auth/                          # 认证体系与多平台扩展
│   └── oauth-login-strategy.md
└── database/                      # 数据库设计与数据治理
    └── database-optimization-and-account-anonymization.md
```

## 决策矩阵一览

| 领域分类 | 决策文档 | 决策日期 | 状态 | 核心决策要点 |
| :--- | :--- | :---: | :---: | :--- |
| **微信生态** | [服务器配置与 Token 验签架构](./wechat/wechat-token-verification-architecture.md) | 2026-11-03 | ✅ 已实施 | 引入 WxJava (weixin-java-mp:4.7.0) 作为技术底座；实现 GET 接口标准验签；为后续模板消息、客服、菜单及网页授权建立统一架构。 |
| **微信生态** | [公众号自定义菜单规划与架构设计](./wechat/wechat-custom-menu-architecture-and-design.md) | 2026-11-03 | 📋 方案确定 | 规划“发现笔记”、“AI助学”、“我的服务”三栏式菜单树；定义 EventKey 契约与 WxJava 声明式发布；制定 5 秒异步响应与兜底机制。 |
| **AI 研讨** | [相似笔记嵌入与向量存储选型](./ai/similar-notes-embedding-and-vector-storage.md) | 2026-11-02 | 📋 方案确定 | 必须引入向量嵌入模型；采用 Python 进程内轻量嵌入式存储（ChromaDB 嵌入模式），不引入重量级向量数据库集群；写入期预计算，查询期动态测距。 |
| **认证与安全** | [多平台 OAuth 登录策略模式重构](./auth/oauth-login-strategy.md) | 2026-10-15 | ✅ 已实施 | 采用经典策略模式重构 OAuth 登录体系；通过注册表和不可变上下文隔离平台差异；公共登录服务统一管理账号映射与 JWT 签发。 |
| **数据库** | [数据库深度优化与账号匿名化](./database/database-optimization-and-account-anonymization.md) | 2026-10-14 | ✅ 已实施 | 联合索引与读写视图优化；账号注销匿名化保留笔记关联数据；对齐数据隐私合规标准。 |

## 各领域说明

### 1. 微信生态 (`wechat/`)
收敛微信公众平台、测试号接入、网页授权、模板消息、客服消息及菜单相关的架构设计与时序规范。静态 UML 图片统一存放于 `wechat/assets/`。

### 2. AI 研讨与知识导航 (`ai/`)
收敛系统 AI 大模型、向量化检索、切片策略、Prompt 体系及 RAG 相关选型决策。参考流程图存放于 `ai/assets/`。

### 3. 认证与多平台体系 (`auth/`)
收敛第三方登录（OAuth2）、双端 JWT 鉴权及 RBAC 角色体系的演进决策。

### 4. 数据库与数据治理 (`database/`)
收敛表结构优化、索引设计、历史数据归档与账号注销合规决策。

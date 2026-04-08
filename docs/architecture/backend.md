# 后端架构

## 目的
记录当前后端实现形态，以及后续后端工作应遵循的分层规则。

## 何时阅读
在新增控制器、Mapper、Service、拦截器、异常处理器或 SQL 较重的功能前先读这里。

## 事实来源
整理自 `backend/src/main/java`、`backend/src/main/resources` 和当前 mapper XML 文件。

## 最后更新
`/docs` 文档体系已于 2026-03-26 按 agent-first 方式重构。

## 当前后端技术栈
- Java 17+
- `org.backend` 包下的 Spring Boot 应用
- 使用 XML Mapper 的 MyBatis
- 通过环境变量配置的 MySQL 数据源
- 统一的 `Result` 响应包装

## 目标后端方向
- 持续使用 Java + Spring Boot + MyBatis 作为核心服务栈。
- 当 AI 笔记问答与总结流程落地时，再引入 Spring AI。
- 笔记查询、归属校验和统计查询继续放在正常的 Service 与 MyBatis 层中。
- AI 编排建立在笔记内容之上，而不是取代现有持久化和 API 层。

## 当前包结构
- `controller/`
- `entity/`
- `mapper/`
- `service/`
- `service/impl/`

## 当前已落地流程
- `GET /api/course`
- Controller：`CourseController`
- Service：`CourseService` 与 `CourseServiceImpl`
- Mapper：`CourseMapper`
- SQL：`CourseMapper.xml`

## 配置事实
- MyBatis `map-underscore-to-camel-case: true`
- 数据源指向 MySQL schema `notes`
- 尽管当前没有文件上传 API，multipart 上传限制已经配置好

## 期望分层
- `entity`：适合持久化和传输的领域对象
- `mapper` + XML：数据库访问与复杂 SQL
- `service`：业务规则、归属校验与流程编排
- `controller`：HTTP 映射与响应整形

## 后续工作规则
- 联表、审核类查询和统计聚合优先写在 XML 中。
- 登录校验、管理员校验和归属校验不能放到只在前端生效的层里。
- 异常处理和拦截器应作为后端基础设施引入，不要在控制器里重复同一逻辑。
- 只要公开后端行为变化，就同步更新 API 文档和生成型 schema 快照。

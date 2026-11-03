# 验证码功能技术报告

## 结论

当前项目验证码功能已经落地，类型是邮箱验证码，不是图形验证码。它服务于注册、找回密码、登录后修改密码、登录后修改邮箱四类场景，后端用 Redis 保存验证码和发送冷却标记，用 JavaMailSender 发邮件；SMTP 未配置时会把验证码输出到后端日志，便于本地开发调试。

## 核心实现位置

- 后端发送入口：`backend/src/main/java/org/backend/controller/VerificationController.java`
- 验证码服务接口：`backend/src/main/java/org/backend/service/EmailVerificationService.java`
- Redis 与邮件实现：`backend/src/main/java/org/backend/service/impl/EmailVerificationServiceImpl.java`
- 验证码用途枚举：`backend/src/main/java/org/backend/enums/VerificationPurpose.java`
- 业务消费位置：`backend/src/main/java/org/backend/service/impl/UserServiceImpl.java`
- 前端 API 封装：`frontend/src/api/user.ts`
- 接口文档：`docs/references/api-contracts.md`

## 设计模型

验证码按 `purpose + userId + email` 绑定业务场景。

| 用途 | 是否登录 | 目标邮箱来源 | 业务约束 |
| --- | --- | --- | --- |
| `REGISTER` | 否 | 前端填写邮箱 | 邮箱必须未注册 |
| `PASSWORD_RESET` | 否 | 前端填写邮箱 | 邮箱必须已注册 |
| `PASSWORD_CHANGE` | 是 | 当前登录用户绑定邮箱 | 忽略前端邮箱 |
| `EMAIL_CHANGE` | 是 | 前端填写新邮箱 | 新邮箱未被占用，且不同于当前邮箱 |

这套设计避免了验证码只按邮箱保存导致的跨场景复用问题。比如注册验证码不能拿去重置密码，修改邮箱验证码也会绑定当前用户 ID。

## 接口设计

发送验证码只有一个控制器方法，但映射两个路径：

```java
@PostMapping({"/verification/send-code", "/user/verification/send-code"})
```

前端根据用途选择路径：

- `/api/verification/send-code`：注册、找回密码，公开访问。
- `/api/user/verification/send-code`：修改密码、修改邮箱，需要登录。

这一点与拦截器配置一致：`WebConfig` 会拦截 `/api/user/**`，只排除登录、注册、重置密码。

## 存储设计

实现里定义了两个 Redis key 前缀：

```text
notepia:verification:code:
notepia:verification:cooldown:
```

验证码 TTL 是 5 分钟，发送冷却 TTL 是 1 分钟。

key 形态大致是：

```text
notepia:verification:code:{purpose}:{email}
notepia:verification:code:{purpose}:{userId}:{email}
notepia:verification:cooldown:{purpose}:{email}
notepia:verification:cooldown:{purpose}:{userId}:{email}
```

有 `userId` 的场景用于登录后安全操作，安全边界更清晰。

## 发送流程

1. 前端判断验证码场景。

   前端调用 `sendVerificationCode(purpose, email?)`。如果是注册或找回密码，走公开接口 `/api/verification/send-code`；如果是修改密码或修改邮箱，走登录接口 `/api/user/verification/send-code`。

2. 后端解析验证码目标。

   `VerificationController` 根据 `purpose` 判断验证码应该发给谁：

   - 注册：发给用户填写的新邮箱，并检查邮箱未注册。
   - 找回密码：发给用户填写的邮箱，并检查邮箱已注册。
   - 修改密码：发给当前登录用户绑定邮箱，不信任前端传入邮箱。
   - 修改邮箱：发给新邮箱，并检查新邮箱未被占用。

3. 验证码服务检查冷却时间。

   `EmailVerificationServiceImpl` 先查 Redis 冷却 key。如果 1 分钟内已经发过，就返回“发送过于频繁”，避免同一场景下重复发信。

4. 生成并发送验证码。

   后端生成 6 位数字验证码。SMTP 配置完整时发送邮件；如果邮件服务没配置，就把验证码打印到后端日志，方便本地开发。

5. 写入 Redis。

   后端写两个 key：

   - 验证码 key：保存验证码，有效期 5 分钟。
   - 冷却 key：保存发送冷却标记，有效期 1 分钟。

发送完成后，前端只知道“验证码已发送”，不会拿到验证码内容。

## 校验与消费流程

项目没有暴露独立的校验验证码接口。验证码只在真实业务接口内部校验和消费：

1. 用户提交业务表单。

   用户输入验证码后，并不是调用单独的校验验证码接口，而是直接提交注册、找回密码、修改密码或修改邮箱接口。

2. 业务服务先校验前置条件。

   例如：

   - 注册：用户名、邮箱不能重复。
   - 修改密码：旧密码必须正确。
   - 修改邮箱：新邮箱必须未被占用。
   - 找回密码：邮箱必须存在。

3. 校验验证码。

   `UserServiceImpl` 调用 `emailVerificationService.checkCode(...)`。验证码服务根据同样的 `purpose + userId + email` 组合去 Redis 读取验证码：

   - Redis 没有值：说明没发送过或已过期。
   - Redis 有值但不相等：验证码错误。
   - Redis 有值且相等：验证码通过。

4. 执行业务写入。

   验证码通过后才真正写数据库，比如创建用户、更新密码、更新邮箱。

5. 消费验证码。

   只有数据库写入成功后，才调用 `consumeCode(...)` 删除 Redis 里的验证码 key。这样验证码只能成功使用一次。

6. 失败时不消费验证码。

   如果验证码正确但后续业务写入失败，验证码不会被提前删除。这样可以避免用户因为数据库异常、事务失败等问题丢掉仍然有效的验证码。

核心思想是：发送时绑定场景，校验时按同一场景读取，业务成功后才删除验证码。

## 简化时序图

```mermaid

sequenceDiagram
    autonumber
    actor U as 用户
    participant FE as 前端页面
    participant API as 后端接口
    participant VS as 验证码服务
    participant R as Redis
    participant Mail as 邮件服务
    participant Biz as 业务服务

    U->>FE: 点击发送验证码
    activate FE
    FE->>API: 请求发送验证码
    activate API
    API->>VS: 生成并发送验证码
    activate VS
    VS->>R: 检查冷却并保存验证码
    VS->>Mail: 发送邮箱验证码
    VS-->>API: 发送完成
    deactivate VS
    API-->>FE: 返回发送结果
    deactivate API
    FE-->>U: 提示查收邮件
    deactivate FE

    U->>FE: 输入验证码并提交表单
    activate FE
    FE->>API: 提交业务数据和验证码
    activate API
    API->>Biz: 执行业务流程
    activate Biz
    Biz->>VS: 校验验证码
    activate VS
    VS->>R: 读取验证码
    VS-->>Biz: 返回校验结果
    deactivate VS

    alt 验证通过
        Biz->>Biz: 执行业务写入
        Biz->>VS: 消费验证码
        activate VS
        VS->>R: 删除验证码
        VS-->>Biz: 消费完成
        deactivate VS
        Biz-->>API: 业务成功
    else 验证失败
        Biz-->>API: 验证码错误或过期
    end

    deactivate Biz
    API-->>FE: 返回处理结果
    deactivate API
    FE-->>U: 显示结果提示
    deactivate FE

```

## 依赖与配置

验证码依赖两类基础设施：

- Redis：用于验证码存储和冷却控制，配置在 `backend/src/main/resources/application.yml`。
- SMTP 邮件：用于真实发信，配置在 `backend/src/main/resources/application.yml`。

后端 README 已说明 Redis、SMTP 和本地 dev 配置要求：`backend/README.md`。


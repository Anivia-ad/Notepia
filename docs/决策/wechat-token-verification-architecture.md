# 微信公众号服务器配置接入与能力演进架构决策

决策日期：2026-11-03

决策状态：已实施。

本文记录微信公众平台（测试号/服务号/订阅号）接入认证接口的技术选型、架构设计与端到端调用时序。针对后续所需的微信模板消息、客服消息、菜单管理和网页授权等重度能力，系统正式引入业界统一标准 SDK `weixin-java-mp`（WxJava），剔除过度设计的自定义校验类，建立轻量稳固的技术底座。

## 背景与演进考量

系统接入微信公众号生态时，第一步需在微信公众平台管理后台配置“接口配置信息”并完成 GET 验签。

但随着业务规划明确，后续系统将重度依赖以下微信生态能力：
1. 微信模板消息（通知推送与业务提醒）
2. 客服消息（自动回复与会话承接）
3. 自定义菜单管理（公众号动态导航）
4. 微信网页授权 OAuth2（拉取用户 openid 与个人资料）
5. 安全模式加解密（AES PKCS7 补位）与 access_token 全局周期刷新

从零自研这些能力会导致极高的开发与维护成本（如 access_token 2小时过期维护与分布式并发防击穿、频繁的微信接口协议变动等）。因此，系统决定直接接入成熟的 WxJava 体系，实现从基础验签到高级能力的无缝演进。

## 架构决策与选型

### 1. 采用 WxJava（`weixin-java-mp`）统一技术栈
- 引入经过海量生产验证的 `com.github.binarywang:weixin-java-mp:4.7.0`。
- 将 `appId`、`secret`、`token`、`aesKey` 集中收敛至 `WeChatProperties` 中管理，支持通过 `application.yml` 与环境变量灵活注入。
- 注册单例 `WxMpService` Bean，接入当前验签并作为后续所有高级能力的调用网关。

### 2. 拒绝过度设计与代码瘦身
- 废弃并删除前期的自定义策略类 `WeChatSha1SignatureValidator` 和 `WeChatSignatureValidator`，验签直接使用 `wxMpService.checkSignature(...)`。
- 控制层（`WeChatController`）与服务层（`WeChatServiceImpl`）保持纯粹，服务层直接委托 `WxMpService`，避免冗余抽象层。

## UML 类图与架构设计

![微信 Token 验签类图](./wechat-token-verification-class-diagram.png)

```mermaid
classDiagram
    direction TB

    class WeChatController {
        -WeChatService weChatService
        +verify(signature, timestamp, nonce, echostr) ResponseEntity~String~
    }

    class WeChatService {
        <<interface>>
        +verifyPortal(signature, timestamp, nonce, echostr) String
    }

    class WeChatServiceImpl {
        -WxMpService wxMpService
        +verifyPortal(signature, timestamp, nonce, echostr) String
    }

    class WeChatMpConfig {
        +wxMpService(properties) WxMpService
    }

    class WeChatProperties {
        -String appId
        -String secret
        -String token
        -String aesKey
    }

    class WxMpService {
        <<WxJava SDK 核心网关>>
        +checkSignature(timestamp, nonce, signature) boolean
        +getTemplateMsgService() WxMpTemplateMsgService
        +getKefuService() WxMpKefuService
        +getMenuService() WxMpMenuService
        +getOAuth2Service() WxOAuth2Service
    }

    WeChatController --> WeChatService : 依赖业务接口
    WeChatServiceImpl ..|> WeChatService : 实现
    WeChatMpConfig --> WeChatProperties : 读取配置属性
    WeChatMpConfig ..> WxMpService : 注册 Spring Bean
    WeChatServiceImpl --> WxMpService : 委托基础验签与进阶能力
```

## UML 时序图与端到端验签流程

![微信 Token 验签时序图](./wechat-token-verification-sequence-diagram.png)

```mermaid
sequenceDiagram
    autonumber
    actor WeChatServer as 微信服务器
    participant Cpolar as cpolar 穿透隧道
    participant Controller as WeChatController
    participant Service as WeChatServiceImpl
    participant SDK as WxMpService (WxJava)

    WeChatServer->>Cpolar: GET /wechat?signature=...&timestamp=...&nonce=...&echostr=...
    Cpolar->>Controller: 转发请求到本地 8080 端口
    Controller->>Controller: 基础参数非空校验
    Controller->>Service: verifyPortal(signature, timestamp, nonce, echostr)
    Service->>SDK: checkSignature(timestamp, nonce, signature)
    Note over SDK: 1. 读取内置存储的 Token<br/>2. 字典序排序 [token, timestamp, nonce]<br/>3. 计算 SHA-1 摘要并比对 signature
    SDK-->>Service: 校验结果 (true / false)
    alt 验签通过
        Service-->>Controller: 返回 echostr
        Controller-->>Cpolar: HTTP 200 (Body: echostr)
        Cpolar-->>WeChatServer: 原样响应 echostr (配置成功)
    else 验签失败
        Service-->>Controller: 返回 null
        Controller-->>Cpolar: HTTP 403 Forbidden
        Cpolar-->>WeChatServer: 认证失败
    end
```

## 落地文件清单

- 配置文件与依赖：
  - `backend/pom.xml`（引入 `weixin-java-mp:4.7.0`）
  - `backend/src/main/resources/application.yml`（配置项 `notepia.wechat`）
- 配置与实体类：
  - `backend/src/main/java/org/backend/properties/WeChatProperties.java`
  - `backend/src/main/java/org/backend/config/WeChatMpConfig.java`
- 服务与控制层：
  - `backend/src/main/java/org/backend/service/WeChatService.java`
  - `backend/src/main/java/org/backend/service/impl/WeChatServiceImpl.java`
  - `backend/src/main/java/org/backend/controller/WeChatController.java`
- 自动化测试用例：
  - `backend/src/test/java/org/backend/config/WeChatMpConfigTest.java`
  - `backend/src/test/java/org/backend/service/impl/WeChatServiceImplTest.java`
  - `backend/src/test/java/org/backend/controller/WeChatControllerTest.java`

## 验证结论

- 执行专用模块测试：`cmd /c mvnw.cmd test -Dtest=WeChatControllerTest,WeChatServiceImplTest,WeChatMpConfigTest`，6 项测试全部通过。
- 执行全工程测试套件：`cmd /c mvnw.cmd test -q`，所有业务与单元测试全部通过。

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

![微信 Token 验签类图](./assets/wechat-token-verification-class-diagram.svg)

```mermaid
classDiagram
    direction TB

    namespace WebLayer {
        class WeChatController {
            -WeChatService weChatService
            -Logger log
            +verify(String signature, String timestamp, String nonce, String echostr) ResponseEntity~String~
        }
    }

    namespace ServiceLayer {
        class WeChatService {
            <<interface>>
            +verifyPortal(String signature, String timestamp, String nonce, String echostr) String
        }

        class WeChatServiceImpl {
            -WxMpService wxMpService
            -Logger log
            +verifyPortal(String signature, String timestamp, String nonce, String echostr) String
        }
    }

    namespace ConfigLayer {
        class WeChatProperties {
            -String appId
            -String secret
            -String token
            -String aesKey
            +getAppId() String
            +getSecret() String
            +getToken() String
            +getAesKey() String
        }

        class WeChatMpConfig {
            +wxMpService(WeChatProperties properties) WxMpService
        }
    }

    namespace WxJavaSDK {
        class WxMpService {
            <<interface>>
            +checkSignature(String timestamp, String nonce, String signature) boolean
            +getTemplateMsgService() WxMpTemplateMsgService
            +getKefuService() WxMpKefuService
            +getMenuService() WxMpMenuService
            +getOAuth2Service() WxOAuth2Service
        }

        class WxMpServiceImpl {
            -WxMpConfigStorage wxMpConfigStorage
            +checkSignature(String timestamp, String nonce, String signature) boolean
        }

        class WxMpConfigStorage {
            <<interface>>
            +getToken() String
            +getAppId() String
        }

        class WxMpDefaultConfigImpl {
            #String token
            #String appId
            +getToken() String
        }

        class SHA1 {
            <<utility>>
            +gen(String... arr) String
        }
    }

    WeChatController --> WeChatService : 依赖业务接口
    WeChatServiceImpl ..|> WeChatService : 实现接口
    WeChatServiceImpl --> WxMpService : 委托验签
    WeChatMpConfig --> WeChatProperties : 读取配置属性
    WeChatMpConfig ..> WxMpService : 注册 Spring Bean
    WeChatMpConfig ..> WxMpDefaultConfigImpl : 注入 Token 等属性
    WxMpServiceImpl ..|> WxMpService : 实现门面接口
    WxMpDefaultConfigImpl ..|> WxMpConfigStorage : 实现配置存储
    WxMpServiceImpl o--> WxMpConfigStorage : 持有配置上下文
    WxMpServiceImpl ..> SHA1 : 执行散列摘要运算
```

## UML 时序图与端到端验签流程

![微信 Token 验签时序图](./assets/wechat-token-verification-sequence-diagram.svg)

```mermaid
sequenceDiagram
    autonumber
    actor WeChat as 微信服务器 (WeChat Server)
    participant Cpolar as 穿透隧道/反向代理 (cpolar)
    participant Controller as WeChatController
    participant Service as WeChatServiceImpl
    participant SDK as WxMpService (WxJava)
    participant Storage as WxMpConfigStorage
    participant Crypto as SHA1 工具类

    WeChat->>Cpolar: GET /wechat?signature=...&timestamp=...&nonce=...&echostr=...
    activate Cpolar
    Cpolar->>Controller: 转发请求到本地应用端口 8080
    activate Controller

    rect rgb(245, 247, 250)
        Note over Controller: 第一步：防御性参数非空校验
        alt signature/timestamp/nonce/echostr 任意一个为空
            Controller-->>Cpolar: HTTP 400 Bad Request ("Missing required parameters")
            Cpolar-->>WeChat: 返回 400 错误
        end
    end

    Controller->>Service: verifyPortal(signature, timestamp, nonce, echostr)
    activate Service
    Service->>SDK: checkSignature(timestamp, nonce, signature)
    activate SDK

    SDK->>Storage: getToken()
    activate Storage
    Storage-->>SDK: 返回配置的 Token (例如 notepia_dev_token)
    deactivate Storage

    rect rgb(254, 249, 231)
        Note over SDK,Crypto: 第二步：执行微信官方验签算法
        SDK->>Crypto: gen(token, timestamp, nonce)
        activate Crypto
        Note over Crypto: 1. 将 token, timestamp, nonce 放入数组<br/>2. Arrays.sort(arr) 按字典序排序<br/>3. StringBuilder 拼接排序后字符<br/>4. MessageDigest("SHA-1") 计算哈希摘要<br/>5. 转为 40 位 16 进制小写字符串
        Crypto-->>SDK: 返回计算出的 SHA-1 摘要散列值
        deactivate Crypto
        Note over SDK: 3. 比对 calculatedHash 与传入的 signature
    end

    alt 签名比对一致 (验签通过)
        SDK-->>Service: return true
        Service->>Service: log.info("微信接入验签成功")
        Service-->>Controller: return echostr
        Controller-->>Cpolar: HTTP 200 OK (Body: echostr)
        Cpolar-->>WeChat: 原样输出 echostr
        deactivate Controller
        deactivate Service
        deactivate SDK
        Note over WeChat: 校验通过，配置保存成功并开启开发者模式！
    else 签名比对不匹配 (验签失败)
        activate SDK
        activate Service
        activate Controller
        SDK-->>Service: return false
        Service->>Service: log.warn("微信接入验签失败")
        Service-->>Controller: return null
        Controller-->>Cpolar: HTTP 403 Forbidden ("Invalid signature")
        Cpolar-->>WeChat: 接入认证拒绝
        deactivate Controller
        deactivate Service
        deactivate SDK
        deactivate Cpolar
    end
```

## UML 活动流程图与算法精要

![微信 Token 验签流程图](./assets/wechat-token-verification-flowchart.svg)

```mermaid
flowchart TD
    Start([微信服务器发起 GET 请求]) --> Receive["WeChatController 接收请求<br/>(/wechat 或 /api/wechat)"]
    Receive --> CheckParams{"检查入参是否齐全<br/>(signature, timestamp, nonce, echostr)"}

    CheckParams -- 存在任一 null/空值 --> LogWarn400["记录警告日志<br/>log.warn"]
    LogWarn400 --> Resp400["返回 HTTP 400 Bad Request<br/>'Missing required parameters'"]
    Resp400 --> FailEnd([接入配置失败])

    CheckParams -- 参数齐全 --> CallService["调用 WeChatService.verifyPortal"]
    CallService --> CallWxJava["调用 WxMpService.checkSignature"]
    CallWxJava --> FetchToken["从 WxMpConfigStorage 获取本地 Token"]

    subgraph Algo ["微信官方 SHA-1 验签加密算法"]
        direction TB
        FetchToken --> ArraySort["1. 组装数组: (token, timestamp, nonce)<br/>并按照 ASCII 字典序排序"]
        ArraySort --> ConcatStr["2. 顺序拼接为一个完整字符串"]
        ConcatStr --> Sha1Calc["3. 计算 SHA-1 哈希摘要"]
        Sha1Calc --> HexConv["4. 转换为 40 位 16 进制字符串"]
    end

    HexConv --> CompareSign{"计算出的摘要值<br/>是否与 signature 一致?"}

    CompareSign -- 不一致 (签名错误) --> LogWarn403["记录警告日志<br/>log.warn"]
    LogWarn403 --> Resp403["返回 HTTP 403 Forbidden<br/>'Invalid signature'"]
    Resp403 --> FailEnd

    CompareSign -- 一致 (验证通过) --> LogInfo200["记录信息日志<br/>log.info"]
    LogInfo200 --> Resp200["返回 HTTP 200 OK<br/>Body: 原样返回 echostr"]
    Resp200 --> SuccessEnd([微信后台显示: 配置成功，服务器接入完成])

    classDef success fill:#e6ffed,stroke:#2ea44f,stroke-width:2px;
    classDef fail fill:#ffebe9,stroke:#cf222e,stroke-width:2px;
    classDef process fill:#f0f7ff,stroke:#0969da,stroke-width:1px;
    classDef algo fill:#fcf8e3,stroke:#d4a72c,stroke-width:1px;

    class Resp200,SuccessEnd success;
    class Resp400,Resp403,FailEnd fail;
    class Receive,CallService,CallWxJava,FetchToken process;
    class ArraySort,ConcatStr,Sha1Calc,HexConv algo;
```

## 规范设计文档

完整版格式化设计说明书现已导出为 Word 文档保存在：
- [微信公众号Token验签架构与设计说明书.docx](file:///d:/Project/Java/springboot-quickstart/SaaS/docs/决策/wechat/微信公众号Token验签架构与设计说明书.docx)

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

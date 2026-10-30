# 多平台 OAuth 登录策略模式重构决策

决策日期：2026-10-15

决策状态：已实施（GitHub 策略化已完成；新平台待具备真实配置后接入）。

本文记录已实施的重构决策与落地结果。GitHub 策略化重构已在代码库中落地，Controller、Service、Strategy、RedisAuthStateCache 以及前端兑换接口均已按此决策完成代码改造，后续新平台待具备真实配置凭证后接入。

## 背景与当前实现

项目历史实现中，第三方登录仅接入 GitHub，`OAuthController` 直接创建 JustAuth 的 `AuthGithubRequest`，回调调用 `OAuthLoginService.loginWithGithub()`。现已重构为基于策略模式的多平台登录架构，通过策略接口和上下文类隔离平台差异。

现有流程已经包含 OAuth state 校验、本地账号映射、本站 JWT 签发，以及 Redis 一次性 ticket 交换。重构保留这些机制，不迁移到完整 Spring Security 认证体系，也不更换 JustAuth。

当前实现参考：

- [GitHub 第三方登录技术文档](../references/github-oauth-login.md)
- [认证与 RBAC](../architecture/auth-and-rbac.md)
- `backend/src/main/java/org/backend/controller/OAuthController.java`
- `backend/src/main/java/org/backend/service/impl/OAuthLoginServiceImpl.java`
- `backend/src/main/java/org/backend/config/OAuthConfig.java`
- `frontend/src/views/auth/OAuthCallbackView.vue`

## 已确认的决策

采用经典策略模式：策略接口、具体策略、上下文类。

`OAuthLoginStrategy` 对应支付示例中的 `PaymentStrategy`；`GithubLoginStrategy`、`GoogleLoginStrategy` 对应 `Alipay`、`WechatPay`；`OAuthLoginContext` 对应 `PaymentContext`。

上下文通过构造函数接收策略，持有不可变引用，再委托策略执行授权地址生成和回调认证。平台选择机制与策略执行分离。注册表可用于按 `provider` 查找策略，但不能替代上下文类。

平台策略只处理第三方认证差异。本地账号映射、JWT 签发和 ticket 交换继续由公共服务负责，不能在各个平台策略中各复制一份。

## 职责边界

`OAuthController` 接收请求，选择策略并创建对应上下文；认证成功后调用公共登录服务，最后生成 ticket 并重定向。Controller 不直接依赖各平台的 JustAuth 请求类型。

`OAuthLoginStrategy` 定义平台授权和认证行为。继续复用 JustAuth 的 `AuthCallback`、`AuthResponse<AuthUser>` 和 `AuthUser`，暂不新增重复的第三方身份模型。

`GithubLoginStrategy` 使用配置好的 `AuthGithubRequest`，保留授权地址中的 `prompt=select_account`。

`GoogleLoginStrategy` 使用对应的 JustAuth 请求对象及平台配置。Google 是后续接入对象，不是当前已支持的平台。

`OAuthLoginContext` 持有策略并委托调用，对认证结果做统一成功检查，向业务层返回 `AuthUser`。

公共登录服务按明确传入的 `provider` 和平台用户唯一 ID 查找绑定，处理本地用户并签发本站 JWT，不从请求中的邮箱推断账号归属。

## 接口与上下文示例

目标结构已在代码库中落地，策略相关类位于 `backend/src/main/java/org/backend/service/oauth`。以下为核心抽象说明（省略完整 import 与客户端配置）：

```java
public interface OAuthLoginStrategy {

    String authorize(String state);

    AuthResponse<AuthUser> login(AuthCallback callback);
}
```

```java
public class GithubLoginStrategy implements OAuthLoginStrategy {

    private final AuthGithubRequest request;

    public GithubLoginStrategy(AuthGithubRequest request) {
        this.request = request;
    }

    @Override
    public String authorize(String state) {
        return UriComponentsBuilder
                .fromUriString(request.authorize(state))
                .queryParam("prompt", "select_account")
                .build(true)
                .toUriString();
    }

    @Override
    public AuthResponse<AuthUser> login(AuthCallback callback) {
        return request.login(callback);
    }
}
```

```java
public class GoogleLoginStrategy implements OAuthLoginStrategy {

    private final AuthGoogleRequest request;

    public GoogleLoginStrategy(AuthGoogleRequest request) {
        this.request = request;
    }

    @Override
    public String authorize(String state) {
        return request.authorize(state);
    }

    @Override
    public AuthResponse<AuthUser> login(AuthCallback callback) {
        return request.login(callback);
    }
}
```

```java
public class OAuthLoginContext {

    private final OAuthLoginStrategy strategy;

    public OAuthLoginContext(OAuthLoginStrategy strategy) {
        this.strategy = strategy;
    }

    public String authorize(String state) {
        return strategy.authorize(state);
    }

    public AuthUser executeLogin(AuthCallback callback) {
        AuthResponse<AuthUser> response = strategy.login(callback);
        if (!response.ok()) {
            throw new BusinessException(
                    "第三方认证失败：" + response.getMsg());
        }
        return response.getData();
    }
}
```

使用方式与构造注入支付策略一致。下例的客户端需要预先配置客户端标识、密钥、回调地址及平台隔离的 state 缓存；两个 callback 分别来自各自的授权流程。

```java
OAuthLoginContext githubContext = new OAuthLoginContext(
        new GithubLoginStrategy(githubRequest));
AuthUser githubUser = githubContext.executeLogin(githubCallback);

OAuthLoginContext googleContext = new OAuthLoginContext(
        new GoogleLoginStrategy(googleRequest));
AuthUser googleUser = googleContext.executeLogin(googleCallback);
```

实际 Spring 集成时，配置对象和策略由容器管理。Controller 根据已经校验的 `provider` 获取策略，并为本次调用构造上下文。不能在单例 Controller 中保存可变的当前策略，也不提供用于跨请求切换策略的 `setStrategy()`，避免并发请求串用平台。

## 公共登录流程与数据约束

将 `loginWithGithub(AuthUser)` 重构为平台无关的登录方法，例如 `login(String provider, AuthUser identity)`。

查询绑定使用 `provider + provider_user_id`，保留数据库现有唯一约束。绑定存在时复用对应本地用户；不存在时创建 `role = 0` 的学生账号并插入绑定记录。创建用户和绑定记录必须在同一个事务中完成。

现有用户名冲突处理和占位邮箱生成逻辑需要去掉硬编码的 `github`，将 `provider` 纳入命名及哈希输入。平台资料更新继续经过统一服务；如果以后出现真实的平台差异，再将该差异放入对应策略，不提前增加额外策略层。

第三方平台只负责外部身份认证。项目内部仍使用本地 `userId`、`role` 和本站 JWT；普通用户登录不会获得管理端令牌，管理端密钥、令牌类型及权限校验继续独立。

不同平台邮箱相同不能自动合并账号。绑定到已有本站账号属于独立操作，需要验证本站账号归属，不纳入本次多平台登录重构。

## 目标接口与前端调整

授权及回调入口统一为：

```text
GET  /api/oauth/authorize/{provider}
GET  /api/oauth/callback/{provider}
POST /api/oauth/exchange
```

前两个地址在 `provider=github` 时与现有 GitHub 地址一致。ticket 兑换与平台无关，因此将现有 `/api/oauth/exchange/github` 改为 `/api/oauth/exchange`，同时迁移前端调用，不保留旧兑换接口作为兼容别名。

前端继续使用单一 `/oauth/callback` 页面读取 ticket、兑换本站登录结果并保存 `loginUser`。新增平台只增加已启用平台的登录入口，不复制回调页。

注册表只接受已启用的平台，拒绝不支持或未配置的平台。可以通过显式 Spring 配置注册 `provider` 到策略的映射；若采用自动收集，需要显式的平台标识，不能依赖类名或 Bean 名推断。重复平台标识应在启动时失败。具体装配方式在实施时按现有配置习惯确定，不影响本次确认的策略和上下文结构。

## 安全与并发要求

OAuth state 必须绑定发起登录的平台。为各平台配置独立命名空间的 `AuthStateCache`，例如 `oauth:state:github:` 和 `oauth:state:google:`，回调只能消费当前平台的 state。保留默认 10 分钟有效期及原子消费，不能只校验 state 存在而不校验平台。

JustAuth 请求对象继续启用 state 校验。平台回调地址使用服务端受信配置，不能由客户端参数任意指定。

保留 Redis ticket 默认 2 分钟有效期及 `getAndDelete()` 一次性兑换。重定向地址只携带 ticket，不携带本站 JWT。策略不向前端暴露平台客户端密钥或第三方访问令牌。

策略和上下文不能保存当前请求的 callback、state 或用户身份。若配置为共享 Bean，其依赖也必须适合并发使用；上下文保持构造时确定策略，不在请求之间修改。

## 实施顺序与验收

已提取现有 GitHub 授权和认证逻辑为 `GithubLoginStrategy`，引入不可变 `OAuthLoginContext`。公共账号映射服务已平台化为 `OAuthLoginService.login(String provider, AuthUser identity)`，Controller 端点调整为 `/authorize/{provider}`、`/callback/{provider}` 与通用 ticket 兑换接口 `/exchange`，前端调用已完成迁移，并删除了旧的 GitHub 专属公共服务方法（`loginWithGithub`）和旧兑换入口（`/api/oauth/exchange/github`）。

已同步更新认证架构、API 契约及 GitHub 登录说明等文档。

验收需覆盖：GitHub 首次登录和再次登录均能完成本站登录；同一平台重复登录复用本地账号；不同平台相同用户 ID 不串绑；邮箱相同不自动合并；跨平台 state、重复或过期 state 被拒绝；ticket 重复或过期兑换被拒绝；不支持的平台被拒绝；并发登录不串用策略；普通用户不能凭用户端令牌访问管理端接口。

接入新平台后，必须完成该平台的真实授权、回调及前端登录态落地联调。仅有类定义或替身验证不能视为平台已经接入。

## 取舍与范围

与当前直接调用相比，该方案增加策略类和上下文类，换取新增平台时不修改公共登录流程。只有一个平台时并非必要，但符合后续多平台接入方向。

本次决策不包含账号主动绑定、解绑、按邮箱自动合并、第三方令牌长期保存或刷新，也不改变现有极简角色模型。Google 等平台的具体配置和授权范围在实际接入时确认。

本次决策已在代码库中落地实施（GitHub 策略化重构已完成；新平台待具备真实配置后接入）。

## 架构二次优化与精简记录（2026-10）

在代码初步落地后，针对局部过度设计进行了二次收敛：

1. **剔除无用依赖**：从 `backend/pom.xml` 中彻底删除 `spring-boot-starter-oauth2-client` 依赖，避免未使用的 Spring Security OAuth2 客户端库造成依赖膨胀与默认过滤器拦截冲突。
2. **去除空壳 Context 类**：删除了 `OAuthLoginContext` 类，将第三方认证响应校验与业务异常转义逻辑内聚到 `OAuthLoginStrategy.executeLogin(AuthCallback)` 默认方法中。
3. **扁平化控制层**：`OAuthController` 直接依赖 `OAuthLoginStrategyRegistry` 获取策略后调用 `authorize` 与 `executeLogin`，减少了单次请求的对象分配与无状态包装层。
4. **沉淀标准类图**：已将重构后的类层级、继承与组合关系整理为独立设计文档 `docs/references/oauth-class-diagram.md`。

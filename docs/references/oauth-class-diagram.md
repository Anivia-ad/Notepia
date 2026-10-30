# OAuth 多平台登录重构类图与关系说明

## 一、 类图概述

本文档记录了 OAuth 多平台登录重构后的核心类与接口关系。系统基于策略模式完成多平台抽象，去除了无业务状态的中间上下文类，由策略接口内置响应校验与异常转换，实现高内聚与低耦合。

## 二、 UML 类图

```mermaid
classDiagram
    direction TB

    %% 父接口 (Parent Interfaces)
    class OAuthLoginStrategy {
        <<interface / 父接口>>
        +provider()* String
        +isEnabled() boolean
        +authorize(state)* String
        +login(callback)* AuthResponse
        +executeLogin(callback) AuthUser
    }

    class OAuthLoginService {
        <<interface / 父接口>>
        +login(provider, identity)* LoginResponse
        +createLoginTicket(loginResponse)* String
        +exchangeLoginTicket(ticket)* LoginResponse
    }

    class AuthStateCache {
        <<interface / JustAuth 父接口>>
        +cache(key, value)*
        +containsKey(key)* boolean
    }

    %% 子类与实现类 (Subclasses / Implementations)
    class GithubLoginStrategy {
        <<class / 子类实现>>
        -AuthGithubRequest request
        -RedisAuthStateCache stateCache
        +provider() String
        +authorize(state) String
        +login(callback) AuthResponse
    }

    class GoogleLoginStrategy {
        <<class / 待扩展子类实现>>
        -AuthGoogleRequest request
        +provider() String
        +authorize(state) String
        +login(callback) AuthResponse
    }

    class OAuthLoginServiceImpl {
        <<class / 子类实现>>
        -UserOauthAccountMapper oauthAccountMapper
        -UserMapper userMapper
        -StringRedisTemplate stringRedisTemplate
        +login(provider, identity) LoginResponse
        +createLoginTicket(loginResponse) String
        +exchangeLoginTicket(ticket) LoginResponse
    }

    class RedisAuthStateCache {
        <<class / 子类实现>>
        -StringRedisTemplate redisTemplate
        -String provider
        +cache(key, value)
        +containsKey(key) boolean
    }

    %% 控制器与注册表 (Controllers & Registry)
    class OAuthController {
        <<class / 控制器>>
        -OAuthProperties oauthProperties
        -OAuthLoginService oAuthLoginService
        -OAuthLoginStrategyRegistry strategyRegistry
        +authorize(provider, response)
        +callback(provider, callback, response)
        +exchange(ticket) Result
    }

    class OAuthLoginStrategyRegistry {
        <<class / 注册表>>
        -Map~String, OAuthLoginStrategy~ strategies
        +getStrategy(provider) OAuthLoginStrategy
        +enabledProviders() Set~String~
    }

    %% 继承与实现关系 (Inheritance / Realization)
    OAuthLoginStrategy <|.. GithubLoginStrategy : 实现 (realize / 子类)
    OAuthLoginStrategy <|.. GoogleLoginStrategy : 实现 (realize / 子类)
    OAuthLoginService <|.. OAuthLoginServiceImpl : 实现 (realize / 子类)
    AuthStateCache <|.. RedisAuthStateCache : 实现 (realize / 子类)

    %% 包含与组合关系 (Composition / Aggregation: include)
    OAuthController *-- OAuthLoginStrategyRegistry : include (组合持有注册表)
    OAuthController *-- OAuthLoginService : include (组合持有业务服务)
    OAuthLoginStrategyRegistry o-- OAuthLoginStrategy : include (聚合持有策略集合)
    GithubLoginStrategy *-- RedisAuthStateCache : include (组合持有缓存)

    %% 依赖关系 (Dependency: use)
    OAuthController ..> OAuthLoginStrategy : use (依赖调用 authorize 与 executeLogin)
```

## 三、 核心关系说明

1. **父类与子类实现（Realization / `<|..`）**：
   - `OAuthLoginStrategy` 为顶层平台策略父接口，定义了通用动作与 `executeLogin` 默认方法；`GithubLoginStrategy` 和待扩展的 `GoogleLoginStrategy` 为具体子类实现。
   - `OAuthLoginService` 为通用业务服务父接口；`OAuthLoginServiceImpl` 为具体子类实现，负责账号合并映射、Ticket 签发与消费。
   - `AuthStateCache` 为第三方 JustAuth 缓存父接口；`RedisAuthStateCache` 为本系统实现的 Redis 平台隔离缓存子类。

2. **包含与组合关系（Include / Composition `*--`）**：
   - `OAuthController` 组合持有 `OAuthLoginStrategyRegistry` 与 `OAuthLoginService`，由 Spring 在启动时注入。
   - `GithubLoginStrategy` 组合持有专属的 `RedisAuthStateCache`，将 State 命名空间隔离至 `oauth:state:github:*`。

3. **聚合包含关系（Include / Aggregation `o--`）**：
   - `OAuthLoginStrategyRegistry` 聚合持有一组启用的 `OAuthLoginStrategy` 子类实例，负责按 provider 路由分发。

4. **运行时依赖使用关系（Use / Dependency `..>`）**：
   - `OAuthController` 在处理请求时，通过注册表解析出目标策略子类实例，并直接调用其 `authorize(state)` 与 `executeLogin(callback)` 方法。

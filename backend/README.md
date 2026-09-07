# Backend 启动说明

## 环境要求

- `mise`：推荐，用于统一管理本仓库的 JDK / Node.js 版本
- JDK：`21` 或更高版本
- Maven：优先使用仓库自带的 `mvnw` / `mvnw.cmd`
- MySQL：`8.x`

> 当前后端基于 `Spring Boot 4.0.3`，`backend/pom.xml` 中已声明 `<java.version>21</java.version>`。
> 如果使用 `JDK 11`、`JDK 17` 或更低版本运行，IDE 或 Maven 会直接编译失败。
> 仓库根目录已提供 `mise.toml`，当前按项目约定固定为 `Java 25`、`Node.js 22.17.0` 和 `pnpm 11.0.4`。

## 推荐：先用 mise 对齐环境

在项目根目录执行：

```powershell
mise trust
mise install
mise current
```

当前这台机器上，预期至少能看到：

- `java@25`
- `node@22.17.0`
- `pnpm@11.0.4`

如果你的 shell 还没接入 `mise activate`，可以临时用 `mise exec` 执行命令，例如：

```powershell
mise exec -- java -version
mise exec -- node -v
mise exec -- pnpm -v
```

## clone 后先做这几步

### 1. 配置 JDK 21

无论你使用 IntelliJ IDEA 还是命令行，都必须确保后端使用的是 `JDK 21`。

IntelliJ IDEA 需要至少检查这几个位置：

- `File -> Project Structure -> Project SDK` 选择 `JDK 21`
- `File -> Project Structure -> Modules -> backend -> Language level` 对齐到 `21`
- `Run/Debug Configurations -> BackendApplication -> JRE` 选择 `JDK 21`
- `Settings -> Build, Execution, Deployment -> Build Tools -> Maven -> JDK` 选择 `JDK 21`

如果这里仍然是 `JDK 11`，会出现类似下面的错误：

- `java: 错误: 不支持发行版本 21`
- 或者因为 IDE / Maven 配置错乱，出现你截图中这种“发行版本不匹配”的错误

### 2. 配置数据库

默认连接配置在 `backend/src/main/resources/application.yml`：

- 数据库：`notes`
- 地址：`jdbc:mysql://localhost:3306/notes`

请先在本地创建数据库，并执行项目的建表脚本。

### 3. 配置本地 dev Profile

当前仓库使用 `backend/src/main/resources/application-dev.yml` 作为本地 dev profile 覆盖文件。启动前请先按本机环境核对并修改该文件中的数据库、Redis、SMTP 和 JWT 配置。

在 `application-dev.yml` 中至少提供以下配置：

```yaml
spring:
  datasource:
    username: root
    password: 你的数据库密码
  data:
    redis:
      host: localhost
      port: 6379
      password: 你的 Redis 密码
      database: 11
  mail:
    host: smtp.example.com
    port: 465
    username: your_account@example.com
    password: 你的 SMTP 授权码

app:
  mail:
    from: your_account@example.com

notepia:
  jwt:
    admin-secret-key: your-admin-jwt-secret-at-least-32-bytes
    user-secret-key: your-user-jwt-secret-at-least-32-bytes
```

其中：

- Redis 验证码功能依赖 `spring.data.redis.*` 配置；如果本机 Redis 开启了密码，`spring.data.redis.password` 必须与 Redis 实例配置一致。
- 邮件验证码功能依赖 `spring.mail.*` 配置；`spring.mail.password` 通常应填写 SMTP 授权码，而不是邮箱网页登录密码。
- `app.mail.from` 默认可回退到 `spring.mail.username`，仅在 SMTP 服务商允许时才应设置为不同地址。
- JWT 配置当前读取的是 `notepia.jwt.admin-secret-key` 和 `notepia.jwt.user-secret-key`；它们也可以通过 `JWT_ADMIN_SECRET`、`JWT_USER_SECRET` 或兜底的 `JWT_SECRET` 环境变量提供。
- 由于 `JwtUtils` 会在启动时校验 JWT 密钥，以上任一可用密钥未配置时，应用会在 Spring 上下文初始化阶段直接启动失败。
- `mozmail.com` 这类 Firefox Relay 掩码地址不是常规 SMTP 发信账号，不能直接作为 `spring.mail.username` 使用。

## 启动方式

### 方式一：命令行启动

在项目根目录执行：

```powershell
cd backend
./mvnw.cmd spring-boot:run -Dspring-boot.run.profiles=dev
```

### 方式二：IDEA 启动

启动类：`org.backend.BackendApplication`

启动前确认运行配置使用的是 `JDK 21`，不是系统默认的旧版本 JDK，并在 Active profiles 中填写 `dev`。

## 自检命令

先检查 Java 版本：

```powershell
java -version
./mvnw.cmd -version
```

如果输出不是 `21`，请先修正 JDK 配置，再启动项目。

如果你使用 `mise`，也可以在项目根目录执行：

```powershell
mise current
mise exec -- java -version
```

## 常见问题

### 1. 别人 clone 后为什么跑不起来？

最常见原因不是代码本身，而是本地环境没有对齐：

- 用了 `JDK 11` 或其他低版本 JDK
- IDEA 的 `Project SDK`、`Maven JDK`、`Run Configuration JRE` 没有统一到 `21`
- 没有按当前代码要求配置 `backend/src/main/resources/application-dev.yml` 中的数据库、Redis、SMTP 或 JWT 密钥
- 启动时没有启用 `dev` profile
- 本地没有 `notes` 数据库或数据库账号密码不对

### 2. 为什么仓库里明明写了 Java 21，IDE 还是用 11？

因为 IntelliJ IDEA 的项目 SDK、Maven JDK、运行配置 JRE 是分开的，clone 项目后不一定会自动继承正确版本，所以需要手动检查一遍。

### 3. 为什么验证码只打印在控制台，没有真正发邮件？

常见原因：

- 没有配置 `spring.mail.host`、`spring.mail.username`、`spring.mail.password`
- 使用了邮箱登录密码，而不是 SMTP 授权码
- `app.mail.from` 配成了 SMTP 服务商不允许代发的地址
- 使用了 Firefox Relay / `mozmail.com` 之类的掩码地址作为 SMTP 账号

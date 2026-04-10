# Backend 启动说明

## 环境要求

- JDK：`21` 或更高版本
- Maven：优先使用仓库自带的 `mvnw` / `mvnw.cmd`
- MySQL：`8.x`

> 当前后端基于 `Spring Boot 4.0.3`，`backend/pom.xml` 中已声明 `<java.version>21</java.version>`。
> 如果使用 `JDK 11`、`JDK 17` 或更低版本运行，IDE 或 Maven 会直接编译失败。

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

### 3. 配置环境变量

在 `backend/.env` 中至少提供以下变量：

```env
DB_USER=root
DB_PASSWORD=你的数据库密码
JWT_SECRET=换成你自己的密钥
```

## 启动方式

### 方式一：命令行启动

在项目根目录执行：

```powershell
cd backend
./mvnw.cmd spring-boot:run
```

### 方式二：IDEA 启动

启动类：`org.backend.BackendApplication`

启动前确认运行配置使用的是 `JDK 21`，不是系统默认的旧版本 JDK。

## 自检命令

先检查 Java 版本：

```powershell
java -version
./mvnw.cmd -version
```

如果输出不是 `21`，请先修正 JDK 配置，再启动项目。

## 常见问题

### 1. 别人 clone 后为什么跑不起来？

最常见原因不是代码本身，而是本地环境没有对齐：

- 用了 `JDK 11` 或其他低版本 JDK
- IDEA 的 `Project SDK`、`Maven JDK`、`Run Configuration JRE` 没有统一到 `21`
- 没有配置 `backend/.env`
- 本地没有 `notes` 数据库或数据库账号密码不对

### 2. 为什么仓库里明明写了 Java 21，IDE 还是用 11？

因为 IntelliJ IDEA 的项目 SDK、Maven JDK、运行配置 JRE 是分开的，clone 项目后不一定会自动继承正确版本，所以需要手动检查一遍。

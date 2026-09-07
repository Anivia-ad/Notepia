# 使用 mise 从 0 搭建项目环境

## 目的

给一台全新的 Windows 开发机器提供最短路径，让它通过 `mise` 安装并使用与本项目一致的 Java / Node.js / pnpm 版本，然后能启动前后端。

## 适用场景

- 第一次 clone 本仓库
- 本机还没有安装 `Java`、`Node.js`，或不想手动维护多个版本
- 需要尽量复现本项目作者机器上的工具版本

## 当前项目固定版本

项目根目录 [mise.toml](../../mise.toml) 当前固定为：

- `Java 25`
- `Node.js 22.17.0`
- `pnpm 11.0.4`

补充说明：

- 后端 `backend/pom.xml` 当前最低要求仍是 `JDK 21`，所以 `Java 25` 属于“高于最低要求”的统一团队版本。
- 只要后续继续通过 `mise.toml` 维护版本，其他机器执行 `mise install` 后就会自动对齐。

## 第一步：安装 mise

Windows 优先参考 `mise` 官方安装文档：

- 官方安装总览：[Installing Mise](https://mise.jdx.dev/installing-mise.html)
- 官方快速开始：[Getting Started](https://mise.jdx.dev/getting-started.html)

按官方文档，Windows 推荐使用：

- `Scoop`
- `winget`

安装完成后，重新打开一个新的 PowerShell 窗口，执行：

```powershell
mise --version
```

如果能输出 `mise` 版本号，说明安装成功。

## 第二步：进入项目并信任配置

进入仓库根目录：

```powershell
cd D:\Project\Java\springboot-quickstart\SaaS
```

首次使用需要信任项目里的 `mise.toml`：

```powershell
mise trust
```

说明：

- `mise` 默认不会直接执行陌生项目里的配置，这是正常的安全机制。
- 只要当前仓库里的 `mise.toml` 没有换位置，这一步通常只需要做一次。

相关官方文档：[mise trust](https://mise.jdx.dev/cli/trust.html)

## 第三步：安装项目要求的工具版本

在项目根目录执行：

```powershell
mise install
mise current
```

预期至少能看到：

- `java@25`
- `node@22.17.0`
- `pnpm@11.0.4`

说明：

- `mise install` 会根据当前目录的 `mise.toml` 安装缺失版本。
- 安装目录由 `mise` 管理，不需要你手动配置多个 JDK/Node 路径。

相关官方文档：[mise install](https://mise.jdx.dev/cli/install.html)

## 第四步：验证 Java 和 Node.js 是否已经切到项目版本

如果你的 shell 还没有启用 `mise activate`，直接使用：

```powershell
mise exec -- java -version
mise exec -- node -v
mise exec -- pnpm -v
```

如果已经启用了 `mise activate`，也可以直接执行：

```powershell
java -version
node -v
```

建议优先看 `mise current`，它能直接告诉你当前目录到底命中了哪个工具版本。

## 第五步：可选，给 PowerShell 启用自动激活

如果你希望进入项目目录后自动切换到正确的 Java / Node.js 版本，可以按 `mise` 官方方式给 PowerShell 加激活脚本。

执行：

```powershell
'(&mise activate pwsh) | Out-String | Invoke-Expression' >> $HOME\Documents\PowerShell\Microsoft.PowerShell_profile.ps1
```

然后重新打开 PowerShell。

之后在项目根目录里直接执行 `java`、`node`、`pnpm`、`backend\mvnw.cmd` 时，通常就会自动使用项目要求的版本。

说明：

- 如果你不想改本机 PowerShell 配置，可以完全不做这一步。
- 不做自动激活也没关系，统一使用 `mise exec -- ...` 一样能保证版本一致。

## 第六步：启动前端

在项目根目录执行：

```powershell
mise exec -- pnpm install --dir frontend
mise exec -- pnpm dev --dir frontend
```

如果你已经启用了 `mise activate`，也可以直接进入 `frontend` 目录后执行：

```powershell
pnpm install
pnpm dev
```

## 第七步：启动后端

后端建议统一通过 Maven Wrapper 启动，而不是依赖系统全局 Maven。

在项目根目录执行：

```powershell
mise exec -- backend\mvnw.cmd -f backend\pom.xml spring-boot:run
```

或者先进入 `backend` 目录再执行：

```powershell
cd backend
mise exec -- .\mvnw.cmd spring-boot:run
```

启动前还需要按 [backend/README.md](../../backend/README.md) 准备数据库、Redis、SMTP 相关配置。

## 推荐的团队用法

为了避免每个人本机环境不一致，建议在团队内统一约定：

1. clone 仓库后先执行 `mise trust`
2. 再执行 `mise install`
3. 所有关键命令优先通过 `mise exec -- ...` 执行

例如：

```powershell
mise exec -- java -version
mise exec -- node -v
mise exec -- pnpm -v
mise exec -- pnpm install --dir frontend
mise exec -- backend\mvnw.cmd -f backend\pom.xml test
mise exec -- backend\mvnw.cmd -f backend\pom.xml spring-boot:run
```

这样即使某位同学本机默认装的是别的 Java、Node.js 或 pnpm，也不会影响项目运行结果。

## 常见问题

### 1. 没装 mise，能不能直接使用项目里的版本配置？

不能。`mise.toml` 只是版本声明文件，本身不会自动安装任何工具。必须先安装 `mise`，再执行 `mise trust` 和 `mise install`。

### 2. 为什么已经有 `java` 命令了，还要用 mise？

因为系统里现有的 `java` 不一定和项目要求一致。`mise` 的作用是把版本固定到仓库配置，而不是跟随每个人电脑当前默认版本漂移。

### 3. 为什么 `mise trust` 只需要执行一次？

因为它是在告诉 `mise`：“这个项目目录下的配置文件我认可，可以启用。” 只要这个配置文件没有变成一个新的陌生路径，就不需要每次都重新信任。

### 4. Maven 到底用的是哪个 JDK？

如果你通过 `mise exec -- backend\mvnw.cmd ...` 启动 Maven，Maven 看到的就是 `mise` 注入的那个 JDK，也就是当前项目配置里声明的版本。

### 5. 项目为什么固定 `Java 25`，而 `pom.xml` 只要求 `21`？

因为这两个概念不同：

- `pom.xml` 里的 `21` 是项目最低要求
- `mise.toml` 里的 `25` 是当前团队希望统一使用的实际版本

只要实际版本不低于最低要求，这种配置就是成立的。

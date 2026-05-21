# Git 分支落后但想保留功能时怎么处理

## 场景

当前有两个分支：

```text
main
feature-zz
```

`feature-zz` 上曾经实现了一些功能，例如：

- 管理员课程展示
- 新增课程功能

但后来 `main` 又继续开发了新功能，例如：

- Spring Cache 缓存
- OAuth/JWT 相关改动
- 其他后端优化

现在问题是：

> 想保留 `feature-zz` 的功能，同时不覆盖 `main` 的最新实现。

## 先判断分支关系

使用：

```powershell
git merge-base --is-ancestor feature-zz main
```

如果命令成功，说明：

```text
feature-zz 是 main 的祖先
```

也就是：

```text
A -- B -- C  feature-zz
          \
           D -- E -- F  main
```

含义是：

- `main` 已经包含了 `feature-zz` 的历史提交
- `main` 比 `feature-zz` 多了后续提交
- `feature-zz` 只是落后于 `main`

## 正确做法

不要把 `feature-zz` merge 到 `main`。

因为 `main` 已经包含 `feature-zz`，执行：

```powershell
git switch main
git merge feature-zz
```

通常只会得到：

```text
Already up to date.
```

正确做法是把 `main` 合入 `feature-zz`：

```powershell
git switch feature-zz
git merge main
```

这样 `feature-zz` 会追上 `main`：

```text
A -- B -- C -- D -- E -- F  main, feature-zz
```

结果：

- 保留 `feature-zz` 原来的功能
- 同时获得 `main` 后来的缓存、认证、优化等实现
- 不会用旧代码覆盖 `main` 的新实现

## 忽略已跟踪的本地 IDE 文件

如果 `.idea` 文件已经被 Git 跟踪，即使 `.gitignore` 写了：

```gitignore
/.idea/
```

它们仍然可能出现在 `git status` 里。

可以使用：

```powershell
git update-index --skip-worktree .idea/compiler.xml .idea/jarRepositories.xml
```

作用是让 Git 暂时忽略这两个文件的本地改动。

恢复跟踪：

```powershell
git update-index --no-skip-worktree .idea/compiler.xml .idea/jarRepositories.xml
```

## 本次核心命令

```powershell
git status --short --branch
git branch --show-current
git merge-base --is-ancestor feature-zz main
git update-index --skip-worktree .idea/compiler.xml .idea/jarRepositories.xml
git merge main
git status --short --branch
```

## 核心结论

如果当前分支是 `main` 的祖先，说明 `main` 已经包含当前分支的功能。此时应该把 `main` merge 回当前分支，让当前分支追上 `main`，而不是把当前分支再 merge 到 `main`。

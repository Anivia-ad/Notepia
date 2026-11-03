# 内容合规运行保障与重载运维说明

## 适用范围

本文说明内容合规配置在启动、运行期重载和故障恢复时的处理策略。当前配置来自 UTF-8 资源文件，不提供数据库词库或后台在线编辑页面。默认 `classpath:` 资源随应用包发布，不支持原地修改；需要真正的运行期热更新时，必须把三个配置位置指向外部 `file:` 资源。

## 策略总览

| 场景 | 系统行为 | 运维动作 |
| --- | --- | --- |
| 启动时配置缺失、无法读取或不是合法 UTF-8 | `@PostConstruct` 初始化失败，应用拒绝启动 | 修复配置资源后重新启动，不得通过发布空 matcher 绕过 |
| 原始敏感词表为空 | 应用拒绝启动 | 补充有效词条后重新启动 |
| 词表经过归一化后为空 | 应用拒绝启动或运行期重载失败 | 删除只有标点/符号的无效词条，至少保留一条 canonical 有效词条 |
| 拼音候选词表为空 | canonical 通道继续工作，日志记录警告 | 检查 `min-pinyin-keyword-length`，该情况不等于全量失效 |
| 运行期重载失败 | 保留当前可用 runtime，版本和加载时间不变；失败计数增加 | 修复配置后重新调用重载接口 |
| 运行期重载成功 | 完整构建新 runtime 后一次性替换旧引用，版本和成功计数增加 | 查询状态接口确认版本、时间和计数 |

## 管理接口

接口受 `/api/admin/**` 管理员 JWT 保护。

```http
GET /api/admin/content-compliance/status
POST /api/admin/content-compliance/reload
```

状态接口只返回版本、加载时间、词条计数、重载成功/失败次数和最近失败时间，不返回敏感词、映射内容或配置路径。

## 标准重载步骤

1. 部署时设置 `SENSITIVE_WORDS_LOCATION`、`SPLIT_CHARACTER_MAP_LOCATION`、`VARIANT_CHARACTER_MAP_LOCATION`，例如 `file:D:/notepia/compliance/sensitive-words.txt`；容器部署时挂载只允许运维账号写入、应用账号读取的配置目录。
2. 确认三个外部文件属于同一发布版本，均为 UTF-8，建议无 BOM，并使用临时文件写完后原子替换目标文件。
3. 调用状态接口，记录当前 `version`、`loadedAt` 和计数作为回滚基线。
4. 调用重载接口。
5. 再次调用状态接口。
6. 确认 `version` 和 `reloadSuccessCount` 增加，词条计数符合预期。
7. 使用安全测试文本和受控命中样例验证检测行为，不在日志或截图中记录真实敏感词库。

如果继续使用默认 `classpath:` 位置，配置更新方式是重新构建并部署应用，而不是调用 reload 修改 JAR 内资源。

## 重载失败恢复

重载接口返回“内容合规配置重载失败”时：

1. 查询状态，确认 `version`、`loadedAt` 和生效词条计数仍为失败前的值。
2. 检查 `reloadFailureCount` 和 `lastReloadFailureAt` 是否更新。
3. 根据配置文件本身检查 UTF-8 编码、空词表、无效归一化词条和映射冲突。
4. 恢复上一份已知可用配置，或修复新配置。
5. 重新调用重载接口并再次核对状态。

运行期失败不需要立即重启应用，因为旧 runtime 会继续处理请求。只有启动阶段初始化失败时，应用才会拒绝启动。

## 日志安全边界

- 内容命中日志只记录匹配通道和风险等级。
- 重载失败日志只记录异常类型。
- 禁止记录用户完整正文、具体命中词、词库内容、配置绝对路径或底层异常消息。
- 需要排查配置内容时，应在受控环境直接检查配置文件，不通过应用日志输出。

## 验证命令

在 `backend` 目录运行：

```powershell
.\mvnw.cmd test -Dtest="AdminContentComplianceControllerTest,ContentComplianceServiceImplTest"
```

更完整的内容合规回归：

```powershell
.\mvnw.cmd test -Dtest="SensitiveWordMatcherTest,ComplianceTextNormalizerTest,ContentComplianceServiceImplTest,NoteServiceImplTest,CommentServiceImplTest,AdminContentComplianceControllerTest"
```

## 回滚说明

- 代码回滚：移除管理员重载与状态入口不会改变笔记、评论写入前的内容合规闸门，但会失去运行期维护能力。
- 配置回滚：恢复上一份已知可用 UTF-8 配置并重新触发重载。
- 不要把空词表作为紧急放行手段；空词表会被 fail-closed 策略拒绝。

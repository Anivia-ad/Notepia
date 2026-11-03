# 自定义工具与组件使用说明

## 目的

记录当前项目中前端和后端已经存在的自定义工具、请求封装、通用组件、拦截器和异常处理组件，方便后续开发复用。

## 何时阅读

在新增页面、接口封装、登录态判断、Markdown 导入、图表、后端鉴权、统一响应或业务异常处理前阅读。

## 事实来源

基于当前 `frontend/src` 与 `backend/src/main/java` 源码整理。

## 最后更新

2026-04-19

## 前端工具

### `frontend/src/utils/request.ts`

统一 Axios 请求封装。

核心能力：
- 默认 `baseURL` 为 `/api`。
- 请求前从 `getLoginUser()` 读取 token，并写入 `Authorization: Bearer <token>`。
- 响应 `401` 时清理登录态并跳转 `/login`。
- 响应 `403` 时提示无权限。
- 后端 `Result.code !== 1` 时抛出错误。

导出方法：

```ts
get<T>(url, config?)
post<T, D>(url, data?, config?)
put<T, D>(url, data?, config?)
del<T>(url, config?)
```

使用示例：

```ts
import { get, post } from '@/utils/request'
import type { Course } from '@/types/course'

export const listCourse = () => get<Course[]>('/course')

export const createSomething = (data: CreateRequest) =>
  post<CreateResponse, CreateRequest>('/something', data)
```

注意事项：
- 业务 API 文件应优先使用 `get/post/put/del`，不要直接在页面里调用 Axios。
- 传入路径不要重复写 `/api`，例如写 `'/note'`，不要写 `'/api/note'`。
- 如果后端返回结构不是 `Result`，该封装会不适用。

### `frontend/src/utils/auth.ts`

前端登录用户本地缓存工具。

核心能力：
- 使用 `localStorage` 保存登录用户。
- 存储 key 为 `loginUser`。
- JSON 解析失败时会删除坏数据。

导出方法：

```ts
getLoginUser()
setLoginUser(loginUser)
removeLoginUser()
isLoggedIn()
```

使用示例：

```ts
import { getLoginUser, isLoggedIn, removeLoginUser, setLoginUser } from '@/utils/auth'

if (isLoggedIn()) {
  const user = getLoginUser()
  console.log(user?.username)
}

setLoginUser(loginResponse)
removeLoginUser()
```

注意事项：
- `isLoggedIn()` 只判断本地是否存在 token，不代表后端 token 一定有效。
- 管理员权限不能只依赖前端 `role` 判断，后端 `/api/admin/**` 仍必须强制校验。

### `frontend/src/utils/noteDraft.ts`

笔记发布页草稿工具。

核心能力：
- 保存发布页标题、正文、课程 ID 和保存时间。
- 默认使用 `localStorage`。
- 存储 key 为 `notepia:note-publish-draft`。
- 读取草稿时会对字段做基本兜底。

导出内容：

```ts
NOTE_PUBLISH_DRAFT_STORAGE_KEY
hasNotePublishDraftContent(draft)
getDraftSavedTime(savedAt)
createNotePublishDraft(draft)
loadNotePublishDraft(storage?)
saveNotePublishDraft(draft, storage?)
clearNotePublishDraft(storage?)
```

使用示例：

```ts
import {
  clearNotePublishDraft,
  hasNotePublishDraftContent,
  loadNotePublishDraft,
  saveNotePublishDraft,
} from '@/utils/noteDraft'

const draft = loadNotePublishDraft()

if (hasNotePublishDraftContent(form)) {
  saveNotePublishDraft(form)
}

clearNotePublishDraft()
```

注意事项：
- 该工具只服务当前发布页草稿，不要直接用于编辑页草稿，除非先扩展 key 和类型。
- `storage` 参数主要用于测试或特殊运行环境，业务页面通常不需要传。

### `frontend/src/utils/markdownImport.ts`

Markdown 文件导入校验工具。

核心能力：
- 限制文件扩展名为 `.md` 或 `.markdown`。
- 默认限制文件大小不超过 2MB。
- 可从文件名推导默认标题。

导出内容：

```ts
MAX_MARKDOWN_FILE_SIZE
isMarkdownFileName(fileName)
getMarkdownTitleFromFileName(fileName)
validateMarkdownFile(file, maxFileSize?)
```

使用示例：

```ts
import {
  getMarkdownTitleFromFileName,
  validateMarkdownFile,
} from '@/utils/markdownImport'

const validation = validateMarkdownFile(file)

if (!validation.valid) {
  ElMessage.error(validation.message)
  return
}

const title = getMarkdownTitleFromFileName(file.name)
```

注意事项：
- 该工具只负责校验和标题推导，不负责 `FileReader` 读取。
- 当前项目约定 Markdown 导入保持前端读取，不上传到后端。

## 前端 API 封装

### `frontend/src/api/course.ts`

课程接口封装。

```ts
listCourse()
```

使用示例：

```ts
import { listCourse } from '@/api/course'

const courses = await listCourse()
```

### `frontend/src/api/note.ts`

笔记接口封装。

导出内容：

```ts
listNote(params)
getNoteDetail(id)
createNote(data)
getNoteEditDetail(id)
updateNote(id, data)
```

使用示例：

```ts
import { createNote, getNoteDetail, listNote, updateNote } from '@/api/note'

const page = await listNote({ page: 1, pageSize: 10, courseId: 19 })
const detail = await getNoteDetail(1)
const created = await createNote({ title, content, courseId })
await updateNote(id, { title, content, courseId })
```

注意事项：
- 删除笔记接口尚未在前端 API 文件中落地。
- 编辑回显使用 `getNoteEditDetail(id)`，不要用公开详情接口替代。

### `frontend/src/api/user.ts`

用户认证接口封装。

导出内容：

```ts
login(data)
register(data)
```

使用示例：

```ts
import { login, register } from '@/api/user'
import { setLoginUser } from '@/utils/auth'

const loginUser = await login({ username, password })
setLoginUser(loginUser)

const registeredUser = await register({ username, email, password })
setLoginUser(registeredUser)
```

## 前端通用组件

### `frontend/src/components/BaseChart.vue`

ECharts 图表基础组件。

核心能力：
- 注册当前项目需要的 `LineChart`、`BarChart`、`PieChart`。
- 接收 `option` 并调用 `setOption`。
- 支持 `height` 控制图表高度。
- 支持 `loading` 显示 ECharts 加载态。
- 使用 `ResizeObserver` 监听容器尺寸变化并自动 `resize`。
- 组件卸载时销毁图表实例。

Props：

```ts
option: EChartsCoreOption
height?: string
loading?: boolean
```

使用示例：

```vue
<script setup lang="ts">
import BaseChart from '@/components/BaseChart.vue'
import type { EChartsCoreOption } from 'echarts/core'

const option: EChartsCoreOption = {
  tooltip: {
    trigger: 'axis',
  },
  xAxis: {
    type: 'category',
    data: ['周一', '周二', '周三'],
  },
  yAxis: {
    type: 'value',
  },
  series: [
    {
      name: '新增笔记',
      type: 'line',
      data: [3, 7, 5],
    },
  ],
}
</script>

<template>
  <BaseChart :option="option" height="320px" />
</template>
```

注意事项：
- 当前只注册了折线图、柱状图和饼图；如果要用雷达图、地图等，需要在组件中额外注册对应 ECharts 模块。
- 当前组件位于 `frontend/src/components/BaseChart.vue`，不是 `components/charts/BaseChart.vue`。
- 使用前需要确保 `frontend/package.json` 中已安装 `echarts`。

### `frontend/src/components/icons/*`

Vue starter 遗留图标组件。

当前文件：
- `IconCommunity.vue`
- `IconDocumentation.vue`
- `IconEcosystem.vue`
- `IconSupport.vue`
- `IconTooling.vue`

注意事项：
- 这些图标主要来自 starter 模板，不是当前业务 UI 的核心组件。
- 新业务页面优先使用 Element Plus Icons 或按页面需要新增明确命名的业务组件。

## 后端工具与组件

### `backend/src/main/java/org/backend/entity/Result.java`

后端统一响应包装。

字段：

```java
Integer code;
String message;
Object data;
```

静态方法：

```java
Result.success()
Result.success(Object data)
Result.error(String message)
```

使用示例：

```java
return Result.success(data);
return Result.error("笔记不存在");
```

注意事项：
- 前端 `request.ts` 依赖 `code === 1` 判断成功。
- 新接口应继续返回 `Result`，避免破坏前端统一请求封装。

### `backend/src/main/java/org/backend/utils/JwtUtils.java`

JWT 生成与解析工具。

核心能力：
- 从 `notepia.jwt.user-secret-key` 和 `notepia.jwt.admin-secret-key` 初始化用户端 / 管理端签名密钥。
- 从 `notepia.jwt.user-ttl` 和 `notepia.jwt.admin-ttl` 分别设置用户端 / 管理端过期时间。
- 生成包含 `userId`、`role` 和 `tokenType` claims 的用户端 / 管理端 JWT。
- 按 token 类型解析 token 并读取 `userId`、`role`。

主要方法：

```java
generateUserToken(Map<String, Object> claims)
generateAdminToken(Map<String, Object> claims)
parseUserToken(String token)
parseAdminToken(String token)
getUserIdFromUserToken(String token)
getRoleFromUserToken(String token)
getUserIdFromAdminToken(String token)
getRoleFromAdminToken(String token)
```

使用示例：

```java
Map<String, Object> claims = new HashMap<>();
claims.put("userId", user.getId());
claims.put("role", user.getRole());
String token = jwtUtils.generateJWT(claims);
```

注意事项：
- JWT 必须携带 `userId` 和 `role`。
- `role` 约定为 `0 = student`，`1 = admin`。

### `backend/src/main/java/org/backend/utils/AuthTokenResolver.java`

Bearer Token 解析工具。

核心能力：
- 从 `Authorization` 请求头中解析 `Bearer <token>`。
- 请求头为空、不是 Bearer 格式或 token 为空时返回 `null`。

主要方法：

```java
resolveToken(HttpServletRequest request)
resolveToken(String authorizationHeader)
```

使用示例：

```java
String token = authTokenResolver.resolveToken(request);
if (token == null) {
    AuthResponseWriter.writeUnauthorized(response, "未登录");
    return false;
}
```

### `backend/src/main/java/org/backend/utils/UserContextHolder.java`

当前请求登录用户上下文。

核心能力：
- 使用 `ThreadLocal<CurrentUser>` 保存当前请求的用户信息。
- 供 Service 层读取当前登录用户 ID 和角色。
- 请求结束后由对应 JWT 拦截器的 `afterCompletion()` 清理。

主要方法：

```java
set(CurrentUser currentUser)
get()
getUserId()
getRole()
isLoggedIn()
clear()
```

使用示例：

```java
Integer userId = UserContextHolder.getUserId();
if (userId == null) {
    throw new BusinessException("未登录");
}
```

注意事项：
- 只应在被登录拦截器保护的请求中依赖该上下文。
- 新增拦截器或异步逻辑时必须注意 `ThreadLocal` 清理问题。

### `backend/src/main/java/org/backend/utils/AuthResponseWriter.java`

认证与授权失败响应写出工具。

核心能力：
- 统一写出 UTF-8 JSON。
- 响应体使用 `Result.error(message)`。
- 支持 `401` 和 `403`。

主要方法：

```java
writeUnauthorized(response, message)
writeForbidden(response, message)
writeError(response, status, message)
```

使用示例：

```java
AuthResponseWriter.writeUnauthorized(response, "未登录");
AuthResponseWriter.writeForbidden(response, "无管理员权限");
```

### `backend/src/main/java/org/backend/utils/PasswordConfig.java`

密码编码器配置。

核心能力：
- 注册 `PasswordEncoder` Bean。
- 当前实现为 `BCryptPasswordEncoder`。

使用示例：

```java
String encoded = passwordEncoder.encode(rawPassword);
boolean matched = passwordEncoder.matches(rawPassword, user.getPassword());
```

注意事项：
- 注册和登录都应使用同一个 `PasswordEncoder` Bean。
- 不要明文保存密码。

### `backend/src/main/java/org/backend/utils/SecurityConfig.java`

Spring Security 基础配置。

当前行为：
- 关闭 CSRF。
- 关闭默认表单登录。
- 关闭 HTTP Basic。
- 关闭 logout。
- 放行所有请求。

注意事项：
- 当前项目认证仍由自定义 JWT 拦截器处理。
- 不要误以为这里的 `permitAll()` 表示后台接口无保护；后台保护由 `JwtTokenUserInterceptor` 和 `JwtTokenAdminInterceptor` 执行。

### `backend/src/main/java/org/backend/utils/WebConfig.java`

Spring MVC 拦截器注册配置。

当前注册：
- `JwtTokenUserInterceptor` 作用于 `/api/user/**`，排除 `/api/user/login`、`/api/user/register` 和 `/api/user/reset-password`。
- `JwtTokenAdminInterceptor` 作用于 `/api/admin/**`，排除 `/api/admin/login`。

注意事项：
- 新增用户侧受保护接口时，优先放到 `/api/user/**`；新增管理端接口时放到 `/api/admin/**`。
- 如需新增公开接口，应避免误落入 `/api/user/**` 或 `/api/admin/**` 受保护命名空间。

### `backend/src/main/java/org/backend/interceptor/JwtTokenUserInterceptor.java`

登录校验拦截器。

核心能力：
- 解析 Bearer Token。
- 从 JWT 中读取 `userId` 与 `role`。
- 写入 `UserContextHolder`。
- 登录失败时返回 `401`。
- 请求结束后清理 `UserContextHolder`。

当前需要登录的范围：
- `/api/user/profile`
- `/api/user/stats`
- `/api/user/notes`
- `/api/user/note/**`
- `/api/user/comments`
- `/api/user/email`
- `/api/user/account`
- `/api/user/verification/send-code`

注意事项：
- 新增学生侧写接口时，优先放到 `/api/user/**`，以复用现有拦截链路。
- `/api/user/register`、`/api/user/login` 和 `/api/user/reset-password` 当前显式排除，不要求登录。

### `backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java`

管理员权限拦截器。

核心能力：
- 读取 `UserContextHolder`。
- 未登录返回 `401`。
- 已登录但 `role != 1` 返回 `403`。
- 管理员放行。

使用边界：
- 仅用于 `/api/admin/**`。
- 前端后台路由守卫只是体验优化，真正管理员权限依赖该拦截器。

### `backend/src/main/java/org/backend/exception/BusinessException.java`

业务异常。

使用示例：

```java
throw new BusinessException("课程不存在");
```

注意事项：
- 可预期业务失败优先抛 `BusinessException`。
- 不要用 `RuntimeException` 直接承载用户可见业务提示。

### `backend/src/main/java/org/backend/exception/GlobalExceptionHandler.java`

全局异常处理器。

当前处理：
- `BusinessException`
- `MethodArgumentNotValidException`
- `BindException`
- `ConstraintViolationException`
- `DuplicateKeyException`
- 兜底 `Exception`

统一返回：

```java
Result.error(message)
```

注意事项：
- DTO 参数校验失败会返回第一个字段错误信息。
- 数据库唯一约束冲突统一返回 `数据已存在`。
- 未分类异常会记录错误日志，并返回 `服务器异常`。

## 新增工具或组件时的约定

- 前端通用请求逻辑放在 `frontend/src/utils`，业务接口封装放在 `frontend/src/api`。
- 前端可复用 UI 组件放在 `frontend/src/components`，页面级组件放在 `frontend/src/views`。
- 后端跨 Controller / Service 复用的工具放在 `org.backend.utils`。
- 后端权限逻辑优先放在拦截器或 Service 层，不放在 Controller 里堆判断。
- 新增公开契约、权限行为或响应格式时，同步更新 `docs/references/api-contracts.md` 和 `docs/references/permissions-matrix.md`。

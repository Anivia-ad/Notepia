# Apifox 一键登录联动配置指南

## 目的

在 Apifox 中只需点一次「用户登录」或「管理员登录」的 **发送**，后续所有受保护接口自动带上 `Authorization: Bearer <token>`，不用每次手动复制粘贴。

事实来源：

- 后端拦截器 `JwtTokenUserInterceptor` / `JwtTokenAdminInterceptor` 通过 `AuthTokenResolver` 读取 `Authorization: Bearer <token>` 头。
- OpenAPI 文件 `securitySchemes` 已统一为 HTTP Bearer JWT 方案：`userJwt`、`adminJwt`。
- 所有需要登录的接口都在 `security` 字段标注好对应方案。

## 关键铁律：变量名两处必须一致

```
环境管理 → 变量名:  token
接口 Auth 标签页 → Token: {{token}}
```

只要这两处对得上，登录脚本写入哪个变量、Auth 引用的就是哪个变量。如果一处叫 `token`、另一处填 `{{userToken}}`，Apifox 解析后会得到空字符串，请求实际只带 `Authorization: Bearer `（Bearer 后空白），后端 JWT 解析失败返回 `登录状态无效或已过期`。

本指南统一使用：

| 变量名       | 用途                                |
| ------------ | ----------------------------------- |
| `token`      | 普通用户 JWT（`/api/user/**`）      |
| `adminToken` | 管理员 JWT（`/api/admin/**`）       |

## 一次性配置（共 4 步）

### 步骤 1：导入 OpenAPI 文件

Apifox 项目 → **设置** → **导入数据** → **OpenAPI / Swagger** → 选择 `docs/generated/openapi.json` → 导入。

### 步骤 2：建一个环境，准备两个变量

Apifox 顶部环境下拉框 → **管理环境** → 新建 / 选中 `开发环境`，添加变量：

| 变量名         | 类型   | 本地值                  | 说明                                |
| -------------- | ------ | ----------------------- | ----------------------------------- |
| `token`        | string | （留空）                | 普通用户登录后由后置脚本写入        |
| `adminToken`   | string | （留空）                | 管理员登录后由后置脚本写入          |
| `userId`       | string | （留空）                | 登录后写入，可用于调试自有数据      |
| `adminUserId`  | string | （留空）                | 管理员登录后写入                    |

> 前置 URL（如 `http://localhost:8080`）也建议放在环境里，方便后续切换部署。

保存后把环境切到 `开发环境`。

### 步骤 3：在每个受保护接口的 Auth 标签页绑定环境变量

打开任意带 🔒 的接口 → **Auth** 标签页：

- **可选用的鉴权组件**：选择 `userJwt`（管理员接口选 `adminJwt`）
- **Authorization Token**：填 `{{token}}`（管理员填 `{{adminToken}}`）

> 提示：如果接口数量多，可以在「分类目录」级别配置 `Auth = 继承父级`，然后在两个根目录（用户域 / 后台域）各设置一次默认 Auth，下层接口自动继承。

### 步骤 4：给两个登录接口挂后置脚本

#### `POST /api/user/login` → **后置操作** → **自定义脚本**

```javascript
// 把登录响应里的 token 写入环境变量 token
const body = pm.response.json();
if (body && body.code === 1 && body.data && body.data.token) {
  pm.environment.set('token', body.data.token);
  pm.environment.set('userId', body.data.userId);
  pm.environment.set('username', body.data.username);
  console.log('[Apifox] token 已写入环境变量');
} else {
  console.warn('[Apifox] 登录失败或响应格式异常，未写入 token', body);
}
```

#### `POST /api/admin/login` → **后置操作** → **自定义脚本**

```javascript
const body = pm.response.json();
if (body && body.code === 1 && body.data && body.data.token) {
  pm.environment.set('adminToken', body.data.token);
  pm.environment.set('adminUserId', body.data.userId);
  console.log('[Apifox] adminToken 已写入环境变量');
} else {
  console.warn('[Apifox] 管理员登录失败或响应格式异常，未写入 adminToken', body);
}
```

> 选填：如果你常用 GitHub ticket 兑换登录，给 `POST /api/oauth/exchange/github` 也挂一份相同的脚本（写入 `token`），三种登录入口共享同一个变量。

## 联调一次

1. 切到 `开发环境`。
2. 打开 `POST /api/user/login`，请求体 Apifox 已自动回填示例 `{ "username": "ami", "password": "1111" }`。
3. 点击 **发送**，控制台应打印 `[Apifox] token 已写入环境变量`，鼠标悬停在右上角环境名上能看到 `token` 已被填上 JWT。
4. 打开任意带 🔒 标记的接口（例如 `GET /api/user/profile`），不动任何鉴权配置直接发送，Apifox 会拼出 `Authorization: Bearer eyJ...`，后端拦截器放行，返回 200。
5. 后台接口同理：先 `POST /api/admin/login`，再调任何 `/api/admin/**` 接口。

## 排错清单（401 调不过来必看）

`{ "code": 0, "message": "登录状态无效或已过期" }` 几乎都是 Apifox 这一端发出去的 Authorization 头不对。打开响应面板的 **「实际请求」** 看 Headers 里的 `Authorization`，对照下表：

| 看到的头                        | 含义                                | 修复                                     |
| ------------------------------- | ----------------------------------- | ---------------------------------------- |
| 没有 `Authorization` 头         | 接口没绑 Auth 或继承断了            | Auth 标签页选 `userJwt` / `adminJwt`     |
| `Bearer {{token}}` 字面量       | 没选环境，或变量名拼错              | 顶部切到 `开发环境`，检查变量名拼写       |
| `Bearer ` 后面空白              | 环境变量为空，登录脚本没生效        | 重存登录后置脚本，重发登录看控制台日志   |
| `Bearer Bearer eyJ...`          | 双 Bearer 前缀                      | Auth 中 Token 字段只填 `{{token}}`，不要再加 `Bearer ` |
| `Bearer eyJ...` 看起来对仍 401  | token 已过期 / 用 user token 调 admin / 后端重启过 secret | 重新点登录刷新；区分 `token`/`adminToken` |

## 在文件里的位置

- `docs/generated/openapi.json` — 含 `userJwt` / `adminJwt` Bearer 方案、登录接口后置脚本说明、所有受保护接口的 `security` 标注。
- `docs/generated/apifox-setup.md` — 本指南。

## 涉及的实现细节

- 拦截器读取的 Header：`Authorization: Bearer <token>`，定义在 `backend/src/main/java/org/backend/utils/AuthTokenResolver.java`。
- 用户拦截器：`backend/src/main/java/org/backend/interceptor/JwtTokenUserInterceptor.java`。
- 管理员拦截器：`backend/src/main/java/org/backend/interceptor/JwtTokenAdminInterceptor.java`。
- 登录响应字段固定为 `LoginResponse { token, userId, username, email, role, avatar }`，由 `org.backend.vo.LoginResponse` 决定。

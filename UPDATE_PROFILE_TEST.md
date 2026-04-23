# 用户信息更新功能 - 测试指南

## 已完成的工作

### 后端改动
1. ✅ 数据库迁移文件 `V2__add_user_profile_fields.sql` - 添加 nickname 和 bio 字段
2. ✅ 更新 `User` 实体类 - 添加 nickname 和 bio 属性
3. ✅ 更新 `UserProfileVO` - 包含 nickname 和 bio 字段
4. ✅ 创建 `UpdateUserRequest` DTO - 用于接收更新请求
5. ✅ 在 `UserService` 接口添加 `updateUser` 方法
6. ✅ 在 `UserServiceImpl` 实现更新逻辑（含密码验证、邮箱唯一性检查）
7. ✅ 在 `UserMapper` 添加 `update` 方法和 XML 映射
8. ✅ 在 `UserController` 添加 `PUT /api/user/profile` 接口

### 前端改动
1. ✅ 更新 `UserProfile` 类型定义 - 添加 nickname 和 bio
2. ✅ 新增 `UpdateUserRequest` 类型
3. ✅ 在 `user.ts` API 中添加 `updateUserProfile` 方法
4. ✅ 更新 `UpdateView.vue` 调用真实API替换模拟数据

## 测试步骤

### 1. 启动后端服务
```powershell
cd E:\AI_App\cxsj\backend
.\mvnw spring-boot:run
```

**注意**: 首次启动时，Flyway会自动执行 `V2__add_user_profile_fields.sql` 迁移脚本，为 user 表添加 nickname 和 bio 字段。

### 2. 启动前端服务
```powershell
cd E:\AI_App\cxsj\frontend
pnpm dev
```

### 3. 测试流程

#### 测试1: 加载用户信息
1. 登录系统（使用已有账号，如 secher/123456）
2. 进入个人中心
3. 点击"修改个人信息"
4. 验证页面是否正确显示：
   - 用户名（禁用状态）
   - 邮箱
   - 昵称（可能为空）
   - 个人简介（可能为空）
   - 头像（如果有）

#### 测试2: 更新基本信息
1. 修改邮箱（确保使用未注册的邮箱）
2. 填写昵称
3. 填写个人简介
4. 点击"保存修改"
5. 验证：
   - 显示成功提示
   - 自动跳转到个人中心
   - 再次进入修改页面，数据已保存

#### 测试3: 修改密码
1. 输入旧密码
2. 输入新密码（至少6位）
3. 确认新密码
4. 点击"保存修改"
5. 验证：
   - 显示成功提示
   - 使用新密码可以登录

#### 测试4: 错误处理
1. **邮箱已被使用**: 尝试使用已注册的邮箱
2. **密码不一致**: 两次输入的新密码不同
3. **旧密码错误**: 输入错误的旧密码
4. **必填项验证**: 邮箱格式不正确

### 4. API 端点

**获取用户信息**
```
GET /api/user/profile
Headers: Authorization: Bearer {token}
```

**更新用户信息**
```
PUT /api/user/profile
Headers: Authorization: Bearer {token}
Content-Type: application/json

Body:
{
  "email": "newemail@example.com",
  "nickname": "我的昵称",
  "bio": "这是我的个人简介",
  "oldPassword": "旧密码",  // 可选，仅在修改密码时需要
  "newPassword": "新密码"   // 可选
}
```

## 注意事项

1. **头像上传**: 当前版本保留了头像上传的UI，但后端尚未实现头像上传接口。如需实现，需要：
   - 添加文件上传接口
   - 配置静态资源访问
   - 更新用户头像URL

2. **数据库迁移**: 如果之前已经运行过项目，需要确保 Flyway 迁移成功执行。可以检查数据库 user 表是否有 nickname 和 bio 字段。

3. **密码安全**: 密码使用 BCrypt 加密存储，符合安全最佳实践。

4. **邮箱唯一性**: 系统会检查邮箱是否已被其他用户使用。

## 常见问题

### Q: 启动后端时报错 "Table 'user' doesn't have column 'nickname'"
A: 确保 Flyway 迁移文件已正确执行。检查数据库中 user 表结构，或手动执行 V2 迁移脚本。

### Q: 前端调用API返回401错误
A: 确保已登录且 token 有效。检查 localStorage 中是否有 loginUser 数据。

### Q: 更新成功后数据未刷新
A: 当前实现在更新成功后会跳转到个人中心页面。如需在当前页面刷新，可以重新调用 getUserProfile()。

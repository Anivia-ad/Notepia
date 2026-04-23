# 163邮箱配置指南

## 一、获取163邮箱授权码

### 1. 登录163邮箱
访问 https://mail.163.com/ 并登录你的邮箱账号

### 2. 开启SMTP服务
1. 点击顶部导航栏的 **设置**
2. 选择 **POP3/SMTP/IMAP**
3. 找到 **IMAP/SMTP服务** 或 **POP3/SMTP服务**
4. 点击 **开启** 按钮

### 3. 生成授权码
1. 开启服务后，系统会提示你设置授权码
2. 按照提示完成手机验证
3. 系统会生成一个16位的授权码（类似：`ABCD1234EFGH5678`）
4. **重要**: 请复制并保存这个授权码，它只会显示一次

### 4. 注意事项
- 授权码不是你的邮箱登录密码
- 授权码可以多次生成，新生成的会使旧的失效
- 如果忘记密码，可以重新生成授权码

## 二、配置项目环境变量

### 1. 编辑 .env 文件
打开项目根目录下的 `.env` 文件，修改以下配置：

```env
# 邮件配置（163邮箱）
MAIL_USERNAME=your_email@163.com
MAIL_PASSWORD=your_authorization_code
```

将 `your_email@163.com` 替换为你的真实163邮箱地址  
将 `your_authorization_code` 替换为你刚才获取的授权码

**示例：**
```env
MAIL_USERNAME=zhangsan@163.com
MAIL_PASSWORD=ABCD1234EFGH5678
```

### 2. 重启后端服务
修改配置后，需要重启Spring Boot应用使配置生效

## 三、测试邮件发送

### 1. 启动后端服务
```bash
cd backend
.\mvnw.cmd spring-boot:run
```

### 2. 测试发送验证码
1. 访问前端的安全设置页面
2. 在"修改密码"部分点击"发送验证码"
3. 检查你的163邮箱是否收到验证码邮件

### 3. 查看后端日志
如果邮件发送成功，后端日志会显示：
```
向邮箱 xxx@163.com 发送验证码: 123456
验证码邮件已发送至: xxx@163.com
```

如果发送失败，会显示错误信息，请根据错误信息排查问题

## 四、常见问题排查

### 问题1: 邮件发送失败 - Authentication failed
**原因**: 授权码错误或未正确配置

**解决方案**:
1. 确认使用的是授权码，而不是邮箱密码
2. 检查 `.env` 文件中 `MAIL_PASSWORD` 是否正确
3. 重新生成授权码并更新配置

### 问题2: 邮件发送失败 - Connection timed out
**原因**: 网络连接问题或防火墙阻止

**解决方案**:
1. 检查网络连接
2. 确认防火墙允许访问 smtp.163.com:465
3. 尝试使用其他网络环境

### 问题3: 邮件进入垃圾箱
**原因**: 邮件内容被识别为垃圾邮件

**解决方案**:
1. 将发件人邮箱添加到联系人
2. 标记邮件为"非垃圾邮件"
3. 避免频繁发送相同内容的邮件

### 问题4: 提示"邮件服务未配置"
**原因**: Spring Mail依赖未正确加载

**解决方案**:
1. 确认 `pom.xml` 中已添加 `spring-boot-starter-mail` 依赖
2. 运行 `mvn clean install` 重新构建项目
3. 检查 `application.yml` 中的邮件配置是否正确

## 五、其他邮箱配置参考

如果你使用的是其他邮箱服务商，可以参考以下配置：

### QQ邮箱
```yaml
spring:
  mail:
    host: smtp.qq.com
    port: 465
    username: your_email@qq.com
    password: your_authorization_code
    properties:
      mail:
        smtp:
          auth: true
          ssl:
            enable: true
```

### Gmail
```yaml
spring:
  mail:
    host: smtp.gmail.com
    port: 587
    username: your_email@gmail.com
    password: your_app_password
    properties:
      mail:
        smtp:
          auth: true
          starttls:
            enable: true
```

### Outlook/Hotmail
```yaml
spring:
  mail:
    host: smtp-mail.outlook.com
    port: 587
    username: your_email@outlook.com
    password: your_password
    properties:
      mail:
        smtp:
          auth: true
          starttls:
            enable: true
```

## 六、安全建议

1. **不要将授权码提交到版本控制系统**
   - 确保 `.env` 文件已添加到 `.gitignore`
   - 生产环境使用环境变量或密钥管理服务

2. **定期更换授权码**
   - 建议每3-6个月更换一次
   - 发现异常立即更换

3. **限制发送频率**
   - 当前已实现60秒间隔限制
   - 可根据需要调整

4. **监控邮件发送情况**
   - 记录发送日志
   - 监控失败率
   - 设置告警机制

## 七、生产环境建议

1. **使用专业的邮件服务**
   - SendGrid
   - Amazon SES
   - 阿里云邮件推送
   - 腾讯云邮件服务

2. **使用Redis存储验证码**
   - 支持分布式部署
   - 自动过期清理
   - 更高的可靠性

3. **添加邮件模板**
   - 使用Thymeleaf等模板引擎
   - 美化邮件样式
   - 支持HTML格式

4. **增加重试机制**
   - 发送失败时自动重试
   - 记录失败原因
   - 通知管理员

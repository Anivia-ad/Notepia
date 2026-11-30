package org.backend.service;

import me.zhyd.oauth.model.AuthUser;
import org.backend.vo.LoginResponse;

public interface OAuthLoginService {
    /**
     * 按明确传入的 provider 与平台用户唯一 ID 查找或创建本地账号并签发本站 JWT，不按邮箱推断账号归属。
     */
    LoginResponse login(String provider, AuthUser identity);

    String createLoginTicket(LoginResponse loginResponse);

    LoginResponse exchangeLoginTicket(String ticket);

    void saveStateRedirect(String provider, String state, String redirect);

    String consumeStateRedirect(String provider, String state);
}

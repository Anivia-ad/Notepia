package org.backend.service;

import me.zhyd.oauth.model.AuthUser;
import org.backend.vo.LoginResponse;

public interface OAuthLoginService {
    LoginResponse loginWithGithub(AuthUser data);

    String createLoginTicket(LoginResponse loginResponse);

    LoginResponse exchangeLoginTicket(String ticket);
}

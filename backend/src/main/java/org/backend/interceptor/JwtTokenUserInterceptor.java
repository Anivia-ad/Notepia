package org.backend.interceptor;

import static org.backend.constant.MessageConstant.USER_LOGIN_EXPIRED;

import org.backend.entity.CurrentUser;
import org.backend.utils.JwtUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * 用户端 JWT 拦截器
 * 校验 Token 合法性并将用户信息写入请求上下文
 */
@Component
public class JwtTokenUserInterceptor extends AbstractJwtTokenInterceptor {

    @Autowired
    private JwtUtils jwtUtils;

    @Override
    protected String getEndpointDescription() {
        return "用户接口";
    }

    @Override
    protected String getUnauthorizedMessage() {
        return USER_LOGIN_EXPIRED;
    }

    @Override
    protected CurrentUser authenticate(String token) {
        Integer userId = jwtUtils.getUserIdFromUserToken(token);
        Integer role = jwtUtils.getRoleFromUserToken(token);
        return new CurrentUser(userId, role);
    }
}

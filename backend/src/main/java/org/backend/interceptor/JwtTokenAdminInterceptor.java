package org.backend.interceptor;

import static org.backend.constant.MessageConstant.ADMIN_ACCESS_FORBIDDEN;
import static org.backend.constant.MessageConstant.ADMIN_LOGIN_EXPIRED;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.backend.entity.CurrentUser;
import org.backend.utils.AuthResponseWriter;
import org.backend.utils.JwtUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * 管理员端 JWT 拦截器
 * 校验 Token 合法性并确保角色为管理员 (role = 1)
 */
@Component
public class JwtTokenAdminInterceptor extends AbstractJwtTokenInterceptor {
    private static final Logger log = LoggerFactory.getLogger(JwtTokenAdminInterceptor.class);
    private static final int ADMIN_ROLE = 1;

    @Autowired
    private JwtUtils jwtUtils;

    @Override
    protected String getEndpointDescription() {
        return "管理员接口";
    }

    @Override
    protected String getUnauthorizedMessage() {
        return ADMIN_LOGIN_EXPIRED;
    }

    @Override
    protected CurrentUser authenticate(String token) {
        Integer userId = jwtUtils.getUserIdFromAdminToken(token);
        Integer role = jwtUtils.getRoleFromAdminToken(token);
        return new CurrentUser(userId, role);
    }

    @Override
    protected boolean authorize(CurrentUser user, HttpServletRequest request, HttpServletResponse response) throws Exception {
        if (user.getRole() != ADMIN_ROLE) {
            log.info("管理员接口权限不足，拒绝访问 {} {}, userId={}, role={}",
                    request.getMethod(), request.getRequestURI(), user.getUserId(), user.getRole());
            AuthResponseWriter.writeForbidden(response, ADMIN_ACCESS_FORBIDDEN);
            return false;
        }
        return true;
    }
}

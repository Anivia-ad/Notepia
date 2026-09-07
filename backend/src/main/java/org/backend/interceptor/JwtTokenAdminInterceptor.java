package org.backend.interceptor;

import static org.backend.constant.MessageConstant.*;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.backend.entity.CurrentUser;
import org.backend.utils.AuthResponseWriter;
import org.backend.utils.AuthTokenResolver;
import org.backend.utils.JwtUtils;
import org.backend.utils.UserContextHolder;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Slf4j
@Component
public class JwtTokenAdminInterceptor implements HandlerInterceptor {
    private static final int ADMIN_ROLE = 1;

    @Autowired
    private JwtUtils jwtUtils;

    @Autowired
    private AuthTokenResolver authTokenResolver;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        String requestURI = request.getRequestURI();
        String method = request.getMethod();
        String token = authTokenResolver.resolveToken(request);

        if (token == null) {
            log.info("管理员接口未携带有效 Bearer Token，拒绝访问: {} {}", method, requestURI);
            AuthResponseWriter.writeUnauthorized(response, ADMIN_LOGIN_EXPIRED);
            return false;
        }

        try {
            Integer userId = jwtUtils.getUserIdFromAdminToken(token);
            Integer role = jwtUtils.getRoleFromAdminToken(token);

            if (userId == null || role == null) {
                throw new IllegalStateException("JWT claims 缺少 userId 或 role");
            }

            if (role != ADMIN_ROLE) {
                log.info("管理员接口权限不足，拒绝访问 {} {}, userId={}, role={}", method, requestURI, userId, role);
                AuthResponseWriter.writeForbidden(response, ADMIN_ACCESS_FORBIDDEN);
                return false;
            }

            UserContextHolder.set(new CurrentUser(userId, role));
            log.info("管理员接口 JWT 校验通过，放行 {} {}, userId={}", method, requestURI, userId);
            return true;
        } catch (Exception e) {
            log.info("管理员 JWT 校验失败，返回 401 {} {}", method, requestURI, e);
            AuthResponseWriter.writeUnauthorized(response, ADMIN_LOGIN_EXPIRED);
            return false;
        }
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, @Nullable Exception ex) {
        UserContextHolder.clear();
    }
}

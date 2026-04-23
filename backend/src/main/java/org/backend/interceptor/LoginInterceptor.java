package org.backend.interceptor;

/**
 * 登录校验拦截器，负责识别请求中的登录态并写入当前用户上下文。
 */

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

/**
 * 后端统一保护 /api/admin/**，把“只有管理员能访问后台接口”这条规则真正落地
 */
@Slf4j
@Component
public class LoginInterceptor implements HandlerInterceptor {
    @Autowired
    private JwtUtils jwtUtils;

    @Autowired
    private AuthTokenResolver authTokenResolver;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        String requestURI = request.getRequestURI();
        String method = request.getMethod();

        if (!shouldCheckLogin(requestURI, method)) {
            log.info("公开接口，放行 {} {}", method, requestURI);
            return true;
        }

        String token = authTokenResolver.resolveToken(request);
        if (token == null) {
            log.info("未携带有效 Bearer Token，返回 401");
            AuthResponseWriter.writeUnauthorized(response, "未登录");
            return false;
        }

        try {
            Integer userId = jwtUtils.getUserId(token);
            Integer role = jwtUtils.getRole(token);

            if (userId == null || role == null) {
                log.info("JWT claims 缺少 userId 或 role，返回 401");
                AuthResponseWriter.writeUnauthorized(response, "登录状态无效或已过期");
                return false;
            }

            UserContextHolder.set(new CurrentUser(userId, role));
            log.info("登录校验通过，放行 userId={}, role={}", userId, role);
            return true;
        } catch (Exception e) {
            log.info("JWT 校验失败，返回 401", e);
            AuthResponseWriter.writeUnauthorized(response, "登录状态无效或已过期");
            return false;
        }
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, @Nullable Exception ex) throws Exception {
        UserContextHolder.clear();
    }

    private boolean shouldCheckLogin(String requestURI, String method) {
        if (requestURI.startsWith("/api/admin/")) {
            return true;
        }

        // 用户个人信息、统计数据、笔记列表和邮箱修改需要登录
        if (requestURI.startsWith("/api/user/profile")
                || requestURI.startsWith("/api/user/stats")
                || requestURI.startsWith("/api/user/notes")
                || requestURI.equals("/api/user/email")) {
            return true;
        }

        // 注销账号需要登录
        if ("DELETE".equalsIgnoreCase(method) && requestURI.equals("/api/user/account")) {
            return true;
        }

        if ("GET".equalsIgnoreCase(method) && requestURI.matches("^/api/note/\\d+/edit$")) {
            return true;
        }

        if ("POST".equalsIgnoreCase(method) || "PUT".equalsIgnoreCase(method) || "DELETE".equalsIgnoreCase(method)) {
            return requestURI.startsWith("/api/note") || requestURI.startsWith("/api/comment");
        }
        return false;
    }
}

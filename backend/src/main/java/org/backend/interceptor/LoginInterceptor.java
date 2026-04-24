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
        boolean loginRequired = shouldCheckLogin(requestURI, method);
        String token = authTokenResolver.resolveToken(request);

        if (!loginRequired) {
            return handlePublicRequest(token, method, requestURI, response);
        }

        if (token == null) {
            log.info("未携带有效 Bearer Token，返回 401");
            AuthResponseWriter.writeUnauthorized(response, "未登录");
            return false;
        }

        try {
            CurrentUser currentUser = buildCurrentUser(token);
            UserContextHolder.set(currentUser);
            log.info("登录校验通过，放行 userId={}, role={}", currentUser.getUserId(), currentUser.getRole());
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

    private boolean handlePublicRequest(String token, String method, String requestURI, HttpServletResponse response) throws Exception {
        if (token == null) {
            log.info("公开接口匿名访问，放行 {} {}", method, requestURI);
            return true;
        }

        try {
            CurrentUser currentUser = buildCurrentUser(token);
            UserContextHolder.set(currentUser);
            log.info("公开接口识别到登录用户，写入上下文 userId={}, role={}, {} {}", currentUser.getUserId(), currentUser.getRole(), method, requestURI);
            return true;
        } catch (Exception e) {
            log.info("公开接口 Bearer Token 无效，返回 401 {} {}", method, requestURI, e);
            UserContextHolder.clear();
            AuthResponseWriter.writeUnauthorized(response, "登录状态无效或已过期");
            return false;
        }
    }

    private CurrentUser buildCurrentUser(String token) {
        Integer userId = jwtUtils.getUserId(token);
        Integer role = jwtUtils.getRole(token);

        if (userId == null || role == null) {
            throw new IllegalStateException("JWT claims 缺少 userId 或 role");
        }

        return new CurrentUser(userId, role);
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

package org.backend.interceptor;

import cn.hutool.json.JSONUtil;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.backend.entity.CurrentUser;
import org.backend.entity.Result;
import org.backend.utils.AuthTokenResolver;
import org.backend.utils.JwtUtils;
import org.backend.utils.UserContextHolder;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;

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
            log.info("公开接口，放行: {} {}", method, requestURI);
            return true;
        }

        String token = authTokenResolver.resolveToken(request);
        if (token == null) {
            log.info("未携带有效 Bearer Token，返回 401");
            writeUnauthorized(response, "未登录");
            return false;
        }

        try {
            Integer userId = jwtUtils.getUserId(token);
            Integer role = jwtUtils.getRole(token);

            if (userId == null || role == null) {
                log.info("JWT claims 缺少 userId 或 role，返回 401");
                writeUnauthorized(response, "登录状态无效或已过期");
                return false;
            }

            UserContextHolder.set(new CurrentUser(userId, role));
            log.info("登录校验通过，放行: userId={}, role={}", userId, role);
            return true;
        } catch (Exception e) {
            log.info("JWT 校验失败，返回 401");
            writeUnauthorized(response, "登录状态无效或已过期");
            return false;
        }
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, @Nullable Exception ex) throws Exception {
        UserContextHolder.clear();
    }

    private boolean shouldCheckLogin(String requestURI, String method) {
        if ("POST".equalsIgnoreCase(method) || "PUT".equalsIgnoreCase(method) || "DELETE".equalsIgnoreCase(method)) {
            return requestURI.startsWith("/api/note") || requestURI.startsWith("/api/comment");
        }
        return false;
    }

    private void writeUnauthorized(HttpServletResponse response, String message) throws Exception {
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write(JSONUtil.toJsonStr(Result.error(message)));
    }
}

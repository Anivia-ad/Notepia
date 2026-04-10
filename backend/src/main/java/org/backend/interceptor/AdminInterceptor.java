package org.backend.interceptor;

/**
 * 管理员权限拦截器，拦截并校验后台管理接口访问权限。
 */

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.backend.entity.CurrentUser;
import org.backend.utils.AuthResponseWriter;
import org.backend.utils.UserContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Slf4j
@Component
public class AdminInterceptor implements HandlerInterceptor {
    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        String requestURI = request.getRequestURI();
        String method = request.getMethod();

        CurrentUser currentUser = UserContextHolder.get();

        if (currentUser == null) {
            log.info("管理员接口未登录，拒绝访问: {} {}", method, requestURI);
            AuthResponseWriter.writeUnauthorized(response, "未登录");
            return false;
        }

        Integer role = currentUser.getRole();
        if (role == null || role != 1) {
            log.info("管理员接口权限不足，拒绝访问 {} {}, userId={}, role={}",
                    method, requestURI, currentUser.getUserId(), role);
            AuthResponseWriter.writeForbidden(response, "无管理员权限");
            return false;
        }
        log.info("管理员接口校验通过，放行 {} {}, userId={}",
                method, requestURI, currentUser.getUserId());
        return true;
    }
}

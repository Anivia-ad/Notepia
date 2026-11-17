package org.backend.interceptor;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.backend.entity.CurrentUser;
import org.backend.utils.AuthResponseWriter;
import org.backend.utils.AuthTokenResolver;
import org.backend.utils.UserContextHolder;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * JWT 鉴权抽象拦截器基类
 * 统一封装 Bearer Token 解析、上下文绑定与清理、未授权异常处理流程。
 */
public abstract class AbstractJwtTokenInterceptor implements HandlerInterceptor {

    private static final Logger log = LoggerFactory.getLogger(AbstractJwtTokenInterceptor.class);

    @Autowired
    protected AuthTokenResolver authTokenResolver;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        String requestURI = request.getRequestURI();
        String method = request.getMethod();
        String token = authTokenResolver.resolveToken(request);

        if (token == null) {
            log.info("{}未携带有效 Bearer Token，拒绝访问: {} {}", getEndpointDescription(), method, requestURI);
            AuthResponseWriter.writeUnauthorized(response, getUnauthorizedMessage());
            return false;
        }

        try {
            CurrentUser currentUser = authenticate(token);
            if (currentUser == null || currentUser.getUserId() == null || currentUser.getRole() == null) {
                throw new IllegalStateException("JWT claims 缺少 userId 或 role");
            }

            if (!authorize(currentUser, request, response)) {
                return false;
            }

            UserContextHolder.set(currentUser);
            log.info("{} JWT 校验通过，放行 {} {}, userId={}", getEndpointDescription(), method, requestURI, currentUser.getUserId());
            return true;
        } catch (Exception e) {
            log.info("{} JWT 校验失败，返回 401 {} {}", getEndpointDescription(), method, requestURI, e);
            AuthResponseWriter.writeUnauthorized(response, getUnauthorizedMessage());
            return false;
        }
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, @Nullable Exception ex) {
        UserContextHolder.clear();
    }

    /**
     * 当前拦截器管理的端点类型描述，如“管理员接口”或“用户接口”
     */
    protected abstract String getEndpointDescription();

    /**
     * 认证失败或缺失时的提示文案
     */
    protected abstract String getUnauthorizedMessage();

    /**
     * 解析并认证 Token，返回包含 userId 和 role 的 CurrentUser
     */
    protected abstract CurrentUser authenticate(String token);

    /**
     * 角色或细粒度权限校验，默认放行；需要特定角色时由子类重写
     */
    protected boolean authorize(CurrentUser user, HttpServletRequest request, HttpServletResponse response) throws Exception {
        return true;
    }
}

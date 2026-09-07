package org.backend.interceptor;

import org.backend.utils.AuthTokenResolver;
import org.backend.utils.JwtUtils;
import org.backend.utils.UserContextHolder;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/**
 * 与 JwtTokenUserInterceptorTest 对称，覆盖管理员 JWT 拦截器四条核心分支：
 * 1. token 缺失 → 401
 * 2. token 合法且 role=1 → 放行 + 注入 UserContextHolder
 * 3. token 合法但 role=0（学生）→ 403
 * 4. token 解析抛错 → 401
 */
class JwtTokenAdminInterceptorTest {

    private final JwtUtils jwtUtils = mock(JwtUtils.class);
    private final AuthTokenResolver authTokenResolver = mock(AuthTokenResolver.class);

    private JwtTokenAdminInterceptor adminInterceptor;

    @BeforeEach
    void setUp() {
        adminInterceptor = new JwtTokenAdminInterceptor();
        ReflectionTestUtils.setField(adminInterceptor, "jwtUtils", jwtUtils);
        ReflectionTestUtils.setField(adminInterceptor, "authTokenResolver", authTokenResolver);
        UserContextHolder.clear();
    }

    @AfterEach
    void tearDown() {
        UserContextHolder.clear();
    }

    @Test
    void shouldRejectAdminEndpointWhenTokenMissing() throws Exception {
        MockHttpServletRequest request = buildRequest("GET", "/api/admin/stats");
        MockHttpServletResponse response = new MockHttpServletResponse();

        when(authTokenResolver.resolveToken(request)).thenReturn(null);

        boolean allowed = adminInterceptor.preHandle(request, response, new Object());

        assertFalse(allowed);
        assertEquals(401, response.getStatus());
        assertTrue(response.getContentAsString().contains("后台登录已过期，请重新登录"));
        assertNull(UserContextHolder.get());
        verifyNoInteractions(jwtUtils);
    }

    @Test
    void shouldPopulateUserContextForAdminEndpointWhenRoleIsAdmin() throws Exception {
        MockHttpServletRequest request = buildRequest("GET", "/api/admin/stats");
        MockHttpServletResponse response = new MockHttpServletResponse();

        when(authTokenResolver.resolveToken(request)).thenReturn("admin-token");
        when(jwtUtils.getUserIdFromAdminToken("admin-token")).thenReturn(1);
        when(jwtUtils.getRoleFromAdminToken("admin-token")).thenReturn(1);

        boolean allowed = adminInterceptor.preHandle(request, response, new Object());

        assertTrue(allowed);
        assertEquals(200, response.getStatus());
        assertEquals(1, UserContextHolder.getUserId());
        assertEquals(1, UserContextHolder.getRole());
    }

    @Test
    void shouldRejectWhenRoleIsNotAdmin() throws Exception {
        MockHttpServletRequest request = buildRequest("GET", "/api/admin/stats");
        MockHttpServletResponse response = new MockHttpServletResponse();

        when(authTokenResolver.resolveToken(request)).thenReturn("student-token");
        when(jwtUtils.getUserIdFromAdminToken("student-token")).thenReturn(7);
        when(jwtUtils.getRoleFromAdminToken("student-token")).thenReturn(0);

        boolean allowed = adminInterceptor.preHandle(request, response, new Object());

        assertFalse(allowed);
        assertEquals(403, response.getStatus());
        assertTrue(response.getContentAsString().contains("当前账号无后台访问权限"));
        assertNull(UserContextHolder.get());
    }

    @Test
    void shouldRejectAdminEndpointWhenTokenInvalid() throws Exception {
        MockHttpServletRequest request = buildRequest("GET", "/api/admin/stats");
        MockHttpServletResponse response = new MockHttpServletResponse();

        when(authTokenResolver.resolveToken(request)).thenReturn("expired-token");
        when(jwtUtils.getUserIdFromAdminToken("expired-token"))
                .thenThrow(new IllegalArgumentException("expired"));

        boolean allowed = adminInterceptor.preHandle(request, response, new Object());

        assertFalse(allowed);
        assertEquals(401, response.getStatus());
        assertTrue(response.getContentAsString().contains("后台登录已过期，请重新登录"));
        assertNull(UserContextHolder.get());
    }

    private MockHttpServletRequest buildRequest(String method, String requestUri) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setMethod(method);
        request.setRequestURI(requestUri);
        return request;
    }
}

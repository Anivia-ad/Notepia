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

class JwtTokenUserInterceptorTest {

    private final JwtUtils jwtUtils = mock(JwtUtils.class);
    private final AuthTokenResolver authTokenResolver = mock(AuthTokenResolver.class);

    private JwtTokenUserInterceptor loginInterceptor;

    @BeforeEach
    void setUp() {
        loginInterceptor = new JwtTokenUserInterceptor();
        ReflectionTestUtils.setField(loginInterceptor, "jwtUtils", jwtUtils);
        ReflectionTestUtils.setField(loginInterceptor, "authTokenResolver", authTokenResolver);
        UserContextHolder.clear();
    }

    @AfterEach
    void tearDown() {
        UserContextHolder.clear();
    }

    @Test
    void shouldRejectUserEndpointWhenTokenMissing() throws Exception {
        MockHttpServletRequest request = buildRequest("GET", "/api/user/profile");
        MockHttpServletResponse response = new MockHttpServletResponse();

        when(authTokenResolver.resolveToken(request)).thenReturn(null);

        boolean allowed = loginInterceptor.preHandle(request, response, new Object());

        assertFalse(allowed);
        assertEquals(401, response.getStatus());
        assertNull(UserContextHolder.get());
        verifyNoInteractions(jwtUtils);
    }

    @Test
    void shouldPopulateUserContextForUserEndpointWhenTokenIsValid() throws Exception {
        MockHttpServletRequest request = buildRequest("GET", "/api/user/profile");
        MockHttpServletResponse response = new MockHttpServletResponse();

        when(authTokenResolver.resolveToken(request)).thenReturn("valid-token");
        when(jwtUtils.getUserIdFromUserToken("valid-token")).thenReturn(7);
        when(jwtUtils.getRoleFromUserToken("valid-token")).thenReturn(0);

        boolean allowed = loginInterceptor.preHandle(request, response, new Object());

        assertTrue(allowed);
        assertEquals(200, response.getStatus());
        assertEquals(7, UserContextHolder.getUserId());
        assertEquals(0, UserContextHolder.getRole());
    }

    @Test
    void shouldRejectUserEndpointWhenBearerTokenIsInvalid() throws Exception {
        MockHttpServletRequest request = buildRequest("GET", "/api/user/profile");
        MockHttpServletResponse response = new MockHttpServletResponse();

        when(authTokenResolver.resolveToken(request)).thenReturn("expired-token");
        when(jwtUtils.getUserIdFromUserToken("expired-token")).thenThrow(new IllegalArgumentException("expired"));

        boolean allowed = loginInterceptor.preHandle(request, response, new Object());

        assertFalse(allowed);
        assertEquals(401, response.getStatus());
        assertTrue(response.getContentAsString().contains("登录已过期，请重新登录"));
        assertNull(UserContextHolder.get());
    }

    private MockHttpServletRequest buildRequest(String method, String requestUri) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setMethod(method);
        request.setRequestURI(requestUri);
        return request;
    }
}

package org.backend.controller.admin;

import org.backend.exception.GlobalExceptionHandler;
import org.backend.interceptor.JwtTokenAdminInterceptor;
import org.backend.service.ContentComplianceService;
import org.backend.utils.AuthTokenResolver;
import org.backend.utils.JwtUtils;
import org.backend.vo.ContentComplianceRuntimeStatusVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminContentComplianceControllerTest {

    private final ContentComplianceService contentComplianceService =
            mock(ContentComplianceService.class);
    private MockMvc mvc;
    private MockMvc protectedMvc;
    private final JwtUtils jwtUtils = mock(JwtUtils.class);
    private final AuthTokenResolver authTokenResolver = mock(AuthTokenResolver.class);

    @BeforeEach
    void setUp() {
        AdminContentComplianceController controller =
                new AdminContentComplianceController(
                        contentComplianceService
                );

        mvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();

        JwtTokenAdminInterceptor adminInterceptor =
                new JwtTokenAdminInterceptor();
        ReflectionTestUtils.setField(adminInterceptor, "jwtUtils", jwtUtils);
        ReflectionTestUtils.setField(
                adminInterceptor,
                "authTokenResolver",
                authTokenResolver
        );

        protectedMvc = MockMvcBuilders
                .standaloneSetup(controller)
                .addInterceptors(adminInterceptor)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void shouldReloadContentComplianceRuntime() throws Exception {
        mvc.perform(post("/api/admin/content-compliance/reload"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.message").value("success"));

        verify(contentComplianceService).reload();
    }

    @Test
    void shouldReturnContentComplianceRuntimeStatus() throws Exception {
        LocalDateTime loadedAt = LocalDateTime.of(
                2026, 8, 12, 13, 30
        );
        when(contentComplianceService.getRuntimeStatus())
                .thenReturn(new ContentComplianceRuntimeStatusVO(
                        2L,
                        loadedAt,
                        5,
                        4,
                        3,
                        2L,
                        1L,
                        loadedAt.minusMinutes(5)
                ));

        mvc.perform(get("/api/admin/content-compliance/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data.version").value(2))
                .andExpect(jsonPath("$.data.loadedAt")
                        .value("2026-08-12T13:30:00"))
                .andExpect(jsonPath("$.data.rawKeywordCount")
                        .value(5))
                .andExpect(jsonPath("$.data.canonicalKeywordCount")
                        .value(4))
                .andExpect(jsonPath("$.data.pinyinKeywordCount")
                        .value(3))
                .andExpect(jsonPath("$.data.reloadSuccessCount")
                        .value(2))
                .andExpect(jsonPath("$.data.reloadFailureCount")
                        .value(1))
                .andExpect(jsonPath("$.data.lastReloadFailureAt")
                        .value("2026-08-12T13:25:00"))
                .andExpect(jsonPath("$.data.sensitiveWords")
                        .doesNotExist())
                .andExpect(jsonPath("$.data.replacementMap")
                        .doesNotExist());

        verify(contentComplianceService).getRuntimeStatus();
    }

    @Test
    void shouldReturnBusinessErrorWhenReloadFails() throws Exception {
        doThrow(new IllegalStateException("加载内容合规配置失败："
                + "file:D:/config/sensitive-words.txt"))
                .when(contentComplianceService)
                .reload();

        mvc.perform(post("/api/admin/content-compliance/reload"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message")
                        .value("内容合规配置重载失败"))
                .andExpect(jsonPath("$.message")
                        .value(not(containsString("classpath"))))
                .andExpect(jsonPath("$.message")
                        .value(not(containsString(".txt"))))
                .andExpect(jsonPath("$.message")
                        .value(not(containsString("sensitive-words"))));

    }

    @Test
    void shouldProtectNewEndpointsWithAdminInterceptor() throws Exception {
        when(authTokenResolver.resolveToken(
                any(jakarta.servlet.http.HttpServletRequest.class)
        ))
                .thenAnswer(invocation -> {
                    String header = invocation.getArgument(0,
                                    jakarta.servlet.http.HttpServletRequest.class)
                            .getHeader("Authorization");
                    if (header == null) {
                        return null;
                    }
                    return header.substring("Bearer ".length());
                });
        when(jwtUtils.getUserIdFromAdminToken("student-token")).thenReturn(7);
        when(jwtUtils.getRoleFromAdminToken("student-token")).thenReturn(0);
        when(jwtUtils.getUserIdFromAdminToken("admin-token")).thenReturn(1);
        when(jwtUtils.getRoleFromAdminToken("admin-token")).thenReturn(1);

        protectedMvc.perform(get("/api/admin/content-compliance/status"))
                .andExpect(status().isUnauthorized());

        protectedMvc.perform(post("/api/admin/content-compliance/reload")
                        .header("Authorization", "Bearer student-token"))
                .andExpect(status().isForbidden());

        protectedMvc.perform(post("/api/admin/content-compliance/reload")
                        .header("Authorization", "Bearer admin-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1));
    }
}

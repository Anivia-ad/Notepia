package org.backend.controller;

import org.backend.exception.BusinessException;
import org.backend.exception.GlobalExceptionHandler;
import org.backend.service.WeChatMiniappAuthService;
import org.backend.vo.LoginResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.backend.constant.MessageConstant.MINIAPP_AUTH_FAILED;
import static org.backend.constant.MessageConstant.MINIAPP_CODE_REQUIRED;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class MiniappOAuthControllerTest {

    private final WeChatMiniappAuthService miniappAuthService = mock(WeChatMiniappAuthService.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        MiniappOAuthController controller = new MiniappOAuthController(miniappAuthService);
        mvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void loginReturnsIsNewUserTrueForFirstLoginWithoutLeakingOpenIdOrSessionKey() throws Exception {
        LoginResponse response = new LoginResponse(
                "miniapp-jwt-1",
                88,
                "wxma_abcd1234",
                null,
                0,
                "/images/default-avatar.png",
                "微信用户",
                true
        );
        when(miniappAuthService.login("wx-code-001")).thenReturn(response);

        mvc.perform(post("/api/oauth/miniapp/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"wx-code-001\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data.token").value("miniapp-jwt-1"))
                .andExpect(jsonPath("$.data.userId").value(88))
                .andExpect(jsonPath("$.data.email").value(nullValue()))
                .andExpect(jsonPath("$.data.role").value(0))
                .andExpect(jsonPath("$.data.isNewUser").value(true))
                .andExpect(content().string(not(containsString("openid"))))
                .andExpect(content().string(not(containsString("openId"))))
                .andExpect(content().string(not(containsString("session_key"))))
                .andExpect(content().string(not(containsString("sessionKey"))));
    }

    @Test
    void loginReturnsIsNewUserFalseForExistingUser() throws Exception {
        LoginResponse response = new LoginResponse(
                "miniapp-jwt-2",
                88,
                "linxi",
                "linxi@campus.edu",
                0,
                "/api/files/avatars/u88_abc.png",
                "林溪",
                false
        );
        when(miniappAuthService.login("wx-code-002")).thenReturn(response);

        mvc.perform(post("/api/oauth/miniapp/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"wx-code-002\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data.isNewUser").value(false))
                .andExpect(jsonPath("$.data.avatar").value("/api/files/avatars/u88_abc.png"));
    }

    @Test
    void loginRejectsBlankCodeValidation() throws Exception {
        mvc.perform(post("/api/oauth/miniapp/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"   \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value(MINIAPP_CODE_REQUIRED));

        verifyNoInteractions(miniappAuthService);
    }

    @Test
    void loginSurfacesSanitizedBusinessError() throws Exception {
        when(miniappAuthService.login("bad-code")).thenThrow(new BusinessException(MINIAPP_AUTH_FAILED));

        mvc.perform(post("/api/oauth/miniapp/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"bad-code\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value(MINIAPP_AUTH_FAILED));
    }
}

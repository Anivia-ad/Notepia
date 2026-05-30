package org.backend.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.backend.dto.LoginRequest;
import org.backend.exception.BusinessException;
import org.backend.exception.GlobalExceptionHandler;
import org.backend.service.UserService;
import org.backend.vo.LoginResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 用 standaloneSetup 避免拉起完整 ApplicationContext（项目依赖 MySQL/Redis 在测试时不可用）。
 * 覆盖 /api/user/login 三种情况：成功、密码错误（BusinessException 由 GlobalExceptionHandler 转码 0）、
 * 请求体校验失败（@NotBlank 触发 MethodArgumentNotValidException）。
 */
class LoginControllerTest {

    private final UserService userService = mock(UserService.class);
    private final ObjectMapper mapper = new ObjectMapper();
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        LoginController controller = new LoginController();
        org.springframework.test.util.ReflectionTestUtils.setField(controller, "userService", userService);
        mvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void shouldReturnTokenWhenLoginSucceeds() throws Exception {
        LoginRequest request = new LoginRequest();
        request.setUsername("student1");
        request.setPassword("111");

        LoginResponse response = new LoginResponse(
                "stub-token", 7, "student1", "s1@example.com", 0, null
        );
        when(userService.login(any(LoginRequest.class))).thenReturn(response);

        mvc.perform(post("/api/user/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data.token").value("stub-token"))
                .andExpect(jsonPath("$.data.userId").value(7))
                .andExpect(jsonPath("$.data.role").value(0));
    }

    @Test
    void shouldReturnBusinessErrorWhenPasswordWrong() throws Exception {
        LoginRequest request = new LoginRequest();
        request.setUsername("student1");
        request.setPassword("wrong");

        when(userService.login(any(LoginRequest.class)))
                .thenThrow(new BusinessException("用户名或密码错误"));

        mvc.perform(post("/api/user/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(request)))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("用户名或密码错误"));
    }

    @Test
    void shouldReturnValidationErrorWhenUsernameBlank() throws Exception {
        LoginRequest request = new LoginRequest();
        request.setUsername("");
        request.setPassword("111");

        mvc.perform(post("/api/user/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(request)))
                .andExpect(jsonPath("$.code").value(0));
    }
}

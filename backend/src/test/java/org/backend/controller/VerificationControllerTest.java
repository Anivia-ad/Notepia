package org.backend.controller;

import org.backend.entity.CurrentUser;
import org.backend.entity.User;
import org.backend.enums.VerificationPurpose;
import org.backend.exception.GlobalExceptionHandler;
import org.backend.mapper.UserMapper;
import org.backend.service.EmailVerificationService;
import org.backend.utils.UserContextHolder;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.backend.constant.MessageConstant.EMAIL_NOT_BOUND;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class VerificationControllerTest {

    private final EmailVerificationService emailVerificationService = mock(EmailVerificationService.class);
    private final UserMapper userMapper = mock(UserMapper.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        VerificationController controller = new VerificationController();
        ReflectionTestUtils.setField(controller, "emailVerificationService", emailVerificationService);
        ReflectionTestUtils.setField(controller, "userMapper", userMapper);
        mvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @AfterEach
    void tearDown() {
        UserContextHolder.clear();
    }

    @Test
    void passwordChangeSendCodeRejectsUserWithoutBoundEmail() throws Exception {
        UserContextHolder.set(new CurrentUser(42, 0));
        when(userMapper.getUserById(42)).thenReturn(User.builder()
                .id(42)
                .username("wxma_user42")
                .email(null)
                .role(0)
                .build());

        mvc.perform(post("/api/user/verification/send-code")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"PASSWORD_CHANGE\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value(EMAIL_NOT_BOUND));

        verifyNoInteractions(emailVerificationService);
    }

    @Test
    void emailChangeSendCodeAllowsUserWithoutBoundEmailToBindFirstEmail() throws Exception {
        UserContextHolder.set(new CurrentUser(42, 0));
        when(userMapper.getUserById(42)).thenReturn(User.builder()
                .id(42)
                .username("wxma_user42")
                .email(null)
                .role(0)
                .build());
        when(userMapper.countByEmail("linxi@campus.edu")).thenReturn(0);

        mvc.perform(post("/api/user/verification/send-code")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"EMAIL_CHANGE\",\"email\":\"linxi@campus.edu\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1));

        verify(emailVerificationService).sendCode(VerificationPurpose.EMAIL_CHANGE, 42, "linxi@campus.edu");
    }
}

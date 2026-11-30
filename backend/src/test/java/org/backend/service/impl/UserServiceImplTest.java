package org.backend.service.impl;

import org.backend.dto.ChangeEmailRequest;
import org.backend.dto.UpdateUserRequest;
import org.backend.entity.User;
import org.backend.enums.VerificationPurpose;
import org.backend.exception.BusinessException;
import org.backend.mapper.NoteMapper;
import org.backend.mapper.UserMapper;
import org.backend.service.EmailVerificationService;
import org.backend.utils.JwtUtils;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import static org.backend.constant.MessageConstant.EMAIL_NOT_BOUND;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class UserServiceImplTest {

    private final UserMapper userMapper = mock(UserMapper.class);
    private final NoteMapper noteMapper = mock(NoteMapper.class);
    private final PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
    private final JwtUtils jwtUtils = mock(JwtUtils.class);
    private final EmailVerificationService emailVerificationService = mock(EmailVerificationService.class);
    private UserServiceImpl userService;

    @BeforeEach
    void setUp() {
        userService = new UserServiceImpl();
        ReflectionTestUtils.setField(userService, "userMapper", userMapper);
        ReflectionTestUtils.setField(userService, "noteMapper", noteMapper);
        ReflectionTestUtils.setField(userService, "passwordEncoder", passwordEncoder);
        ReflectionTestUtils.setField(userService, "jwtUtils", jwtUtils);
        ReflectionTestUtils.setField(userService, "emailVerificationService", emailVerificationService);
    }

    @Test
    void updateUserPasswordChangeRejectsUserWithoutBoundEmail() {
        when(userMapper.getUserById(42)).thenReturn(User.builder()
                .id(42)
                .username("wxma_user42")
                .email(null)
                .password("encoded")
                .build());

        UpdateUserRequest request = new UpdateUserRequest();
        request.setOldPassword("old12345");
        request.setNewPassword("new123456");
        request.setVerificationCode("123456");

        BusinessException ex = assertThrows(BusinessException.class, () -> userService.updateUser(42, request));
        assertEquals(EMAIL_NOT_BOUND, ex.getMessage());
        verify(userMapper, never()).update(any());
        verifyNoInteractions(emailVerificationService);
    }

    @Test
    void changeEmailAllowsUserWithoutBoundEmailToBindFirstEmail() {
        User user = User.builder()
                .id(42)
                .username("wxma_user42")
                .email(null)
                .build();
        when(userMapper.getUserById(42)).thenReturn(user);
        when(userMapper.countByEmail("linxi@campus.edu")).thenReturn(0);
        when(emailVerificationService.checkCode(VerificationPurpose.EMAIL_CHANGE, 42, "linxi@campus.edu", "654321"))
                .thenReturn(true);
        when(userMapper.update(any(User.class))).thenReturn(1);

        ChangeEmailRequest request = new ChangeEmailRequest();
        request.setNewEmail("linxi@campus.edu");
        request.setVerificationCode("654321");

        userService.changeEmail(42, request);

        assertEquals("linxi@campus.edu", user.getEmail());
        verify(userMapper).update(user);
        verify(emailVerificationService).consumeCode(VerificationPurpose.EMAIL_CHANGE, 42, "linxi@campus.edu", "654321");
    }
}

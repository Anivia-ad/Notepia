package org.backend.controller;

import static org.backend.constant.MessageConstant.*;

import cn.hutool.core.util.StrUtil;
import jakarta.validation.Valid;
import org.backend.dto.SendVerificationCodeRequest;
import org.backend.entity.Result;
import org.backend.entity.User;
import org.backend.enums.VerificationPurpose;
import org.backend.exception.BusinessException;
import org.backend.mapper.UserMapper;
import org.backend.service.EmailVerificationService;
import org.backend.utils.UserContextHolder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

/**
 * 邮箱验证码控制器
 */
@RestController
@RequestMapping("/api")
public class VerificationController {

    @Autowired
    private EmailVerificationService emailVerificationService;

    @Autowired
    private UserMapper userMapper;

    /**
     * 发送验证码
     */
    @PostMapping({"/verification/send-code", "/user/verification/send-code"})
    public Result sendVerificationCode(@Valid @RequestBody SendVerificationCodeRequest request) {
        VerificationTarget target = resolveTarget(request.getPurpose(), request.getEmail(), getCurrentUserId());
        emailVerificationService.sendCode(request.getPurpose(), target.userId(), target.email());
        return Result.success(VERIFICATION_SENT);
    }

    private Integer getCurrentUserId() {
        return UserContextHolder.getUserId();
    }

    private VerificationTarget resolveTarget(VerificationPurpose purpose, String email, Integer currentUserId) {
        if (purpose == null) {
            throw new BusinessException(VERIFICATION_PURPOSE_REQUIRED);
        }

        return switch (purpose) {
            case REGISTER -> {
                validateNewEmailAvailable(email, null);
                yield new VerificationTarget(null, email);
            }
            case PASSWORD_CHANGE -> {
                User user = requireUserById(currentUserId);
                if (StrUtil.isBlank(user.getEmail())) {
                    throw new BusinessException(EMAIL_NOT_BOUND);
                }
                yield new VerificationTarget(user.getId(), user.getEmail());
            }
            case PASSWORD_RESET -> {
                User user = requireUserByEmail(email);
                yield new VerificationTarget(null, user.getEmail());
            }
            case EMAIL_CHANGE -> {
                User user = requireUserById(currentUserId);
                validateNewEmailAvailable(email, user.getEmail());
                yield new VerificationTarget(user.getId(), email);
            }
        };
    }

    private User requireUserById(Integer userId) {
        if (userId == null) {
            throw new BusinessException(LOGIN_REQUIRED);
        }

        User user = userMapper.getUserById(userId);
        if (user == null) {
            throw new BusinessException(USER_NOT_FOUND);
        }
        return user;
    }

    private User requireUserByEmail(String email) {
        validateRequiredEmail(email);

        User user = userMapper.getUserByEmail(email);
        if (user == null) {
            throw new BusinessException(EMAIL_NOT_REGISTERED);
        }
        return user;
    }

    private void validateNewEmailAvailable(String newEmail, String currentEmail) {
        validateRequiredEmail(newEmail);

        if (currentEmail != null && newEmail.equals(currentEmail)) {
            throw new BusinessException(NEW_EMAIL_SAME_AS_CURRENT);
        }

        Integer emailCount = userMapper.countByEmail(newEmail);
        if (emailCount != null && emailCount > 0) {
            throw new BusinessException(NEW_EMAIL_USED);
        }
    }

    private void validateRequiredEmail(String email) {
        if (StrUtil.isBlank(email)) {
            throw new BusinessException(EMAIL_REQUIRED);
        }
    }

    private record VerificationTarget(Integer userId, String email) {
    }
}

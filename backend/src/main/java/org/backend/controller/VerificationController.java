package org.backend.controller;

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
        return Result.success("验证码已发送，请查收邮件");
    }

    private Integer getCurrentUserId() {
        return UserContextHolder.getUserId();
    }

    private VerificationTarget resolveTarget(VerificationPurpose purpose, String email, Integer currentUserId) {
        if (purpose == null) {
            throw new BusinessException("验证码用途不能为空");
        }

        return switch (purpose) {
            case REGISTER -> {
                validateNewEmailAvailable(email, null);
                yield new VerificationTarget(null, email);
            }
            case PASSWORD_CHANGE -> {
                User user = requireUserById(currentUserId);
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
            throw new BusinessException("当前操作需要登录");
        }

        User user = userMapper.getUserById(userId);
        if (user == null) {
            throw new BusinessException("用户不存在");
        }
        return user;
    }

    private User requireUserByEmail(String email) {
        validateRequiredEmail(email);

        User user = userMapper.getUserByEmail(email);
        if (user == null) {
            throw new BusinessException("该邮箱未注册");
        }
        return user;
    }

    private void validateNewEmailAvailable(String newEmail, String currentEmail) {
        validateRequiredEmail(newEmail);

        if (currentEmail != null && newEmail.equals(currentEmail)) {
            throw new BusinessException("新邮箱不能与当前邮箱相同");
        }

        Integer emailCount = userMapper.countByEmail(newEmail);
        if (emailCount != null && emailCount > 0) {
            throw new BusinessException("新邮箱已被使用");
        }
    }

    private void validateRequiredEmail(String email) {
        if (StrUtil.isBlank(email)) {
            throw new BusinessException("邮箱不能为空");
        }
    }

    private record VerificationTarget(Integer userId, String email) {
    }
}

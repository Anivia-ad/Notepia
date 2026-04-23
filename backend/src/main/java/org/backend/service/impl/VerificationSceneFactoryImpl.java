package org.backend.service.impl;

import org.backend.dto.VerificationScene;
import org.backend.entity.User;
import org.backend.enums.VerificationPurpose;
import org.backend.exception.BusinessException;
import org.backend.mapper.UserMapper;
import org.backend.service.VerificationSceneFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

/**
 * 验证码业务场景组装实现。
 */
@Service
public class VerificationSceneFactoryImpl implements VerificationSceneFactory {

    @Autowired
    private UserMapper userMapper;

    @Override
    public VerificationScene buildForSend(Integer currentUserId, VerificationPurpose purpose, String email) {
        return buildScene(currentUserId, purpose, email);
    }

    @Override
    public VerificationScene buildForCheck(Integer currentUserId, VerificationPurpose purpose, String email) {
        return buildScene(currentUserId, purpose, email);
    }

    @Override
    public VerificationScene buildForPasswordChange(User user) {
        return new VerificationScene(VerificationPurpose.PASSWORD_CHANGE, user.getId(), user.getEmail());
    }

    @Override
    public VerificationScene buildForPasswordReset(String email) {
        User user = requireUserByEmail(email);
        return new VerificationScene(VerificationPurpose.PASSWORD_RESET, null, user.getEmail());
    }

    @Override
    public VerificationScene buildForEmailChange(Integer userId, String newEmail) {
        User user = requireUserById(userId);
        validateNewEmailAvailable(newEmail, user.getEmail());
        return new VerificationScene(VerificationPurpose.EMAIL_CHANGE, userId, newEmail);
    }

    @Override
    public VerificationScene buildForAccountDelete(User user) {
        return new VerificationScene(VerificationPurpose.ACCOUNT_DELETE, user.getId(), user.getEmail());
    }

    private VerificationScene buildScene(Integer currentUserId, VerificationPurpose purpose, String email) {
        if (purpose == null) {
            throw new BusinessException("验证码用途不能为空");
        }

        return switch (purpose) {
            case PASSWORD_CHANGE -> {
                User user = requireUserById(currentUserId);
                yield buildForPasswordChange(user);
            }
            case PASSWORD_RESET -> buildForPasswordReset(email);
            case EMAIL_CHANGE -> {
                User user = requireUserById(currentUserId);
                validateRequiredEmail(email);
                validateNewEmailAvailable(email, user.getEmail());
                yield new VerificationScene(VerificationPurpose.EMAIL_CHANGE, user.getId(), email);
            }
            case ACCOUNT_DELETE -> {
                User user = requireUserById(currentUserId);
                yield buildForAccountDelete(user);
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

        if (newEmail.equals(currentEmail)) {
            throw new BusinessException("新邮箱不能与当前邮箱相同");
        }

        Integer emailCount = userMapper.countByEmail(newEmail);
        if (emailCount != null && emailCount > 0) {
            throw new BusinessException("新邮箱已被使用");
        }
    }

    private void validateRequiredEmail(String email) {
        if (!StringUtils.hasText(email)) {
            throw new BusinessException("邮箱不能为空");
        }
    }
}

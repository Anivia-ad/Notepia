package org.backend.service;

import org.backend.dto.VerificationScene;
import org.backend.entity.User;
import org.backend.enums.VerificationPurpose;

/**
 * 验证码业务场景组装器。
 */
public interface VerificationSceneFactory {

    VerificationScene buildForSend(Integer currentUserId, VerificationPurpose purpose, String email);

    VerificationScene buildForCheck(Integer currentUserId, VerificationPurpose purpose, String email);

    VerificationScene buildForPasswordChange(User user);

    VerificationScene buildForPasswordReset(String email);

    VerificationScene buildForEmailChange(Integer userId, String newEmail);

    VerificationScene buildForAccountDelete(User user);
}

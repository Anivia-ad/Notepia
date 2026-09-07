package org.backend.service;

import org.backend.enums.VerificationPurpose;

/**
 * 邮箱验证码服务接口。
 */
public interface EmailVerificationService {

    void sendCode(VerificationPurpose purpose, Integer userId, String targetEmail);

    boolean checkCode(VerificationPurpose purpose, Integer userId, String targetEmail, String code);

    void consumeCode(VerificationPurpose purpose, Integer userId, String targetEmail, String code);
}

package org.backend.service;

/**
 * 邮箱验证码服务接口
 */
public interface EmailVerificationService {
    /**
     * 发送验证码到指定邮箱
     * @param email 目标邮箱
     */
    void sendVerificationCode(String email);
    
    /**
     * 验证邮箱和验证码是否匹配
     * @param email 邮箱
     * @param code 验证码
     * @return 验证结果
     */
    boolean verifyCode(String email, String code);
}

package org.backend.service;

import org.backend.dto.VerificationScene;

/**
 * 邮箱验证码服务接口
 */
public interface EmailVerificationService {
    /**
     * 发送验证码到指定场景邮箱
     *
     * @param scene 验证码业务场景
     */
    void sendCode(VerificationScene scene);

    /**
     * 校验验证码是否匹配，但不消费验证码。
     *
     * @param scene 验证码业务场景
     * @param code 验证码
     * @return 校验结果
     */
    boolean checkCode(VerificationScene scene, String code);

    /**
     * 消费指定场景的验证码，仅当当前验证码与传入值匹配时才会删除。
     *
     * @param scene 验证码业务场景
     * @param code 验证码
     */
    void consumeCode(VerificationScene scene, String code);
}

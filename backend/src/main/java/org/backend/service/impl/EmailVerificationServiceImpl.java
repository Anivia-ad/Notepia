package org.backend.service.impl;

import lombok.extern.slf4j.Slf4j;
import org.backend.enums.VerificationPurpose;
import org.backend.exception.BusinessException;
import org.backend.service.EmailVerificationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;

/**
 * 邮箱验证码服务实现（使用 Redis 存储验证码）。
 */
@Slf4j
@Service
public class EmailVerificationServiceImpl implements EmailVerificationService {

    private static final String VERIFICATION_CODE_KEY_PREFIX = "notepia:verification:code:";
    private static final String VERIFICATION_COOLDOWN_KEY_PREFIX = "notepia:verification:cooldown:";
    private static final long CODE_EXPIRATION_SECONDS = 5 * 60;
    private static final long SEND_INTERVAL_SECONDS = 60;

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${app.mail.from:${spring.mail.username:}}")
    private String fromEmail;

    @Autowired
    private RedisTemplate<String, Object> redisTemplate;

    @Override
    public void sendCode(VerificationPurpose purpose, Integer userId, String targetEmail) {
        validateTarget(purpose, targetEmail);
        String codeKey = buildCodeKey(purpose, userId, targetEmail);
        String cooldownKey = buildCooldownKey(purpose, userId, targetEmail);

        Long ttlSeconds = getExpireSeconds(cooldownKey);
        if (ttlSeconds != null && ttlSeconds > 0) {
            throw new BusinessException("验证码发送过于频繁，请" + ttlSeconds + "秒后再试");
        }

        String code = generateVerificationCode();
        log.info("向邮箱 {} 发送 {} 验证码", targetEmail, purpose);

        sendEmail(purpose, targetEmail, code);
        storeValue(codeKey, code, CODE_EXPIRATION_SECONDS);
        storeValue(cooldownKey, "1", SEND_INTERVAL_SECONDS);
    }

    @Override
    public boolean checkCode(VerificationPurpose purpose, Integer userId, String targetEmail, String code) {
        validateTarget(purpose, targetEmail);
        String codeKey = buildCodeKey(purpose, userId, targetEmail);
        String cachedCode = loadCode(codeKey);
        if (!StringUtils.hasText(cachedCode)) {
            log.warn("场景 {} 下邮箱 {} 没有发送过验证码或验证码已过期", purpose, targetEmail);
            return false;
        }

        boolean isValid = cachedCode.equals(code);
        if (!isValid) {
            log.warn("邮箱 {} 验证码验证失败", targetEmail);
        }
        return isValid;
    }

    @Override
    public void consumeCode(VerificationPurpose purpose, Integer userId, String targetEmail, String code) {
        String codeKey = buildCodeKey(purpose, userId, targetEmail);
        if (!checkCode(purpose, userId, targetEmail, code)) {
            throw new BusinessException("验证码错误或已过期");
        }

        deleteCode(codeKey, true);
    }

    private String generateVerificationCode() {
        int code = ThreadLocalRandom.current().nextInt(100000, 1000000);
        return String.valueOf(code);
    }

    private void sendEmail(VerificationPurpose purpose, String targetEmail, String code) {
        if (mailSender == null || fromEmail == null || fromEmail.isBlank()) {
            log.warn("邮件服务未配置，仅在控制台输出验证码: {}", code);
            return;
        }

        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(targetEmail);
            message.setSubject(buildSubject(purpose));
            message.setText(buildContent(purpose, code));

            mailSender.send(message);
            log.info("验证码邮件已发送至: {}", targetEmail);
        } catch (MailException e) {
            log.error("发送邮件失败", e);
            throw new BusinessException("邮件服务暂时不可用，请稍后重试");
        }
    }

    private String loadCode(String codeKey) {
        try {
            Object cachedValue = redisTemplate.opsForValue().get(codeKey);
            if (cachedValue instanceof String codeValue && StringUtils.hasText(codeValue)) {
                return codeValue;
            }
            return null;
        } catch (DataAccessException e) {
            log.error("读取验证码缓存失败", e);
            throw new BusinessException("验证码服务暂时不可用，请稍后重试");
        }
    }

    private void storeValue(String key, String value, long ttlSeconds) {
        try {
            redisTemplate.opsForValue().set(key, value, ttlSeconds, TimeUnit.SECONDS);
        } catch (DataAccessException e) {
            log.error("写入验证码缓存失败。key={}", key, e);
            throw new BusinessException("验证码服务暂时不可用，请稍后重试");
        }
    }

    private Long getExpireSeconds(String key) {
        try {
            return redisTemplate.getExpire(key, TimeUnit.SECONDS);
        } catch (DataAccessException e) {
            log.error("读取验证码过期时间失败。key={}", key, e);
            throw new BusinessException("验证码服务暂时不可用，请稍后重试");
        }
    }

    private String buildCodeKey(VerificationPurpose purpose, Integer userId, String targetEmail) {
        return buildKey(VERIFICATION_CODE_KEY_PREFIX, purpose, userId, targetEmail);
    }

    private String buildCooldownKey(VerificationPurpose purpose, Integer userId, String targetEmail) {
        return buildKey(VERIFICATION_COOLDOWN_KEY_PREFIX, purpose, userId, targetEmail);
    }

    private String buildKey(String prefix, VerificationPurpose purpose, Integer userId, String targetEmail) {
        if (userId != null) {
            return String.format("%s%s:%s:%s", prefix, purpose.name(), userId, targetEmail);
        }

        return String.format("%s%s:%s", prefix, purpose.name(), targetEmail);
    }

    private String buildSubject(VerificationPurpose purpose) {
        return switch (purpose) {
            case REGISTER -> "【Notepia校园笔记系统】注册验证码";
            case PASSWORD_CHANGE -> "【Notepia校园笔记系统】修改密码验证码";
            case PASSWORD_RESET -> "【Notepia校园笔记系统】重置密码验证码";
            case EMAIL_CHANGE -> "【Notepia校园笔记系统】修改邮箱验证码";
        };
    }

    private String buildContent(VerificationPurpose purpose, String code) {
        String action = switch (purpose) {
            case REGISTER -> "注册账号";
            case PASSWORD_CHANGE -> "修改密码";
            case PASSWORD_RESET -> "重置密码";
            case EMAIL_CHANGE -> "修改邮箱";
        };

        return "尊敬的用户：\n\n"
                + "您正在进行" + action + "操作，验证码为：" + code + "\n\n"
                + "验证码有效期为5分钟，请尽快使用。\n"
                + "如果不是您本人操作，请忽略此邮件。\n\n"
                + "Notepia校园笔记系统团队";
    }

    private void validateTarget(VerificationPurpose purpose, String targetEmail) {
        if (purpose == null || !StringUtils.hasText(targetEmail)) {
            throw new BusinessException("验证码场景不合法");
        }
    }

    private void deleteCode(String codeKey, boolean required) {
        try {
            redisTemplate.delete(codeKey);
        } catch (DataAccessException e) {
            if (required) {
                log.error("删除验证码缓存失败。key={}", codeKey, e);
                throw new BusinessException("验证码服务暂时不可用，请稍后重试");
            }

            log.warn("删除验证码缓存失败。key={}", codeKey, e);
        }
    }
}

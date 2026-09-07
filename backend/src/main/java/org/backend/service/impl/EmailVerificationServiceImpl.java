package org.backend.service.impl;

import static org.backend.constant.MessageConstant.*;

import cn.hutool.core.util.RandomUtil;
import cn.hutool.core.util.StrUtil;
import lombok.extern.slf4j.Slf4j;
import org.backend.enums.VerificationPurpose;
import org.backend.exception.BusinessException;
import org.backend.service.EmailVerificationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.concurrent.TimeUnit;

/**
 * 邮箱验证码服务实现（使用 Redis 存储验证码）。
 */
@Slf4j
@Service
public class EmailVerificationServiceImpl implements EmailVerificationService {

    private static final String VERIFICATION_CODE_KEY_PREFIX = "notepia:verification:code:";
    private static final String VERIFICATION_COOLDOWN_KEY_PREFIX = "notepia:verification:cooldown:";
    private static final Duration CODE_EXPIRATION_TTL = Duration.ofMinutes(5);
    private static final Duration SEND_INTERVAL_TTL = Duration.ofMinutes(1);

    @Autowired(required = false)
    @Lazy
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
            throw new BusinessException(StrUtil.format(VERIFICATION_CODE_TOO_FREQUENT_TEMPLATE, ttlSeconds));
        }

        String code = generateVerificationCode();
        log.info("向邮箱 {} 发送 {} 验证码", targetEmail, purpose);

        sendEmail(purpose, targetEmail, code);
        storeValue(codeKey, code, CODE_EXPIRATION_TTL);
        storeValue(cooldownKey, "1", SEND_INTERVAL_TTL);
    }

    @Override
    public boolean checkCode(VerificationPurpose purpose, Integer userId, String targetEmail, String code) {
        validateTarget(purpose, targetEmail);
        String codeKey = buildCodeKey(purpose, userId, targetEmail);
        String cachedCode = loadCode(codeKey);
        if (StrUtil.isBlank(cachedCode)) {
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
            throw new BusinessException(VERIFICATION_CODE_ERROR);
        }

        deleteCode(codeKey, true);
    }

    private String generateVerificationCode() {
        return RandomUtil.randomNumbers(6);
    }

    private void sendEmail(VerificationPurpose purpose, String targetEmail, String code) {
        if (mailSender == null || StrUtil.isBlank(fromEmail)) {
            log.warn("邮件服务未配置，仅在控制台输出验证码: {}", code);
            return;
        }

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromEmail);
        message.setTo(targetEmail);
        message.setSubject(buildSubject(purpose));
        message.setText(buildContent(purpose, code));

        mailSender.send(message);
        log.info("验证码邮件已发送至: {}", targetEmail);
    }

    private String loadCode(String codeKey) {
        try {
            Object cachedValue = redisTemplate.opsForValue().get(codeKey);
            if (cachedValue instanceof String codeValue && StrUtil.isNotBlank(codeValue)) {
                return codeValue;
            }
            return null;
        } catch (DataAccessException e) {
            log.error("读取验证码缓存失败", e);
            throw new BusinessException(VERIFICATION_SERVICE_UNAVAILABLE);
        }
    }

    private void storeValue(String key, String value, Duration ttl) {
        try {
            redisTemplate.opsForValue().set(key, value, ttl);
        } catch (DataAccessException e) {
            log.error("写入验证码缓存失败。key={}", key, e);
            throw new BusinessException(VERIFICATION_SERVICE_UNAVAILABLE);
        }
    }

    private Long getExpireSeconds(String key) {
        try {
            return redisTemplate.getExpire(key, TimeUnit.SECONDS);
        } catch (DataAccessException e) {
            log.error("读取验证码过期时间失败。key={}", key, e);
            throw new BusinessException(VERIFICATION_SERVICE_UNAVAILABLE);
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
            return StrUtil.format("{}{}:{}:{}", prefix, purpose.name(), userId, targetEmail);
        }

        return StrUtil.format("{}{}:{}", prefix, purpose.name(), targetEmail);
    }

    private String buildSubject(VerificationPurpose purpose) {
        return switch (purpose) {
            case REGISTER -> MAIL_SUBJECT_REGISTER;
            case PASSWORD_CHANGE -> MAIL_SUBJECT_PASSWORD_CHANGE;
            case PASSWORD_RESET -> MAIL_SUBJECT_PASSWORD_RESET;
            case EMAIL_CHANGE -> MAIL_SUBJECT_EMAIL_CHANGE;
        };
    }

    private String buildContent(VerificationPurpose purpose, String code) {
        String action = switch (purpose) {
            case REGISTER -> MAIL_ACTION_REGISTER;
            case PASSWORD_CHANGE -> MAIL_ACTION_PASSWORD_CHANGE;
            case PASSWORD_RESET -> MAIL_ACTION_PASSWORD_RESET;
            case EMAIL_CHANGE -> MAIL_ACTION_EMAIL_CHANGE;
        };

        return StrUtil.format(
                MAIL_VERIFICATION_CONTENT_TEMPLATE,
                action,
                code
        );
    }

    private void validateTarget(VerificationPurpose purpose, String targetEmail) {
        if (purpose == null || StrUtil.isBlank(targetEmail)) {
            throw new BusinessException(VERIFICATION_PURPOSE_INVALID);
        }
    }

    private void deleteCode(String codeKey, boolean required) {
        try {
            redisTemplate.delete(codeKey);
        } catch (DataAccessException e) {
            if (required) {
                log.error("删除验证码缓存失败。key={}", codeKey, e);
                throw new BusinessException(VERIFICATION_SERVICE_UNAVAILABLE);
            }

            log.warn("删除验证码缓存失败。key={}", codeKey, e);
        }
    }
}

package org.backend.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.VerificationCodeInfo;
import org.backend.dto.VerificationScene;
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

import java.util.Random;
import java.util.concurrent.TimeUnit;

/**
 * 邮箱验证码服务实现（使用 Redis 存储验证码）
 */
@Slf4j
@Service
public class EmailVerificationServiceImpl implements EmailVerificationService {
    
    @Autowired(required = false)
    private JavaMailSender mailSender;
    
    @Value("${spring.mail.username:}")
    private String fromEmail;
    
    @Autowired
    private RedisTemplate<String, Object> redisTemplate;
    
    private static final ObjectMapper objectMapper = new ObjectMapper();
    
    // Redis key 前缀
    private static final String VERIFICATION_CODE_KEY_PREFIX = "notepia:verification:code:";
    
    // 验证码有效期（5分钟）
    private static final long CODE_EXPIRATION_SECONDS = 5 * 60;
    
    // 发送间隔限制（60秒）
    private static final long SEND_INTERVAL_MS = 60 * 1000;
    
    @Override
    public void sendCode(VerificationScene scene) {
        validateScene(scene);
        String redisKey = buildRedisKey(scene);

        VerificationCodeInfo existingInfo = loadVerificationCodeInfo(redisKey);
        if (existingInfo != null) {
            long timeSinceLastSend = System.currentTimeMillis() - existingInfo.getSendTime();
            if (timeSinceLastSend < SEND_INTERVAL_MS) {
                long remainingSeconds = Math.max(1, (SEND_INTERVAL_MS - timeSinceLastSend + 999) / 1000);
                throw new BusinessException("验证码发送过于频繁，请" + remainingSeconds + "秒后再试");
            }
        }

        // 生成6位随机验证码
        String code = generateVerificationCode();

        log.info("向邮箱 {} 发送 {} 验证码", scene.getTargetEmail(), scene.getPurpose());

        // 发送邮件
        sendEmail(scene, code);

        long now = System.currentTimeMillis();
        storeVerificationCodeInfo(redisKey, new VerificationCodeInfo(
                code,
                now,
                scene.getPurpose().name(),
                scene.getUserId(),
                scene.getTargetEmail(),
                now + CODE_EXPIRATION_SECONDS * 1000
        ));
    }

    @Override
    public boolean checkCode(VerificationScene scene, String code) {
        validateScene(scene);
        String redisKey = buildRedisKey(scene);
        VerificationCodeInfo info = loadVerificationCodeInfo(redisKey);
        return isCodeValid(redisKey, scene, code, info, false);
    }

    @Override
    public void consumeCode(VerificationScene scene, String code) {
        validateScene(scene);
        String redisKey = buildRedisKey(scene);
        VerificationCodeInfo info = loadVerificationCodeInfo(redisKey);
        if (!isCodeValid(redisKey, scene, code, info, false)) {
            throw new BusinessException("验证码错误或已过期");
        }

        deleteVerificationCode(redisKey, true);
    }
    
    /**
     * 生成6位随机数字验证码
     */
    private String generateVerificationCode() {
        Random random = new Random();
        int code = random.nextInt(900000) + 100000; // 100000-999999
        return String.valueOf(code);
    }
    
    /**
     * 发送邮件
     */
    private void sendEmail(VerificationScene scene, String code) {
        if (mailSender == null || fromEmail == null || fromEmail.isBlank()) {
            log.warn("邮件服务未配置，仅在控制台输出验证码: {}", code);
            return;
        }

        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(scene.getTargetEmail());
            message.setSubject(buildSubject(scene.getPurpose()));
            message.setText(buildContent(scene.getPurpose(), code));
            
            mailSender.send(message);
            log.info("验证码邮件已发送至: {}", scene.getTargetEmail());
        } catch (MailException e) {
            log.error("发送邮件失败", e);
            throw new BusinessException("邮件服务暂时不可用，请稍后重试");
        }
    }

    private VerificationCodeInfo loadVerificationCodeInfo(String redisKey) {
        try {
            String jsonValue = (String) redisTemplate.opsForValue().get(redisKey);
            if (jsonValue == null) {
                return null;
            }

            return objectMapper.readValue(jsonValue, VerificationCodeInfo.class);
        } catch (DataAccessException e) {
            log.error("读取验证码缓存失败", e);
            throw new BusinessException("验证码服务暂时不可用，请稍后重试");
        } catch (Exception e) {
            log.warn("解析验证码信息失败，清理异常缓存。key={}", redisKey, e);
            deleteVerificationCode(redisKey, false);
            return null;
        }
    }

    private void storeVerificationCodeInfo(String redisKey, VerificationCodeInfo info) {
        try {
            String jsonValue = objectMapper.writeValueAsString(info);
            redisTemplate.opsForValue().set(redisKey, jsonValue, CODE_EXPIRATION_SECONDS, TimeUnit.SECONDS);
        } catch (DataAccessException e) {
            log.error("写入验证码缓存失败", e);
            throw new BusinessException("验证码服务暂时不可用，请稍后重试");
        } catch (Exception e) {
            log.error("序列化验证码信息失败", e);
            throw new BusinessException("验证码服务暂时不可用，请稍后重试");
        }
    }

    private boolean isCodeValid(String redisKey, VerificationScene scene, String code, VerificationCodeInfo info, boolean consumeOnSuccess) {
        if (info == null) {
            log.warn("场景 {} 下邮箱 {} 没有发送过验证码或验证码已过期", scene.getPurpose(), scene.getTargetEmail());
            return false;
        }

        if (!scene.getPurpose().name().equals(info.getPurpose())) {
            log.warn("验证码用途不匹配。expected={}, actual={}", scene.getPurpose(), info.getPurpose());
            return false;
        }

        if (!scene.getTargetEmail().equals(info.getTargetEmail())) {
            log.warn("验证码邮箱不匹配。expected={}, actual={}", scene.getTargetEmail(), info.getTargetEmail());
            return false;
        }

        if (scene.getUserId() != null && !scene.getUserId().equals(info.getUserId())) {
            log.warn("验证码用户不匹配。expected={}, actual={}", scene.getUserId(), info.getUserId());
            return false;
        }

        long now = System.currentTimeMillis();
        if (info.getExpireAt() != null && now > info.getExpireAt()) {
            log.warn("邮箱 {} 的验证码已过期", scene.getTargetEmail());
            deleteVerificationCode(redisKey, false);
            return false;
        }

        boolean isValid = info.getCode().equals(code);
        if (!isValid) {
            log.warn("邮箱 {} 验证码验证失败", scene.getTargetEmail());
            return false;
        }

        if (consumeOnSuccess) {
            deleteVerificationCode(redisKey, true);
        }
        return true;
    }

    private String buildRedisKey(VerificationScene scene) {
        if (scene.getUserId() != null) {
            return String.format("%s%s:%s:%s",
                    VERIFICATION_CODE_KEY_PREFIX,
                    scene.getPurpose().name(),
                    scene.getUserId(),
                    scene.getTargetEmail());
        }

        return String.format("%s%s:%s",
                VERIFICATION_CODE_KEY_PREFIX,
                scene.getPurpose().name(),
                scene.getTargetEmail());
    }

    private String buildSubject(VerificationPurpose purpose) {
        return switch (purpose) {
            case PASSWORD_CHANGE -> "【Notepia校园笔记系统】修改密码验证码";
            case PASSWORD_RESET -> "【Notepia校园笔记系统】重置密码验证码";
            case EMAIL_CHANGE -> "【Notepia校园笔记系统】修改邮箱验证码";
            case ACCOUNT_DELETE -> "【Notepia校园笔记系统】账号注销验证码";
        };
    }

    private String buildContent(VerificationPurpose purpose, String code) {
        String action = switch (purpose) {
            case PASSWORD_CHANGE -> "修改密码";
            case PASSWORD_RESET -> "重置密码";
            case EMAIL_CHANGE -> "修改邮箱";
            case ACCOUNT_DELETE -> "注销账号";
        };

        return "尊敬的用户：\n\n" +
                "您正在进行" + action + "操作，验证码为：" + code + "\n\n" +
                "验证码有效期为5分钟，请尽快使用。\n" +
                "如果不是您本人操作，请忽略此邮件。\n\n" +
                "Notepia校园笔记系统团队";
    }

    private void validateScene(VerificationScene scene) {
        if (scene == null || scene.getPurpose() == null || scene.getTargetEmail() == null || scene.getTargetEmail().isBlank()) {
            throw new BusinessException("验证码场景不合法");
        }
    }

    private void deleteVerificationCode(String redisKey, boolean required) {
        try {
            redisTemplate.delete(redisKey);
        } catch (DataAccessException e) {
            if (required) {
                log.error("删除验证码缓存失败。key={}", redisKey, e);
                throw new BusinessException("验证码服务暂时不可用，请稍后重试");
            }

            log.warn("删除验证码缓存失败。key={}", redisKey, e);
        }
    }
}

package org.backend.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.VerificationCodeInfo;
import org.backend.service.EmailVerificationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisTemplate;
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
    public void sendVerificationCode(String email) {
        String redisKey = VERIFICATION_CODE_KEY_PREFIX + email;
        
        // 检查发送频率限制
        String existingJson = (String) redisTemplate.opsForValue().get(redisKey);
        if (existingJson != null) {
            try {
                VerificationCodeInfo existingInfo = objectMapper.readValue(existingJson, VerificationCodeInfo.class);
                long timeSinceLastSend = System.currentTimeMillis() - existingInfo.getSendTime();
                if (timeSinceLastSend < SEND_INTERVAL_MS) {
                    long remainingSeconds = (SEND_INTERVAL_MS - timeSinceLastSend) / 1000;
                    throw new RuntimeException("验证码发送过于频繁，请" + remainingSeconds + "秒后再试");
                }
            } catch (Exception e) {
                log.warn("解析已有验证码失败", e);
            }
        }
        
        // 生成6位随机验证码
        String code = generateVerificationCode();
        
        // 存储验证码到 Redis，设置过期时间为5分钟
        VerificationCodeInfo info = new VerificationCodeInfo(code, System.currentTimeMillis());
        try {
            String jsonValue = objectMapper.writeValueAsString(info);
            redisTemplate.opsForValue().set(redisKey, jsonValue, CODE_EXPIRATION_SECONDS, TimeUnit.SECONDS);
        } catch (Exception e) {
            log.error("序列化验证码信息失败", e);
            throw new RuntimeException("验证码存储失败");
        }
        
        log.info("向邮箱 {} 发送验证码: {}", email, code);
        
        // 发送邮件
        sendEmail(email, code);
    }
    
    @Override
    public boolean verifyCode(String email, String code) {
        String redisKey = VERIFICATION_CODE_KEY_PREFIX + email;
        String jsonValue = (String) redisTemplate.opsForValue().get(redisKey);
        
        if (jsonValue == null) {
            log.warn("邮箱 {} 没有发送过验证码或验证码已过期", email);
            return false;
        }
        
        VerificationCodeInfo info;
        try {
            info = objectMapper.readValue(jsonValue, VerificationCodeInfo.class);
        } catch (Exception e) {
            log.error("解析验证码信息失败", e);
            redisTemplate.delete(redisKey);
            return false;
        }
        
        // 检查验证码是否过期（Redis 会自动过期，这里做双重保险）
        long timeSinceSend = System.currentTimeMillis() - info.getSendTime();
        if (timeSinceSend > CODE_EXPIRATION_SECONDS * 1000) {
            log.warn("邮箱 {} 的验证码已过期", email);
            redisTemplate.delete(redisKey);
            return false;
        }
        
        // 验证验证码是否正确
        boolean isValid = info.getCode().equals(code);
        
        if (isValid) {
            // 验证成功后删除验证码，防止重复使用
            redisTemplate.delete(redisKey);
            log.info("邮箱 {} 验证码验证成功", email);
        } else {
            log.warn("邮箱 {} 验证码验证失败", email);
        }
        
        return isValid;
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
    private void sendEmail(String toEmail, String code) {
        if (mailSender == null || fromEmail == null || fromEmail.isBlank()) {
            log.warn("邮件服务未配置，仅在控制台输出验证码: {}", code);
            return;
        }
        
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(toEmail);
            message.setSubject("【校园笔记系统】密码修改验证码");
            message.setText(
                "尊敬的用户：\n\n" +
                "您正在修改密码，验证码为：" + code + "\n\n" +
                "验证码有效期为5分钟，请尽快使用。\n" +
                "如果不是您本人操作，请忽略此邮件。\n\n" +
                "校园笔记系统团队"
            );
            
            mailSender.send(message);
            log.info("验证码邮件已发送至: {}", toEmail);
        } catch (Exception e) {
            log.error("发送邮件失败", e);
            throw new RuntimeException("邮件发送失败，请稍后重试");
        }
    }
}

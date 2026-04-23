package org.backend.controller;

import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.SendVerificationCodeRequest;
import org.backend.dto.VerifyCodeRequest;
import org.backend.entity.Result;
import org.backend.service.EmailVerificationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

/**
 * 邮箱验证码控制器
 */
@Slf4j
@RestController
@RequestMapping("/api/verification")
public class VerificationController {
    
    @Autowired
    private EmailVerificationService emailVerificationService;
    
    /**
     * 发送验证码
     */
    @PostMapping("/send-code")
    public Result sendVerificationCode(@Valid @RequestBody SendVerificationCodeRequest request) {
        try {
            emailVerificationService.sendVerificationCode(request.getEmail());
            return Result.success("验证码已发送，请查收邮件");
        } catch (Exception e) {
            log.error("发送验证码失败", e);
            return Result.error(e.getMessage());
        }
    }
    
    /**
     * 验证验证码
     */
    @PostMapping("/verify-code")
    public Result verifyCode(@Valid @RequestBody VerifyCodeRequest request) {
        boolean isValid = emailVerificationService.verifyCode(request.getEmail(), request.getCode());
        
        if (isValid) {
            return Result.success("验证成功");
        } else {
            return Result.error("验证码错误或已过期");
        }
    }
}

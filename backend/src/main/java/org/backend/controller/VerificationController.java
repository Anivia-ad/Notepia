package org.backend.controller;

import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.CheckVerificationCodeRequest;
import org.backend.dto.SendVerificationCodeRequest;
import org.backend.dto.VerificationScene;
import org.backend.entity.Result;
import org.backend.service.EmailVerificationService;
import org.backend.service.VerificationSceneFactory;
import org.backend.utils.UserContextHolder;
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

    @Autowired
    private VerificationSceneFactory verificationSceneFactory;
    
    /**
     * 发送验证码
     */
    @PostMapping("/send-code")
    public Result sendVerificationCode(@Valid @RequestBody SendVerificationCodeRequest request) {
        VerificationScene scene = verificationSceneFactory.buildForSend(getCurrentUserId(), request.getPurpose(), request.getEmail());
        emailVerificationService.sendCode(scene);
        return Result.success("验证码已发送，请查收邮件");
    }
    
    /**
     * 验证验证码
     */
    @PostMapping({"/check-code", "/verify-code"})
    public Result checkCode(@Valid @RequestBody CheckVerificationCodeRequest request) {
        VerificationScene scene = verificationSceneFactory.buildForCheck(getCurrentUserId(), request.getPurpose(), request.getEmail());
        boolean isValid = emailVerificationService.checkCode(scene, request.getCode());
        
        if (isValid) {
            return Result.success("验证成功");
        } else {
            return Result.error("验证码错误或已过期");
        }
    }

    private Integer getCurrentUserId() {
        return UserContextHolder.getUserId();
    }
}

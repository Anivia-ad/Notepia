package org.backend.controller;

import jakarta.validation.Valid;
import org.backend.dto.WeChatMiniappLoginDTO;
import org.backend.entity.Result;
import org.backend.service.WeChatMiniappAuthService;
import org.backend.vo.LoginResponse;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 微信小程序一键登录控制器（与公众号/GitHub 网页重定向 OAuth 物理隔离）。
 */
@RestController
@Validated
@RequestMapping("/api/oauth/miniapp")
public class MiniappOAuthController {

    private final WeChatMiniappAuthService weChatMiniappAuthService;

    public MiniappOAuthController(WeChatMiniappAuthService weChatMiniappAuthService) {
        this.weChatMiniappAuthService = weChatMiniappAuthService;
    }

    @PostMapping("/login")
    public Result<LoginResponse> login(@Valid @RequestBody WeChatMiniappLoginDTO loginDTO) {
        return Result.success(weChatMiniappAuthService.login(loginDTO.getCode()));
    }
}
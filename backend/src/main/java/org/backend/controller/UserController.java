package org.backend.controller;

/**
 * 用户相关接口控制器，提供当前登录用户信息查询。
 */

import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.RegisterRequest;
import org.backend.entity.Result;
import org.backend.service.UserService;
import org.backend.vo.LoginResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Slf4j
@RestController
@RequestMapping("/api/user")
public class UserController {

    @Autowired
    private UserService userService;

    @PostMapping("/register")
    public Result register(@Valid @RequestBody RegisterRequest request) {
        LoginResponse loginResponse = userService.register(request);
        return Result.success(loginResponse);
    }
}

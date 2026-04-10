package org.backend.controller;

/**
 * 登录接口控制器，处理用户登录请求。
 */

import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.LoginRequest;
import org.backend.vo.LoginResponse;
import org.backend.entity.Result;
import org.backend.service.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@Slf4j
@RestController
public class LoginController {

    @Autowired
    private UserService userService;

    @PostMapping("/api/user/login")
    public Result login(@Valid @RequestBody LoginRequest request) {
        LoginResponse loginResponse = userService.login(request);
        if (loginResponse != null) {
            return Result.success(loginResponse);
        }
        return Result.error("用户名或密码错误");
    }
}

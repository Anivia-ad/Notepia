package org.backend.controller;

/**
 * 登录鉴权测试控制器，用于验证受保护接口是否可访问。
 */

import org.backend.entity.Result;
import org.backend.utils.UserContextHolder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/comment")

public class AuthTestController {
    @PostMapping("/test")
    public Result test() {
        return Result.success(UserContextHolder.getUserId());
    }
}

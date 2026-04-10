package org.backend.controller;

/**
 * 管理员接口测试控制器，用于验证后台权限拦截效果。
 */

import org.backend.entity.Result;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
public class AdminTestController {

    @GetMapping("/test")
    public Result test() {
        return Result.success("管理员访问成功");
    }
}

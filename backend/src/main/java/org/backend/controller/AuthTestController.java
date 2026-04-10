package org.backend.controller;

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

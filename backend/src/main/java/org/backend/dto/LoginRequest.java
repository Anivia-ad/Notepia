package org.backend.dto;

/**
 * 登录接口请求参数 DTO，封装用户名和密码。
 */

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class LoginRequest {
    @NotBlank(message = "用户名不能为空")
    private String username;

    @NotBlank(message = "密码不能为空")
    private String password;
}

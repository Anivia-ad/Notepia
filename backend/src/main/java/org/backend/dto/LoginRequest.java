package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

/**
 * 登录接口请求参数 DTO，封装用户名和密码。
 */

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class LoginRequest {
    @NotBlank(message = USERNAME_REQUIRED)
    @Size(max = 50, message = USERNAME_MAX_50)
    private String username;

    @NotBlank(message = PASSWORD_REQUIRED)
    @Size(max = 50, message = PASSWORD_MAX_50)
    private String password;
}

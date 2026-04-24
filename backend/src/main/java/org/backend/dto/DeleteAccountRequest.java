package org.backend.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * 注销账号请求 DTO
 */
@Data
public class DeleteAccountRequest {

    @NotBlank(message = "请输入密码")
    @Size(max = 50, message = "密码长度不能超过50字符")
    private String password;
}

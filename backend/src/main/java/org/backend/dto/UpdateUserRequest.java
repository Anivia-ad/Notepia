package org.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UpdateUserRequest {
    @Email(message = "邮箱格式不正确")
    @Size(max = 191, message = "邮箱长度不能超过191个字符")
    private String email;

    @Size(max = 50, message = "昵称长度不能超过50个字符")
    private String nickname;

    @Size(max = 500, message = "个人简介长度不能超过500个字符")
    private String bio;

    private String oldPassword;

    @Size(min = 6, max = 50, message = "密码长度应为6到50个字符")
    private String newPassword;

    @Size(min = 6, max = 6, message = "验证码长度为6位")
    private String verificationCode;
}

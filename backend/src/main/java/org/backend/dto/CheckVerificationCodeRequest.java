package org.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.backend.enums.VerificationPurpose;

/**
 * 校验验证码请求 DTO。
 */
@Data
public class CheckVerificationCodeRequest {

    @NotNull(message = "验证码用途不能为空")
    private VerificationPurpose purpose;

    @Email(message = "邮箱格式不正确")
    @Size(max = 191, message = "邮箱长度不能超过191个字符")
    private String email;

    @NotBlank(message = "验证码不能为空")
    @Size(min = 6, max = 6, message = "验证码长度为6位")
    private String code;
}

package org.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Data;
import org.backend.enums.VerificationPurpose;

/**
 * 发送验证码请求 DTO。
 */
@Data
public class SendVerificationCodeRequest {

    @NotNull(message = "验证码用途不能为空")
    private VerificationPurpose purpose;

    @Email(message = "邮箱格式不正确")
    @Size(max = 191, message = "邮箱长度不能超过191个字符")
    private String email;
}

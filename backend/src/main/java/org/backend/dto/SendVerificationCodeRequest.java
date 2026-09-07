package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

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

    @NotNull(message = VERIFICATION_PURPOSE_REQUIRED)
    private VerificationPurpose purpose;

    @Email(message = EMAIL_FORMAT_ERROR)
    @Size(max = 191, message = EMAIL_LENGTH_MAX_191)
    private String email;
}

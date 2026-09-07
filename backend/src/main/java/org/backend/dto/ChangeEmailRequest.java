package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * 修改邮箱请求 DTO。
 */
@Data
public class ChangeEmailRequest {

    @NotBlank(message = NEW_EMAIL_REQUIRED)
    @Email(message = EMAIL_FORMAT_ERROR)
    @Size(max = 191, message = EMAIL_LENGTH_MAX_191)
    private String newEmail;

    @NotBlank(message = VERIFICATION_CODE_REQUIRED)
    @Size(min = 6, max = 6, message = VERIFICATION_CODE_SIZE_6)
    private String verificationCode;
}

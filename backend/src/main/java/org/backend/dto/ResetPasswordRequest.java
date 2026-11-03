package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * 重置密码请求DTO
 */
@Data
public class ResetPasswordRequest {
    
    @NotBlank(message = EMAIL_REQUIRED)
    @Email(message = EMAIL_FORMAT_ERROR)
    @Size(max = 191, message = EMAIL_LENGTH_MAX_191)
    private String email;
    
    @NotBlank(message = VERIFICATION_CODE_REQUIRED)
    @Size(min = 6, max = 6, message = VERIFICATION_CODE_SIZE_6)
    private String verificationCode;
    
    @NotBlank(message = NEW_PASSWORD_REQUIRED)
    @Size(min = 6, max = 50, message = PASSWORD_SIZE_6_50)
    private String newPassword;
}

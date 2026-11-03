package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class RegisterRequest {

    @NotBlank(message = USERNAME_REQUIRED)
    @Size(min = 3, max = 50, message = USERNAME_SIZE_3_50)
    private String username;

    @NotBlank(message = EMAIL_REQUIRED)
    @Email(message = EMAIL_FORMAT_ERROR)
    @Size(max = 191, message = EMAIL_LENGTH_MAX_191)
    private String email;

    @NotBlank(message = PASSWORD_REQUIRED)
    @Size(min = 6, max = 50, message = PASSWORD_SIZE_6_50)
    private String password;

    @NotBlank(message = VERIFICATION_CODE_REQUIRED)
    @Pattern(regexp = "^\\d{6}$", message = VERIFICATION_CODE_PATTERN_6)
    private String verificationCode;
}

package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class UpdateUserRequest {
    @Email(message = EMAIL_FORMAT_ERROR)
    @Size(max = 191, message = EMAIL_LENGTH_MAX_191)
    private String email;

    @Size(max = 50, message = NICKNAME_MAX_50)
    private String nickname;

    @Size(max = 500, message = BIO_MAX_500)
    private String bio;

    private String oldPassword;

    @Size(min = 6, max = 50, message = PASSWORD_SIZE_6_50_WITH_UNIT)
    private String newPassword;

    @Size(min = 6, max = 6, message = VERIFICATION_CODE_SIZE_6)
    private String verificationCode;
}

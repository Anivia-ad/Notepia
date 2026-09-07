package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

/**
 * 注销账号请求 DTO
 */
@Data
public class DeleteAccountRequest {

    @NotBlank(message = PASSWORD_INPUT_REQUIRED)
    @Size(max = 50, message = PASSWORD_MAX_50)
    private String password;
}

package org.backend.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class SendVerificationCodeRequest {
    @NotBlank(message = "邮箱不能为空")
    private String email;
}

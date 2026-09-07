package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class AiChatRequest {
    @NotBlank(message = QUESTION_REQUIRED)
    @Size(max = 1000, message = QUESTION_MAX_1000)
    private String question;
}

package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class CommentCreateRequest {

    @NotNull(message = NOTE_ID_REQUIRED)
    @Positive(message = NOTE_ID_INVALID)
    private Integer noteId;

    @NotBlank(message = COMMENT_CONTENT_EMPTY)
    @Size(max = 500, message = COMMENT_CONTENT_MAX_500)
    private String content;
}

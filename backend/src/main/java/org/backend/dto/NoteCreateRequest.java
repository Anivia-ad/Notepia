package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class NoteCreateRequest {

    @NotBlank(message = TITLE_REQUIRED)
    @Size(max = 200, message = TITLE_MAX_200)
    private String title;

    @NotBlank(message = CONTENT_REQUIRED)
    private String content;

    @NotNull(message = COURSE_REQUIRED)
    @Positive(message = COURSE_ID_INVALID)
    private Integer courseId;
}

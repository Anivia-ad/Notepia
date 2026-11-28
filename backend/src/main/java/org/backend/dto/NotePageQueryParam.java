package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class NotePageQueryParam {
    @Min(value = 1, message = PAGE_MIN)
    private Integer page = 1;

    @Min(value = 1, message = PAGE_SIZE_MIN)
    @Max(value = 50, message = PAGE_SIZE_MAX_50)
    private Integer pageSize = 10;

    @Positive(message = COURSE_ID_INVALID)
    private Integer courseId;

    @Size(max = 50, message = USERNAME_MAX_50)
    private String username;

    @Size(max = 20, message = NOTE_SORT_INVALID)
    private String sort;
}

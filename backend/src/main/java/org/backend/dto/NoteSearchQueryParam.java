package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data

public class NoteSearchQueryParam {
    @Size(max = 100, message = SEARCH_KEYWORD_MAX_100)
    private String keyword;

    @Min(value = 1, message = PAGE_MIN)
    private Integer page = 1;

    @Min(value = 1, message = PAGE_SIZE_MIN)
    @Max(value = 20, message = PAGE_SIZE_MAX_20)
    private Integer pageSize = 6;

    @Positive(message = COURSE_ID_INVALID)
    private Integer courseId;

    @Size(max = 20, message = NOTE_SORT_INVALID)
    private String sort;
}

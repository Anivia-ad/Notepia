package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class AdminCommentPageQueryParam {

    @Min(value = 1, message = PAGE_MIN)
    private Integer page = 1;

    @Min(value = 1, message = PAGE_SIZE_MIN)
    @Max(value = 50, message = PAGE_SIZE_MAX_50)
    private Integer pageSize = 10;

    @Size(max = 200, message = NOTE_TITLE_MAX_200)
    private String noteTitle;
}

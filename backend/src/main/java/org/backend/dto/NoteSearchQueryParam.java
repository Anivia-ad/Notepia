package org.backend.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data

public class NoteSearchQueryParam {
    @Size(max = 100, message = "搜索关键词不能超过100个字符")
    private String keyword;

    @Min(value = 1, message = "页码不能小于1")
    private Integer page = 1;

    @Min(value = 1, message = "每页数量不能小于1")
    @Max(value = 20, message = "每页数量不能超过20")
    private Integer pageSize = 6;
}

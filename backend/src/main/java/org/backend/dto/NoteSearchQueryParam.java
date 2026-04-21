package org.backend.dto;

import lombok.Data;

@Data

public class NoteSearchQueryParam {
    private String keyword;
    private Integer page = 1;
    private Integer pageSize = 6;
}

package org.backend.dto;

import lombok.Data;

@Data
public class NotePageQueryParam {
    private Integer page = 1;
    private Integer pageSize = 10;
    private Integer courseId;
    private String username;
}

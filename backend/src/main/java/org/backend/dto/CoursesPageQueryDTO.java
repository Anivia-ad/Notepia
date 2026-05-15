package org.backend.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.extern.slf4j.Slf4j;

import java.io.Serializable;

@Data
@AllArgsConstructor
public class CoursesPageQueryDTO implements Serializable {
    //课程名
    private String name;

    //页码
    private int page;

    //每页显示记录数
    private int pageSize;
}

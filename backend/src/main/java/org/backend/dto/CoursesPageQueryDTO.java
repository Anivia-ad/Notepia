package org.backend.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CoursesPageQueryDTO implements Serializable {
    //课程名
    private String name;

    //页码
    private Integer page = 1;

    //每页显示记录数
    private Integer pageSize = 10;
}

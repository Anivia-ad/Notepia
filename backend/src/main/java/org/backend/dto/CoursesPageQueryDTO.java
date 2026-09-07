package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CoursesPageQueryDTO implements Serializable {
    //课程名
    @Size(max = 100, message = COURSE_NAME_QUERY_MAX_100)
    private String name;

    //页码
    @Min(value = 1, message = PAGE_MIN)
    private Integer page = 1;

    //每页显示记录数
    @Min(value = 1, message = PAGE_SIZE_MIN)
    @Max(value = 50, message = PAGE_SIZE_MAX_50)
    private Integer pageSize = 10;
}

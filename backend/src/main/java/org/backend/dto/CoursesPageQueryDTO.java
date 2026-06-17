package org.backend.dto;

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
    @Size(max = 100, message = "课程名称不能超过100个字符")
    private String name;

    //页码
    @Min(value = 1, message = "页码不能小于1")
    private Integer page = 1;

    //每页显示记录数
    @Min(value = 1, message = "每页数量不能小于1")
    @Max(value = 50, message = "每页数量不能超过50")
    private Integer pageSize = 10;
}

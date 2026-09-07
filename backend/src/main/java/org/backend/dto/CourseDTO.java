package org.backend.dto;

import static org.backend.constant.MessageConstant.*;

/**
 * 课程实体，映射课程基础信息。
 */

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CourseDTO {
    @NotBlank(message = COURSE_NAME_REQUIRED)
    @Size(max = 100, message = COURSE_NAME_MAX_100)
    private String name;

    @NotBlank(message = DEPARTMENT_REQUIRED)
    @Size(max = 100, message = DEPARTMENT_MAX_100)
    private String department;

    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}

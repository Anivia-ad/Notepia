package org.backend.dto;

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
    @NotBlank(message = "课程名称不能为空")
    @Size(max = 100, message = "课程名称长度不能超过100个字符")
    private String name;

    @NotBlank(message = "院系不能为空")
    @Size(max = 100, message = "院系长度不能超过100个字符")
    private String department;

    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}

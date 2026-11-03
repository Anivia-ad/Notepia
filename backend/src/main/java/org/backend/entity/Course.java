package org.backend.entity;

/**
 * 课程实体，映射课程基础信息。
 */

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class Course {
    private Integer id;
    private String name;
    private String department;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}

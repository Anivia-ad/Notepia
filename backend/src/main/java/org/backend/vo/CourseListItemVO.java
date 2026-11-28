package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * 课程广场列表响应项，附带课程下公开笔记数量。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CourseListItemVO {
    private Integer id;
    private String name;
    private String department;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
    private Integer noteCount;
}

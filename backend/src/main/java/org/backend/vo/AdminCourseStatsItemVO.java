package org.backend.vo;

import lombok.Data;

@Data
public class AdminCourseStatsItemVO {
    private Integer courseId;
    private String courseName;
    private Long noteCount;
    private Long totalViews;
}

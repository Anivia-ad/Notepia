package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class AdminCourseStatsItemVO {
    private Integer courseId;
    private String courseName;
    private Long noteCount;
    private Long totalViews;
}

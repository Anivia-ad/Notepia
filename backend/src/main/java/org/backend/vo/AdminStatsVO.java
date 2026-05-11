package org.backend.vo;

import lombok.Builder;
import lombok.Data;

import java.util.List;

@Data
@Builder
public class AdminStatsVO {
    private Long totalUsers;
    private Long totalNotes;
    private Long totalComments;
    private Long totalViews;
    private List<AdminCourseStatsItemVO> topCourses;
}

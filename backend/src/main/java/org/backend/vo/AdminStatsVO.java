package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminStatsVO {
    private Long totalUsers;
    private Long totalNotes;
    private Long totalComments;
    private Long totalViews;
    private List<AdminCourseStatsItemVO> topCourses;
}

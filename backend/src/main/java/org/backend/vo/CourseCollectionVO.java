package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * 课程合集展示项，按课程分组的笔记合集。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CourseCollectionVO {
    private Integer courseId;
    private String courseName;
    private String department;
    private Integer noteCount;
    private Integer totalViews;
    private String latestNoteTime;
}

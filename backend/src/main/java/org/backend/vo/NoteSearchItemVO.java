package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * 顶部搜索使用的公开搜索结果项，不递增浏览量。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class NoteSearchItemVO {
    private Integer id;
    private String title;
    private String content;
    private Integer courseId;
    private String courseName;
    private Integer userId;
    private String username;
    private String nickname;
    private Integer viewCount;
    private LocalDateTime createTime;
}

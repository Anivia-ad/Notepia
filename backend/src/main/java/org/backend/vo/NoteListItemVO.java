package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * 笔记列表展示项，不包含 Markdown 正文 content。
 */

@Data
@NoArgsConstructor
@AllArgsConstructor
public class NoteListItemVO {
    private Integer id;
    private String title;
    private Integer courseId;
    private String courseName;
    private Integer userId;
    private String username;
    private String nickname;
    private Integer viewCount;
    private LocalDateTime createTime;
}

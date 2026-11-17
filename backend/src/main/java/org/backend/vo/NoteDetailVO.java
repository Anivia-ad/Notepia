package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * 笔记详情展示对象，包含 Markdown 正文与关联课程、作者信息。
 */

@Data
@NoArgsConstructor
@AllArgsConstructor
public class NoteDetailVO {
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
    private LocalDateTime updateTime;

    public NoteDetailVO(
            Integer id,
            String title,
            String content,
            Integer courseId,
            String courseName,
            Integer userId,
            String username,
            Integer viewCount,
            LocalDateTime createTime,
            LocalDateTime updateTime) {
        this(id, title, content, courseId, courseName, userId, username, null, viewCount, createTime, updateTime);
    }
}

package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class AdminCommentItemVO {
    private Integer id;
    private Integer noteId;
    private String noteTitle;
    private Integer userId;
    private String username;
    private String content;
    private LocalDateTime createTime;
}

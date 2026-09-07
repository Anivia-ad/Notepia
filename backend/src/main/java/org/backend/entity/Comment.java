package org.backend.entity;

/**
 * 评论实体，映射笔记评论内容与关联关系。
 */

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Comment {
    private Integer id;
    private Integer noteId;
    private Integer userId;
    private String content;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}

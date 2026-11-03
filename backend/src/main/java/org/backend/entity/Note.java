package org.backend.entity;

/**
 * 笔记实体，映射笔记内容与关联元数据。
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
public class Note {
    private Integer id;
    private String title;
    private String content;
    private Integer userId;
    private Integer courseId;
    private Integer viewCount;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}

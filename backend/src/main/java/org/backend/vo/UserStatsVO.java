package org.backend.vo;


import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@AllArgsConstructor
@NoArgsConstructor
public class UserStatsVO {
    private Integer totalNotes;        // 总发布笔记数
    private Long totalViews;           // 总阅读量
    private Long totalCollections;     // 总收藏量

}

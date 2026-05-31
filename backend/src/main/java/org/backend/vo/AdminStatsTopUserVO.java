package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class AdminStatsTopUserVO {
    private Integer userId;
    private String username;
    private String avatar;
    private Long noteCount;
    private Long commentCount;
    private Long totalViews;
}

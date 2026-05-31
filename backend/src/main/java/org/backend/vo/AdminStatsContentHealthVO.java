package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class AdminStatsContentHealthVO {
    private BigDecimal commentsPerNote;
    private BigDecimal avgViewsPerNote;
    private BigDecimal activeUserRatio;
}

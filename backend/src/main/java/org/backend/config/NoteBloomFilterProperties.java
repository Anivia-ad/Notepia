package org.backend.config;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.validation.annotation.Validated;

@Data
@Component
@Validated
@ConfigurationProperties(prefix = "notepia.bloom.note")
public class NoteBloomFilterProperties {
    /**
     * 是否启用笔记 ID 布隆过滤器
     */
    private boolean enabled = true;

    @Min(100)
    private long expectedInsertions = 100_000L;

    /**
     * 允许的哈希误判率（0 < fpp < 1，默认 1%）
     */
    @DecimalMin("0.0001")
    @DecimalMax("0.5")
    private double falsePositiveRate = 0.01D;

    /**
     * 定时重建 Cron 表达式（默认每天凌晨 04:00，设为 "-" 可关闭定时重建）
     */
    private String rebuildCron = "0 0 4 * * ?";
}

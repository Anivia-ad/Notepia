package org.backend.vo;

import java.time.LocalDateTime;

public record ContentComplianceRuntimeStatusVO(
        long version,
        LocalDateTime loadedAt,
        int rawKeywordCount,
        int canonicalKeywordCount,
        int pinyinKeywordCount,
        long reloadSuccessCount,
        long reloadFailureCount,
        LocalDateTime lastReloadFailureAt
) {
}

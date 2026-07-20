package org.backend.vo;

import org.backend.enums.ComplianceMatchType;
import org.backend.enums.ComplianceRiskLevel;

/**
 * 不保存具体命中词,避免日志或响应泄露词库
 */
public record ComplianceDetectionResult(
        Boolean hit,
        ComplianceRiskLevel complianceRiskLevel,
        ComplianceMatchType complianceMatchType) {
    public static ComplianceDetectionResult safe() {
        return new ComplianceDetectionResult(
                false,
                ComplianceRiskLevel.NONE,
                ComplianceMatchType.NONE
        );
    }

    public static ComplianceDetectionResult hit(
            ComplianceRiskLevel riskLevel,
            ComplianceMatchType matchType
    ) {
        return new ComplianceDetectionResult(
                true,
                riskLevel,
                matchType
        );
    }
}

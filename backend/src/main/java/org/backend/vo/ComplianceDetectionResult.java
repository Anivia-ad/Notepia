package org.backend.vo;

import org.backend.enums.ComplianceMatchType;
import org.backend.enums.ComplianceRiskLevel;

/**
 * 内容合规检测结果。
 * <p>
 * 不保存具体命中词，避免响应或日志泄露词库。
 */
public record ComplianceDetectionResult(
        boolean hit,
        ComplianceRiskLevel complianceRiskLevel,
        ComplianceMatchType complianceMatchType
) {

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
        if (riskLevel == null || matchType == null) {
            throw new IllegalArgumentException("合规检测状态不能为空");
        }

        return new ComplianceDetectionResult(
                true,
                riskLevel,
                matchType
        );
    }

    /**
     * 当前只有 HIGH 风险结果能够阻止写入。
     * <p>
     * PINYIN 当前返回 MEDIUM，因此只作为候选，
     * 不会直接拒绝用户提交。
     */
    public boolean shouldReject() {
        return hit
                && complianceRiskLevel
                == ComplianceRiskLevel.HIGH;
    }
}
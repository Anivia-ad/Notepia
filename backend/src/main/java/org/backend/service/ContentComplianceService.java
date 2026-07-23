package org.backend.service;

import org.backend.vo.ComplianceDetectionResult;

public interface ContentComplianceService {
    /**
     * 检测文本并返回内部检测结果。
     */
    ComplianceDetectionResult detect(String content);

    /**
     * 命中时抛出统一业务异常。
     */
    void validate(String content);
}

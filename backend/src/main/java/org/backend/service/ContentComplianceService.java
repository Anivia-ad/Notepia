package org.backend.service;

import org.backend.vo.ComplianceDetectionResult;
import org.backend.vo.ContentComplianceRuntimeStatusVO;

public interface ContentComplianceService {
    /**
     * 检测文本并返回内部检测结果。
     */
    ComplianceDetectionResult detect(String content);

    /**
     * 命中时抛出统一业务异常。
     */
    void validate(String content);

    /**
     * 重新加载内容合规配置并原子替换当前运行时。
     */
    void reload();

    /**
     * 查询当前生效的内容合规运行时状态。
     */
    ContentComplianceRuntimeStatusVO getRuntimeStatus();
}

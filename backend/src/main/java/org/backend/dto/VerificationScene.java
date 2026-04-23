package org.backend.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.backend.enums.VerificationPurpose;

/**
 * 验证码业务场景上下文。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class VerificationScene {
    private VerificationPurpose purpose;
    private Integer userId;
    private String targetEmail;
}

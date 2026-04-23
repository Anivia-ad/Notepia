package org.backend.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

/**
 * 验证码信息 DTO
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class VerificationCodeInfo implements Serializable {
    private static final long serialVersionUID = 1L;
    
    private String code;
    private Long sendTime;
    private String purpose;
    private Integer userId;
    private String targetEmail;
    private Long expireAt;
}

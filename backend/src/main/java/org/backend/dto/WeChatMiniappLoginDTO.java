package org.backend.dto;

import static org.backend.constant.MessageConstant.MINIAPP_CODE_REQUIRED;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

/**
 * 微信小程序一键登录请求 DTO，仅接收 uni.login() 获取的临时凭证 code。
 */
@Data
public class WeChatMiniappLoginDTO {
    @NotBlank(message = MINIAPP_CODE_REQUIRED)
    private String code;
}
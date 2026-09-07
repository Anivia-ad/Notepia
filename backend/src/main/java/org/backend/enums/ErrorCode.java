package org.backend.enums;

import lombok.Getter;
import org.backend.constant.MessageConstant;

@Getter
public enum ErrorCode {
    SUCCESS("SUCCESS", MessageConstant.SUCCESS),

    PARAM_ERROR("PARAM_ERROR", MessageConstant.PARAM_ERROR),
    BUSINESS_ERROR("BUSINESS_ERROR", MessageConstant.BUSINESS_ERROR),
    AUTH_UNAUTHORIZED("AUTH_UNAUTHORIZED", MessageConstant.USER_LOGIN_EXPIRED),
    AUTH_FORBIDDEN("AUTH_FORBIDDEN", MessageConstant.ACCESS_FORBIDDEN),

    RESOURCE_NOT_FOUND("RESOURCE_NOT_FOUND", MessageConstant.RESOURCE_NOT_FOUND_MESSAGE),
    DUPLICATE_DATA("DUPLICATE_DATA", MessageConstant.DATA_EXISTS),

    REDIS_UNAVAILABLE("REDIS_UNAVAILABLE", MessageConstant.VERIFICATION_SERVICE_UNAVAILABLE),
    MAIL_UNAVAILABLE("MAIL_UNAVAILABLE", MessageConstant.MAIL_SERVICE_UNAVAILABLE),

    SYSTEM_ERROR("SYSTEM_ERROR", MessageConstant.SYSTEM_ERROR);


    private final String code;
    private final String defaultMessage;

    ErrorCode(String code, String defaultMessage) {
        this.code = code;
        this.defaultMessage = defaultMessage;
    }

}

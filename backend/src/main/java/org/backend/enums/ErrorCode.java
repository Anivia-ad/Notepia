package org.backend.enums;

import lombok.Getter;

@Getter
public enum ErrorCode {
    SUCCESS("SUCCESS", "success"),

    PARAM_ERROR("PARAM_ERROR", "请求参数不合法"),
    BUSINESS_ERROR("BUSINESS_ERROR", "业务处理失败"),
    AUTH_UNAUTHORIZED("AUTH_UNAUTHORIZED", "登录已过期，请重新登录"),
    AUTH_FORBIDDEN("AUTH_FORBIDDEN", "没有权限访问该资源"),

    RESOURCE_NOT_FOUND("RESOURCE_NOT_FOUND", "资源不存在"),
    DUPLICATE_DATA("DUPLICATE_DATA", "数据已存在"),

    REDIS_UNAVAILABLE("REDIS_UNAVAILABLE", "验证码服务暂时不可用，请稍后重试"),
    MAIL_UNAVAILABLE("MAIL_UNAVAILABLE", "邮件服务暂时不可用，请稍后重试"),

    SYSTEM_ERROR("SYSTEM_ERROR", "服务器异常，请稍后重试");


    private final String code;
    private final String defaultMessage;

    ErrorCode(String code, String defaultMessage) {
        this.code = code;
        this.defaultMessage = defaultMessage;
    }

}

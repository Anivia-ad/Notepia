package org.backend.exception;

import lombok.Getter;
import org.backend.enums.ErrorCode;

@Getter
public class BusinessException extends RuntimeException {
    private final ErrorCode errorCode;

    public BusinessException(String message, ErrorCode errorCode) {
        super(message);
        this.errorCode = errorCode;
    }

    public BusinessException(String message, Throwable cause, ErrorCode errorCode) {
        super(message, cause);
        this.errorCode = errorCode;
    }

    public BusinessException(String message) {
        this(message, ErrorCode.BUSINESS_ERROR);
    }

    public BusinessException(String message, Throwable cause) {
        this(message, cause, ErrorCode.BUSINESS_ERROR);
    }
}

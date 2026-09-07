package org.backend.entity;

import lombok.Data;
import org.backend.enums.ErrorCode;

/**
 * 后端统一返回结果
 */
@Data
public class Result<T> {
    //编码：1成功，0失败
    private Integer code;

    // 细分错误码：成功为 SUCCESS，失败为具体错误类型
    private String errorCode;

    //错误信息
    private String message;

    //数据
    private T data;


    public static <T> Result<T> success() {
        Result<T> result = new Result<>();
        result.code = 1;
        result.errorCode = ErrorCode.SUCCESS.getCode();
        result.message = ErrorCode.SUCCESS.getDefaultMessage();
        return result;
    }

    public static <T> Result<T> success(T data) {
        Result<T> result = new Result<>();
        result.data = data;
        result.code = 1;
        result.errorCode = ErrorCode.SUCCESS.getCode();
        result.message = ErrorCode.SUCCESS.getDefaultMessage();
        return result;
    }

    public static <T> Result<T> error(String message) {
        return error(ErrorCode.BUSINESS_ERROR, message);
    }

    public static <T> Result<T> error(ErrorCode errorCode) {
        return error(errorCode, errorCode.getDefaultMessage());
    }

    public static <T> Result<T> error(ErrorCode errorCode, String message) {
        Result<T> result = new Result<>();
        result.code = 0;
        result.errorCode = errorCode.getCode();
        result.message = message;
        return result;
    }
}

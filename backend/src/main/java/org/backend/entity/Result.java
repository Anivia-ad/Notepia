package org.backend.entity;

import lombok.Data;

/**
 * 后端统一返回结果
 */
@Data
public class Result<T> {
    //编码：1成功，0失败
    private Integer code;

    //错误信息
    private String message;

    //数据
    private T data;


    public static <T> Result<T> success() {
        Result<T> result = new Result<>();
        result.code = 1;
        result.message = "success";
        return result;
    }

    public static <T> Result<T> success(T data) {
        Result<T> result = new Result<>();
        result.data = data;
        result.code = 1;
        result.message = "success";
        return result;
    }

    public static <T> Result<T> error(String message) {
        Result<T> result = new Result<>();
        result.message = message;
        result.code = 0;
        return result;
    }
}

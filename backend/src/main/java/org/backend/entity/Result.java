package org.backend.entity;

import lombok.Data;

/**
 * 后端统一返回结果
 */
@Data
public class Result {
    //编码：1成功，0失败
    private Integer code;

    //错误信息
    private String message;

    //数据
    private Object data;


    public static Result success() {
        Result result = new Result();
        result.code = 1;
        result.message = "success";
        return result;
    }

    public static Result success(Object data) {
        Result result = new Result();
        result.data = data;
        result.code = 1;
        result.message = "success";
        return result;
    }

    public static Result error(String message) {
        Result result = new Result();
        result.message = message;
        result.code = 0;
        return result;
    }
}

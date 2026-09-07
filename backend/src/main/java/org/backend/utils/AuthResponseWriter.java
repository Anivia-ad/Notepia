package org.backend.utils;

/**
 * 认证失败响应写出工具，统一生成鉴权错误返回体。
 */

import cn.hutool.json.JSONUtil;
import jakarta.servlet.http.HttpServletResponse;
import org.backend.entity.Result;
import org.backend.enums.ErrorCode;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

public final class AuthResponseWriter {
    public static void writeUnauthorized(HttpServletResponse response, String message) throws IOException {
        writeError(response, HttpServletResponse.SC_UNAUTHORIZED, ErrorCode.AUTH_UNAUTHORIZED, message);
    }

    public static void writeForbidden(HttpServletResponse response, String message) throws IOException {
        writeError(response, HttpServletResponse.SC_FORBIDDEN, ErrorCode.AUTH_FORBIDDEN, message);
    }

    public static void writeError(HttpServletResponse response,
                                  int status,
                                  ErrorCode errorCode,
                                  String message) throws IOException {
        response.setStatus(status);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write(JSONUtil.toJsonStr(Result.error(errorCode, message)));
    }
}

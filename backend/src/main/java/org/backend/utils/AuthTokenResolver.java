package org.backend.utils;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.stereotype.Component;

/**
 * 从请求头中解析 Bearer Token
 */
@Component
public class AuthTokenResolver {

    public static final String AUTHORIZATION_HEADER = "Authorization";
    public static final String BEARER_PREFIX = "Bearer ";

    public String resolveToken(HttpServletRequest request) {
        if (request == null) {
            return null;
        }
        return resolveToken(request.getHeader(AUTHORIZATION_HEADER));
    }

    public String resolveToken(String authorizationHeader) {
        if (authorizationHeader == null || authorizationHeader.isBlank()) {
            return null;
        }
        if (!authorizationHeader.startsWith(BEARER_PREFIX)) {
            return null;
        }

        String token = authorizationHeader.substring((BEARER_PREFIX.length())).trim();
        return token.isEmpty() ? null : token;
    }
}

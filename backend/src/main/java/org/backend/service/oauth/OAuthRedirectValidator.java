package org.backend.service.oauth;

import cn.hutool.core.util.StrUtil;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * 站内 OAuth 回跳路径白名单校验器（纯函数）。
 * 仅允许单斜杠开头的站内相对路径，拦截外链、协议相对路径、路径穿越及后台 /admin 前缀。
 */
public final class OAuthRedirectValidator {

    public static final String DEFAULT_REDIRECT = "/courses";

    private OAuthRedirectValidator() {
    }

    public static String sanitize(String rawRedirect) {
        if (StrUtil.isBlank(rawRedirect)) {
            return DEFAULT_REDIRECT;
        }
        String candidate = rawRedirect.trim();
        if (!isSafeEncodedForm(candidate)) {
            return DEFAULT_REDIRECT;
        }
        String pathOnly = stripQueryAndFragment(candidate);
        String decodedPath = decodeSafely(pathOnly);
        if (isUnsafePath(pathOnly) || decodedPath == null || isUnsafePath(decodedPath)) {
            return DEFAULT_REDIRECT;
        }
        return candidate;
    }

    private static boolean isUnsafePath(String path) {
        return !isSafeEncodedForm(path) || containsUnsafeSegment(path) || isAdminPath(path);
    }

    private static boolean isSafeEncodedForm(String value) {
        if (!value.startsWith("/") || value.startsWith("//") || value.contains("\\")) {
            return false;
        }
        for (int i = 1; i < value.length(); i++) {
            char ch = value.charAt(i);
            if (ch <= 0x1F || ch == 0x7F) {
                return false;
            }
        }
        return true;
    }

    private static String stripQueryAndFragment(String value) {
        int queryIndex = value.indexOf('?');
        int hashIndex = value.indexOf('#');
        if (queryIndex > 0 && hashIndex > 0) {
            return value.substring(0, Math.min(queryIndex, hashIndex));
        }
        if (queryIndex > 0) {
            return value.substring(0, queryIndex);
        }
        if (hashIndex > 0) {
            return value.substring(0, hashIndex);
        }
        return value;
    }

    private static boolean containsUnsafeSegment(String path) {
        for (String segment : path.split("/")) {
            if ("..".equals(segment) || ".".equals(segment)) {
                return true;
            }
        }
        return false;
    }

    private static boolean isAdminPath(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        return "/admin".equals(lower) || lower.startsWith("/admin/");
    }

    private static String decodeSafely(String path) {
        try {
            return UriUtils.decode(path, StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}

package org.backend.utils;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Map;

@Component
public class JwtUtils {
    private static final String TOKEN_TYPE = "tokenType";
    private static final String USER_TOKEN = "user";
    private static final String ADMIN_TOKEN = "admin";

    @Value("${notepia.jwt.user-secret-key}")
    private String userSecret;

    @Value("${notepia.jwt.admin-secret-key}")
    private String adminSecret;

    @Value("${notepia.jwt.user-ttl}")
    private long userTtl;

    @Value("${notepia.jwt.admin-ttl}")
    private long adminTtl;

    private SecretKey userKey;
    private SecretKey adminKey;

    @PostConstruct
    public void init() {
        validateSecret(userSecret, "用户端");
        validateSecret(adminSecret, "管理端");
        this.userKey = Keys.hmacShaKeyFor(userSecret.getBytes(StandardCharsets.UTF_8));
        this.adminKey = Keys.hmacShaKeyFor(adminSecret.getBytes(StandardCharsets.UTF_8));
    }

    public String generateUserToken(Map<String, Object> claims) {
        claims.put(TOKEN_TYPE, USER_TOKEN);
        return generateJWT(claims, userKey, userTtl);
    }

    public String generateAdminToken(Map<String, Object> claims) {
        claims.put(TOKEN_TYPE, ADMIN_TOKEN);
        return generateJWT(claims, adminKey, adminTtl);
    }

    public Claims parseUserToken(String token) {
        Claims claims = parseJWT(token, userKey);
        validateTokenType(claims, USER_TOKEN);
        return claims;
    }

    public Claims parseAdminToken(String token) {
        Claims claims = parseJWT(token, adminKey);
        validateTokenType(claims, ADMIN_TOKEN);
        return claims;
    }

    public Integer getUserIdFromUserToken(String token) {
        return getUserId(parseUserToken(token));
    }

    public Integer getRoleFromUserToken(String token) {
        return getRole(parseUserToken(token));
    }

    public Integer getUserIdFromAdminToken(String token) {
        return getUserId(parseAdminToken(token));
    }

    public Integer getRoleFromAdminToken(String token) {
        return getRole(parseAdminToken(token));
    }

    private String generateJWT(Map<String, Object> claims, SecretKey key, long ttl) {
        return Jwts.builder()
                .claims(claims)
                .expiration(new Date(System.currentTimeMillis() + ttl))
                .signWith(key)
                .compact();
    }

    private Claims parseJWT(String token, SecretKey key) {
        return Jwts.parser()
                .verifyWith(key)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    private void validateTokenType(Claims claims, String expectedType) {
        Object tokenType = claims.get(TOKEN_TYPE);
        if (!expectedType.equals(tokenType)) {
            throw new IllegalArgumentException("JWT tokenType 不匹配");
        }
    }

    private Integer getUserId(Claims claims) {
        return extractInteger(claims, "userId");
    }

    private Integer getRole(Claims claims) {
        return extractInteger(claims, "role");
    }

    private Integer extractInteger(Claims claims, String claimKey) {
        Object value = claims.get(claimKey);
        if (value == null) {
            return null;
        }
        if (value instanceof Integer) {
            return (Integer) value;
        }
        if (value instanceof Number) {
            return ((Number) value).intValue();
        }
        if (value instanceof String str) {
            try {
                return Integer.valueOf(str);
            } catch (NumberFormatException e) {
                throw new IllegalArgumentException("JWT 中 " + claimKey + " 必须为有效数字格式: " + str);
            }
        }
        throw new IllegalArgumentException("JWT 中 " + claimKey + " 类型不合法: " + value.getClass().getName());
    }

    private void validateSecret(String secret, String tokenSide) {
        if (secret == null || secret.isBlank()) {
            throw new IllegalStateException(tokenSide + " JWT 签名密钥未配置，请设置 JWT_SECRET 或对应的专用密钥环境变量");
        }
    }
}

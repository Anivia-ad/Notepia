package org.backend.utils;

/**
 * JWT 工具类，负责生成与解析 JWT 令牌。
 */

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

    @Value("${jwt.secret}")
    private String secret;

    @Value("${jwt.expiration}")
    private long expiration;

    private SecretKey jwtKey;

    @PostConstruct
    public void init() {
        this.jwtKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    public String generateJWT(Map<String, Object> claims) {
        return Jwts.builder()
                .claims(claims)
                .expiration(new Date(System.currentTimeMillis() + expiration))
                .signWith(jwtKey)
                .compact();
    }

    public Claims parseJWT(String token) {
        return Jwts.parser()
                .verifyWith(jwtKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    public Integer getUserId(String token) {
        Claims claims = parseJWT(token);
        Object userId = claims.get("userId");
        if (userId == null) {
            return null;
        }

        if (userId instanceof Integer) {
            return (Integer) userId;
        }
        if (userId instanceof Number) {
            return ((Number) userId).intValue();
        }

        return Integer.valueOf(userId.toString());
    }

    public Integer getRole(String token) {
        Claims claims = parseJWT(token);
        Object role = claims.get("role");
        if (role == null) {
            return null;
        }
        if (role instanceof Integer) {
            return (Integer) role;
        }
        if (role instanceof Number) {
            return ((Number) role).intValue();
        }
        throw new IllegalArgumentException("JWT 中 role 类型不合法: " + role.getClass().getName());
    }

}

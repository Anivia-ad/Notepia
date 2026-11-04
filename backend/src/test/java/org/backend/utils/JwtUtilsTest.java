package org.backend.utils;

import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * JwtUtils 真实行为测试（非 Mock）
 * 验证真实签名、验签、双端 tokenType 隔离、篡改检测及数值提取容错。
 */
class JwtUtilsTest {

    private JwtUtils jwtUtils;

    private static final String TEST_USER_SECRET = "notepia-test-user-secret-key-must-be-long-enough-256bit!";
    private static final String TEST_ADMIN_SECRET = "notepia-test-admin-secret-key-must-be-long-enough-256bit!";

    @BeforeEach
    void setUp() {
        jwtUtils = new JwtUtils();
        ReflectionTestUtils.setField(jwtUtils, "userSecret", TEST_USER_SECRET);
        ReflectionTestUtils.setField(jwtUtils, "adminSecret", TEST_ADMIN_SECRET);
        ReflectionTestUtils.setField(jwtUtils, "userTtl", 3600000L);
        ReflectionTestUtils.setField(jwtUtils, "adminTtl", 3600000L);
        jwtUtils.init();
    }

    @Test
    void shouldGenerateAndParseUserTokenSuccessfully() {
        Map<String, Object> claims = new HashMap<>();
        claims.put("userId", 42);
        claims.put("role", 0);

        String token = jwtUtils.generateUserToken(claims);

        assertNotNull(token);
        assertEquals(42, jwtUtils.getUserIdFromUserToken(token));
        assertEquals(0, jwtUtils.getRoleFromUserToken(token));
    }

    @Test
    void shouldGenerateAndParseAdminTokenSuccessfully() {
        Map<String, Object> claims = new HashMap<>();
        claims.put("userId", 1);
        claims.put("role", 1);

        String token = jwtUtils.generateAdminToken(claims);

        assertNotNull(token);
        assertEquals(1, jwtUtils.getUserIdFromAdminToken(token));
        assertEquals(1, jwtUtils.getRoleFromAdminToken(token));
    }

    @Test
    void shouldRejectWhenUserTokenParsedWithAdminParser() {
        Map<String, Object> claims = new HashMap<>();
        claims.put("userId", 42);
        claims.put("role", 0);

        String userToken = jwtUtils.generateUserToken(claims);

        // 管理端解析用户 Token 时，因为签名密钥不同或 tokenType 不匹配，必须抛出异常
        assertThrows(JwtException.class, () -> jwtUtils.parseAdminToken(userToken));
    }

    @Test
    void shouldRejectTamperedToken() {
        Map<String, Object> claims = new HashMap<>();
        claims.put("userId", 42);
        claims.put("role", 0);

        String token = jwtUtils.generateUserToken(claims);
        String tamperedToken = token.substring(0, token.length() - 4) + "abcd";

        assertThrows(JwtException.class, () -> jwtUtils.parseUserToken(tamperedToken));
    }

    @Test
    void shouldExtractNumericValuesConsistentlyForBothUserIdAndRole() {
        Map<String, Object> claims = new HashMap<>();
        // 测试以字符串形式存放的数字，验证 userId 和 role 的容错策略是否统一
        claims.put("userId", "101");
        claims.put("role", "1");

        String token = jwtUtils.generateUserToken(claims);

        assertEquals(101, jwtUtils.getUserIdFromUserToken(token));
        assertEquals(1, jwtUtils.getRoleFromUserToken(token));
    }
}

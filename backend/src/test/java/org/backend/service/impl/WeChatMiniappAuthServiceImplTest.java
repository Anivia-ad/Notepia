package org.backend.service.impl;

import com.sun.net.httpserver.HttpServer;
import me.zhyd.oauth.model.AuthUser;
import org.backend.dto.WeChatMiniappSessionDTO;
import org.backend.exception.BusinessException;
import org.backend.properties.WeChatMiniappProperties;
import org.backend.service.OAuthLoginService;
import org.backend.vo.LoginResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;

import static org.backend.constant.MessageConstant.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class WeChatMiniappAuthServiceImplTest {

    private HttpServer server;

    @AfterEach
    void tearDown() {
        if (server != null) {
            server.stop(0);
            server = null;
        }
    }

    private String startMockServer(int statusCode, String contentType, String body, AtomicReference<String> capturedQuery)
            throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/sns/jscode2session", exchange -> {
            if (capturedQuery != null) {
                capturedQuery.set(exchange.getRequestURI().getRawQuery());
            }
            byte[] payload = body.getBytes(StandardCharsets.UTF_8);
            if (contentType != null) {
                exchange.getResponseHeaders().set("Content-Type", contentType);
            }
            exchange.sendResponseHeaders(statusCode, payload.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(payload);
            }
        });
        server.start();
        return "http://127.0.0.1:" + server.getAddress().getPort() + "/sns/jscode2session";
    }

    private WeChatMiniappProperties configuredProperties(String url) {
        WeChatMiniappProperties properties = new WeChatMiniappProperties();
        properties.setAppId("wx-test-appid");
        properties.setAppSecret("secret-do-not-leak");
        properties.setCode2sessionUrl(url);
        return properties;
    }

    @Test
    void loginParsesTextPlainJsonAndDelegatesWithoutLeakingSecrets() throws IOException {
        AtomicReference<String> capturedQuery = new AtomicReference<>();
        String endpoint = startMockServer(
                200,
                "text/plain; charset=utf-8",
                "{\"openid\":\"oUpF8uMuAJO_M2pxb1Q9zNjWeS6o\",\"session_key\":\"secret_session_key_xyz\",\"unionid\":\"u_12345\"}",
                capturedQuery
        );
        OAuthLoginService oauthLoginService = mock(OAuthLoginService.class);
        LoginResponse expected = new LoginResponse("jwt-1", 11, "wxma_zNjWeS6o", null, 0, "/images/default-avatar.png", "微信用户", true);
        when(oauthLoginService.login(eq("wechat_miniapp"), any(AuthUser.class))).thenReturn(expected);

        WeChatMiniappAuthServiceImpl service = new WeChatMiniappAuthServiceImpl(
                configuredProperties(endpoint),
                oauthLoginService
        );

        LoginResponse actual = service.login("  temp-js-code-001  ");

        assertSame(expected, actual);
        String query = capturedQuery.get();
        assertNotNull(query);
        assertTrue(query.contains("appid=wx-test-appid"));
        assertTrue(query.contains("secret=secret-do-not-leak"));
        assertTrue(query.contains("js_code=temp-js-code-001"));
        assertTrue(query.contains("grant_type=authorization_code"));

        ArgumentCaptor<AuthUser> userCaptor = ArgumentCaptor.forClass(AuthUser.class);
        verify(oauthLoginService).login(eq("wechat_miniapp"), userCaptor.capture());
        AuthUser identity = userCaptor.getValue();
        assertEquals("oUpF8uMuAJO_M2pxb1Q9zNjWeS6o", identity.getUuid());
        assertEquals("wxma_zNjWeS6o", identity.getUsername());
        assertEquals("微信用户", identity.getNickname());
        assertEquals("wechat_miniapp", identity.getSource());
        assertNull(identity.getToken());
    }

    @Test
    void code2SessionDiscardsSessionKeyAndHandlesShortOpenId() throws IOException {
        String endpoint = startMockServer(
                200,
                "text/plain",
                "{\"openid\":\"shortId\",\"session_key\":\"never_expose\"}",
                null
        );
        OAuthLoginService oauthLoginService = mock(OAuthLoginService.class);
        when(oauthLoginService.login(eq("wechat_miniapp"), any(AuthUser.class)))
                .thenReturn(new LoginResponse("jwt", 1, "wxma_shortId", null, 0, "/images/default-avatar.png", "微信用户", true));

        WeChatMiniappAuthServiceImpl service = new WeChatMiniappAuthServiceImpl(
                configuredProperties(endpoint),
                oauthLoginService
        );

        WeChatMiniappSessionDTO session = service.code2Session("code-1");
        assertEquals("shortId", session.openId());
        assertNull(session.unionId());

        service.login("code-1");
        ArgumentCaptor<AuthUser> captor = ArgumentCaptor.forClass(AuthUser.class);
        verify(oauthLoginService).login(eq("wechat_miniapp"), captor.capture());
        assertEquals("wxma_shortId", captor.getValue().getUsername());
    }

    @Test
    void rejectsBlankCodeAndUnconfiguredCredentials() {
        OAuthLoginService oauthLoginService = mock(OAuthLoginService.class);
        WeChatMiniappProperties emptyProps = new WeChatMiniappProperties();
        WeChatMiniappAuthServiceImpl service = new WeChatMiniappAuthServiceImpl(emptyProps, oauthLoginService);

        BusinessException blankEx = assertThrows(BusinessException.class, () -> service.login("   "));
        assertEquals(MINIAPP_CODE_REQUIRED, blankEx.getMessage());

        BusinessException blankDirectEx = assertThrows(BusinessException.class, () -> service.code2Session("  "));
        assertEquals(MINIAPP_CODE_REQUIRED, blankDirectEx.getMessage());

        BusinessException unconfiguredEx = assertThrows(BusinessException.class, () -> service.login("valid-code"));
        assertEquals(MINIAPP_LOGIN_UNAVAILABLE, unconfiguredEx.getMessage());
        assertFalse(unconfiguredEx.getMessage().toLowerCase().contains("secret"));
        verifyNoInteractions(oauthLoginService);
    }

    @Test
    void mapsWeChatErrorCodesToSanitizedMessages() throws IOException {
        assertMappedErrcode(40029, "invalid code, hints: [rid: abc]", MINIAPP_AUTH_FAILED);
        tearDown();
        assertMappedErrcode(40163, "code been used", MINIAPP_AUTH_FAILED);
        tearDown();
        assertMappedErrcode(45011, "api minute-quota reach limit", MINIAPP_LOGIN_RATE_LIMITED);
        tearDown();
        assertMappedErrcode(40226, "high risk user", MINIAPP_ACCOUNT_RESTRICTED);
        tearDown();
        assertMappedErrcode(-1, "system error", MINIAPP_SERVICE_BUSY);
        tearDown();
        assertMappedErrcode(49999, "unexpected upstream code", MINIAPP_AUTH_FAILED);
    }

    private void assertMappedErrcode(int errcode, String errmsg, String expectedMessage) throws IOException {
        String endpoint = startMockServer(
                200,
                "application/json",
                String.format("{\"errcode\":%d,\"errmsg\":\"%s\"}", errcode, errmsg),
                null
        );
        WeChatMiniappAuthServiceImpl service = new WeChatMiniappAuthServiceImpl(
                configuredProperties(endpoint),
                mock(OAuthLoginService.class)
        );

        BusinessException ex = assertThrows(BusinessException.class, () -> service.login("code-x"));
        assertEquals(expectedMessage, ex.getMessage());
        assertFalse(ex.getMessage().contains(String.valueOf(errcode)));
        assertFalse(ex.getMessage().contains("secret-do-not-leak"));
    }

    @Test
    void handlesMissingOpenIdMalformedOrEmptyBodyAndNetworkErrors() throws IOException {
        OAuthLoginService oauthLoginService = mock(OAuthLoginService.class);

        String missingOpenIdUrl = startMockServer(200, "text/plain", "{\"session_key\":\"abc\"}", null);
        WeChatMiniappAuthServiceImpl missingService = new WeChatMiniappAuthServiceImpl(
                configuredProperties(missingOpenIdUrl),
                oauthLoginService
        );
        BusinessException missingEx = assertThrows(BusinessException.class, () -> missingService.login("c1"));
        assertEquals(MINIAPP_AUTH_FAILED, missingEx.getMessage());
        tearDown();

        String emptyBodyUrl = startMockServer(200, "text/plain", "   ", null);
        WeChatMiniappAuthServiceImpl emptyService = new WeChatMiniappAuthServiceImpl(
                configuredProperties(emptyBodyUrl),
                oauthLoginService
        );
        BusinessException emptyEx = assertThrows(BusinessException.class, () -> emptyService.login("c2"));
        assertEquals(MINIAPP_SERVICE_BUSY, emptyEx.getMessage());
        tearDown();

        String badJsonUrl = startMockServer(200, "text/plain", "<html>502</html>", null);
        WeChatMiniappAuthServiceImpl badJsonService = new WeChatMiniappAuthServiceImpl(
                configuredProperties(badJsonUrl),
                oauthLoginService
        );
        BusinessException badJsonEx = assertThrows(BusinessException.class, () -> badJsonService.login("c3"));
        assertEquals(MINIAPP_SERVICE_BUSY, badJsonEx.getMessage());
        tearDown();

        int unusedPort;
        try (ServerSocket socket = new ServerSocket(0)) {
            unusedPort = socket.getLocalPort();
        }
        WeChatMiniappAuthServiceImpl networkFailService = new WeChatMiniappAuthServiceImpl(
                configuredProperties("http://127.0.0.1:" + unusedPort + "/sns/jscode2session"),
                oauthLoginService
        );
        BusinessException networkEx = assertThrows(BusinessException.class, () -> networkFailService.login("c4"));
        assertEquals(MINIAPP_SERVICE_BUSY, networkEx.getMessage());
    }
}

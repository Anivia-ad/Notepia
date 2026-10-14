package org.backend.interceptor;

import org.backend.config.AgentServiceProperties;
import org.backend.utils.WebConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.handler.MappedInterceptor;
import org.springframework.web.util.ServletRequestPathUtils;

import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class AgentServiceTokenInterceptorTest {
    private static final String TOKEN = "test-service-token";
    private static final String SECRET = "test-agent-tool-capability-secret";
    private static final String AUTH_FAILURE = "{\"code\":\"AGENT_AUTHENTICATION_FAILED\","
            + "\"message\":\"agent authentication failed\",\"data\":null}";
    private AgentServiceProperties properties;
    private AgentServiceTokenInterceptor interceptor;

    @BeforeEach
    void setUp() {
        properties = new AgentServiceProperties();
        properties.setToken(TOKEN);
        properties.setToolCapabilitySecret(SECRET);
        interceptor = new AgentServiceTokenInterceptor(properties);
    }

    @Test
    void exactIndependentServiceBearerAllowsCallbackWithoutWritingResponse() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();

        assertTrue(interceptor.preHandle(request("Bearer " + TOKEN), response, new Object()));

        assertEquals(200, response.getStatus());
        assertEquals(0, response.getContentAsByteArray().length);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"Bearer wrong", "Bearer ", "bearer test-service-token", "test-service-token", "Bearer test-service-token ", "Bearer  test-service-token"})
    void missingMalformedOrWrongBearerReturnsFixedUtf8AuthenticationFailure(String authorization) throws Exception {
        assertRejected(authorization);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "\t"})
    void emptyServiceTokenFailsClosedIncludingEmptyBearer(String token) throws Exception {
        properties.setToken(token);

        assertRejected("Bearer ");
        assertRejected("Bearer " + TOKEN);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "\t"})
    void emptyCapabilitySecretFailsClosedEvenWithCorrectServiceBearer(String secret) throws Exception {
        properties.setToolCapabilitySecret(secret);

        assertRejected("Bearer " + TOKEN);
    }

    @Test
    void webConfigurationRegistersServiceAuthenticationOnlyForToolCallbackNamespace() {
        WebConfig config = new WebConfig();
        ReflectionTestUtils.setField(config, "agentServiceTokenInterceptor", interceptor);
        ReflectionTestUtils.setField(config, "jwtTokenAdminInterceptor", mock(JwtTokenAdminInterceptor.class));
        ReflectionTestUtils.setField(config, "jwtTokenUserInterceptor", mock(JwtTokenUserInterceptor.class));
        Registry registry = new Registry();
        config.addInterceptors(registry);
        MappedInterceptor mapping = registry.registered().stream()
                .filter(MappedInterceptor.class::isInstance).map(MappedInterceptor.class::cast)
                .filter(mapped -> mapped.getInterceptor() == interceptor).findFirst().orElseThrow();

        assertTrue(mapping.matches(pathRequest("/internal/v1/agent/tools/execute")));
        assertTrue(mapping.matches(pathRequest("/internal/v1/agent/tools/another-tool")));
        assertFalse(mapping.matches(pathRequest("/internal/v1/agent/runs/stream")));
        assertFalse(mapping.matches(pathRequest("/api/user/ai/chat")));
        assertFalse(mapping.matches(pathRequest("/api/admin/notes")));
    }

    private void assertRejected(String authorization) throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();

        assertFalse(interceptor.preHandle(request(authorization), response, new Object()));

        assertEquals(401, response.getStatus());
        assertEquals(StandardCharsets.UTF_8.name(), response.getCharacterEncoding());
        assertTrue(MediaType.APPLICATION_JSON.isCompatibleWith(MediaType.parseMediaType(response.getContentType())));
        assertArrayEquals(AUTH_FAILURE.getBytes(StandardCharsets.UTF_8), response.getContentAsByteArray());
    }

    private static MockHttpServletRequest request(String authorization) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/internal/v1/agent/tools/execute");
        if (authorization != null) request.addHeader("Authorization", authorization);
        return request;
    }

    private static MockHttpServletRequest pathRequest(String path) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", path);
        ServletRequestPathUtils.parseAndCache(request);
        return request;
    }

    private static final class Registry extends InterceptorRegistry {
        List<Object> registered() { return getInterceptors(); }
    }
}

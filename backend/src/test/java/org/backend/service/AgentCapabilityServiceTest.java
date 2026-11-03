package org.backend.service;

import org.backend.config.AgentServiceProperties;
import org.backend.dto.AgentToolRequest;
import org.backend.enums.AgentToolError;
import org.backend.exception.AgentToolException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

class AgentCapabilityServiceTest {
    private static final String SECRET = "test-agent-tool-capability-secret";
    private static final UUID REQUEST_ID = UUID.fromString("00000000-0000-4000-8000-000000000002");
    private static final UUID NONCE = UUID.fromString("00000000-0000-4000-8000-000000000001");
    private static final long ISSUED_AT = 1700000000L;
    private static final String CLAIMS = "{\"aud\":\"agent-tool-callback\",\"exp\":1700000060,\"iat\":1700000000,"
            + "\"nonce\":\"00000000-0000-4000-8000-000000000001\",\"noteId\":3,"
            + "\"requestId\":\"00000000-0000-4000-8000-000000000002\",\"role\":0,\"sessionId\":9,"
            + "\"toolName\":\"read_session_context\",\"userId\":7}";
    private static final String VECTOR = "v1.eyJhdWQiOiJhZ2VudC10b29sLWNhbGxiYWNrIiwiZXhwIjoxNzAwMDAwMDYwLCJpYXQiOjE3MDAwMDAwMDAs"
            + "Im5vbmNlIjoiMDAwMDAwMDAtMDAwMC00MDAwLTgwMDAtMDAwMDAwMDAwMDAxIiwibm90ZUlkIjozLCJyZXF1ZXN0SWQiOiIwMDAwMDAwMC0wMDAw"
            + "LTQwMDAtODAwMC0wMDAwMDAwMDAwMDIiLCJyb2xlIjowLCJzZXNzaW9uSWQiOjksInRvb2xOYW1lIjoicmVhZF9zZXNzaW9uX2NvbnRleHQiLCJ1c2VySWQiOjd9."
            + "Is9y8srqfCMIwbqgAmWdx4B9aLknk7uY9HX1AhGHlaY";

    private AgentServiceProperties properties;
    private MutableClock clock;
    private AgentCapabilityService service;

    @BeforeEach
    void setUp() {
        properties = new AgentServiceProperties();
        properties.setToolCapabilitySecret(SECRET);
        clock = new MutableClock(ISSUED_AT);
        service = new AgentCapabilityService(properties, clock, () -> NONCE);
    }

    @Test
    void issuesFrozenCanonicalHmacVectorAndConsumesItOnlyOnce() {
        String capability = issue();

        assertEquals(VECTOR, capability);
        assertEquals(CLAIMS, new String(Base64.getUrlDecoder().decode(capability.split("\\.")[1]),
                StandardCharsets.UTF_8));
        assertDoesNotThrow(() -> service.verifyAndConsume(request(capability)));
        forbidden(() -> service.verifyAndConsume(request(capability)));
    }

    @Test
    void defaultIssuerUsesRandomUuidV4Nonce() throws Exception {
        AgentCapabilityService randomIssuer = new AgentCapabilityService(properties);
        String first = randomIssuer.issue(REQUEST_ID, 7, 0, 3, 9L);
        String second = randomIssuer.issue(REQUEST_ID, 7, 0, 3, 9L);
        var json = new com.fasterxml.jackson.databind.ObjectMapper();
        UUID firstNonce = UUID.fromString(json.readTree(Base64.getUrlDecoder().decode(first.split("\\.")[1]))
                .get("nonce").textValue());
        UUID secondNonce = UUID.fromString(json.readTree(Base64.getUrlDecoder().decode(second.split("\\.")[1]))
                .get("nonce").textValue());

        assertEquals(4, firstNonce.version());
        assertEquals(2, firstNonce.variant());
        assertNotEquals(firstNonce, secondNonce);
    }

    @Test
    void acceptsAtLastValidSecond() {
        String capability = issue();
        clock.at(ISSUED_AT + 59);

        assertDoesNotThrow(() -> service.verifyAndConsume(request(capability)));
    }

    @ParameterizedTest
    @ValueSource(longs = {60, 61, 600})
    void rejectsAtAndAfterExpiry(long elapsed) {
        String capability = issue();
        clock.at(ISSUED_AT + elapsed);

        forbidden(() -> service.verifyAndConsume(request(capability)));
    }

    @Test
    void rejectsFutureIssueTime() {
        String capability = issue();
        clock.at(ISSUED_AT - 1);

        forbidden(() -> service.verifyAndConsume(request(capability)));
    }

    @Test
    void rejectsChangedSignatureWithoutBurningValidGrant() {
        String capability = issue();
        String unsigned = capability.substring(0, capability.lastIndexOf('.') + 1);
        String signature = capability.substring(capability.lastIndexOf('.') + 1);

        forbidden(() -> service.verifyAndConsume(request(unsigned + "X" + signature.substring(1))));
        assertDoesNotThrow(() -> service.verifyAndConsume(request(capability)));
    }

    @ParameterizedTest
    @ValueSource(strings = {"v1.A.A", "v1.e30.c2ln", "v1.W10.c2ln"})
    void rejectsStructurallyValidButInvalidEncodedCapability(String capability) {
        issue();

        forbidden(() -> service.verifyAndConsume(request(capability)));
    }

    @ParameterizedTest
    @MethodSource("changedRequests")
    void rejectsEveryRequestBindingBeforeConsumingGrant(AgentToolRequest changed) {
        String capability = issue();

        forbidden(() -> service.verifyAndConsume(changed));
        assertDoesNotThrow(() -> service.verifyAndConsume(request(capability)));
    }

    static Stream<AgentToolRequest> changedRequests() {
        return Stream.of(
                request(VECTOR, "00000000-0000-4000-8000-000000000003", 7, 0, 3, 9L, "read_session_context"),
                request(VECTOR, REQUEST_ID.toString(), 8, 0, 3, 9L, "read_session_context"),
                request(VECTOR, REQUEST_ID.toString(), 7, 1, 3, 9L, "read_session_context"),
                request(VECTOR, REQUEST_ID.toString(), 7, 0, 4, 9L, "read_session_context"),
                request(VECTOR, REQUEST_ID.toString(), 7, 0, 3, 10L, "read_session_context"),
                request(VECTOR, REQUEST_ID.toString(), 7, 0, 3, 9L, "summarize"));
    }

    @ParameterizedTest
    @MethodSource("invalidClaims")
    void rejectsSignedInvalidClaims(String claims) throws Exception {
        issue();
        String capability = sign(claims);

        forbidden(() -> service.verifyAndConsume(request(capability)));
    }

    static Stream<String> invalidClaims() {
        return Stream.of(
                CLAIMS.replace("agent-tool-callback", "other-audience"),
                CLAIMS.replace("1700000060", "1700000061"),
                CLAIMS.replace("1700000060", "1700000061").replace("1700000000", "1700000001"),
                CLAIMS.replace("\"iat\":1700000000", "\"iat\":\"1700000000\""),
                CLAIMS.replace("\"role\":0", "\"role\":true"),
                CLAIMS.replace("\"role\":0", "\"role\":0.0"),
                CLAIMS.replace("\"userId\":7", "\"userId\":null"),
                CLAIMS.replace("\"aud\":", "\"aud\":\"agent-tool-callback\",\"aud\":"),
                CLAIMS.replace("\"userId\":7}", "\"userId\":7,\"extra\":1}"),
                CLAIMS.replace("\"userId\":7", "\"userId\":NaN"),
                CLAIMS.replace("\"nonce\":\"00000000-0000-4000-8000-000000000001\"",
                        "\"nonce\":\"00000000-0000-1000-8000-000000000001\""),
                CLAIMS.replace("{", "{ "),
                CLAIMS + "{}"
        );
    }

    @Test
    void rejectsValidlySignedForgedGrantThatWasNeverIssued() throws Exception {
        issue();
        String forged = sign(CLAIMS.replace("00000000-0000-4000-8000-000000000001",
                "00000000-0000-4000-8000-000000000003"));

        forbidden(() -> service.verifyAndConsume(request(forged)));
    }

    @Test
    void grantCannotBeUsedOnAnotherJavaInstanceWithSameSecret() {
        String capability = issue();
        AgentCapabilityService restarted = new AgentCapabilityService(properties, clock, () -> NONCE);

        forbidden(() -> restarted.verifyAndConsume(request(capability)));
        assertDoesNotThrow(() -> service.verifyAndConsume(request(capability)));
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "\t"})
    void emptySecretFailsClosedForIssueAndVerify(String secret) {
        properties.setToolCapabilitySecret(secret);

        forbidden(this::issue);
        forbidden(() -> service.verifyAndConsume(request(VECTOR)));
    }

    @Test
    void concurrentReplayAllowsExactlyOneConsumer() throws Exception {
        String capability = issue();
        int count = 8;
        CountDownLatch ready = new CountDownLatch(count);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Boolean>> results = new ArrayList<>();
        try (var executor = Executors.newFixedThreadPool(count)) {
            for (int index = 0; index < count; index++) {
                results.add(executor.submit(() -> {
                    ready.countDown();
                    assertTrue(start.await(5, TimeUnit.SECONDS));
                    try {
                        service.verifyAndConsume(request(capability));
                        return true;
                    } catch (AgentToolException error) {
                        assertEquals(AgentToolError.TOOL_FORBIDDEN, error.error());
                        return false;
                    }
                }));
            }
            assertTrue(ready.await(5, TimeUnit.SECONDS));
            start.countDown();
            int successes = 0;
            for (Future<Boolean> result : results) {
                if (result.get(5, TimeUnit.SECONDS)) successes++;
            }
            assertEquals(1, successes);
        } finally {
            start.countDown();
        }
    }

    private String issue() {
        return service.issue(REQUEST_ID, 7, 0, 3, 9L);
    }

    private static AgentToolRequest request(String capability) {
        return request(capability, REQUEST_ID.toString(), 7, 0, 3, 9L, "read_session_context");
    }

    private static AgentToolRequest request(String capability, String requestId, int userId, int role,
                                            int noteId, long sessionId, String toolName) {
        return new AgentToolRequest("v1", requestId, "call_1", toolName, capability,
                new AgentToolRequest.Context(new AgentToolRequest.User(userId, role),
                        new AgentToolRequest.Note(noteId), new AgentToolRequest.Session(sessionId)),
                new AgentToolRequest.Arguments(10));
    }

    private static String sign(String payload) throws Exception {
        Base64.Encoder encoder = Base64.getUrlEncoder().withoutPadding();
        String unsigned = "v1." + encoder.encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return unsigned + "." + encoder.encodeToString(mac.doFinal(unsigned.getBytes(StandardCharsets.UTF_8)));
    }

    private static void forbidden(org.junit.jupiter.api.function.Executable action) {
        assertEquals(AgentToolError.TOOL_FORBIDDEN, assertThrows(AgentToolException.class, action).error());
    }

    private static final class MutableClock extends Clock {
        private volatile Instant now;

        MutableClock(long epochSecond) { at(epochSecond); }

        void at(long epochSecond) { now = Instant.ofEpochSecond(epochSecond); }

        @Override
        public ZoneId getZone() { return ZoneOffset.UTC; }

        @Override
        public Clock withZone(ZoneId zone) { return this; }

        @Override
        public Instant instant() { return now; }
    }
}

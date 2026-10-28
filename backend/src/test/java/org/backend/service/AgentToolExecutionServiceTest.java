package org.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.backend.config.AgentServiceProperties;
import org.backend.dto.AgentToolRequest;
import org.backend.dto.AgentToolResponse;
import org.backend.entity.AiChatSession;
import org.backend.entity.User;
import org.backend.enums.AgentToolError;
import org.backend.exception.AgentToolException;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.backend.mapper.NoteMapper;
import org.backend.mapper.UserMapper;
import org.backend.vo.AiChatMessageVO;
import org.backend.vo.NoteDetailVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InOrder;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AgentToolExecutionServiceTest {
    private static final UUID REQUEST_ID = UUID.fromString("00000000-0000-4000-8000-000000000002");
    private AgentCapabilityService capabilities;
    private UserMapper users;
    private NoteMapper notes;
    private AiChatSessionMapper sessions;
    private AiChatMessageMapper messages;
    private AgentToolExecutionService service;

    @BeforeEach
    void setUp() {
        capabilities = mock(AgentCapabilityService.class);
        users = mock(UserMapper.class);
        notes = mock(NoteMapper.class);
        sessions = mock(AiChatSessionMapper.class);
        messages = mock(AiChatMessageMapper.class);
        service = new AgentToolExecutionService(capabilities, users, notes, sessions, messages);
    }

    @Test
    void consumesCapabilityAndChecksEachResourceBeforeReadingSafeMessages() throws Exception {
        allowResources();
        when(messages.selectRecentSuccessful(9, 10)).thenReturn(List.of(
                new AiChatMessageVO(100, 9, "user", "中文问题", "success", null),
                new AiChatMessageVO(101, 9, "assistant", "答案\n\"quoted\"", "success", null)));
        AgentToolRequest request = request("capability", 10, 9L);

        AgentToolResponse response = service.execute(request);

        InOrder order = inOrder(capabilities, users, notes, sessions, messages);
        order.verify(capabilities).verifyAndConsume(request);
        order.verify(users).getUserById(7);
        order.verify(notes).selectById(3);
        order.verify(sessions).selectByIdForUser(9, 3, 7);
        order.verify(messages).selectRecentSuccessful(9, 10);
        order.verifyNoMoreInteractions();
        JsonNode json = new ObjectMapper().readTree(response.compactBytes());
        assertEquals(Set.of("toolProtocolVersion", "requestId", "invocationId", "toolName", "status", "error", "result"), keys(json));
        assertEquals("v1", json.get("toolProtocolVersion").textValue());
        assertEquals(request.requestId(), json.get("requestId").textValue());
        assertEquals(request.invocationId(), json.get("invocationId").textValue());
        assertEquals("read_session_context", json.get("toolName").textValue());
        assertEquals("succeeded", json.get("status").textValue());
        assertTrue(json.get("error").isNull());
        assertEquals(Set.of("messages"), keys(json.get("result")));
        assertEquals(2, json.at("/result/messages").size());
        assertEquals(Set.of("role", "content"), keys(json.at("/result/messages/0")));
        assertEquals(Set.of("role", "content"), keys(json.at("/result/messages/1")));
        assertEquals("中文问题", json.at("/result/messages/0/content").textValue());
        assertEquals("assistant", json.at("/result/messages/1/role").textValue());
        assertEquals("答案\n\"quoted\"", json.at("/result/messages/1/content").textValue());
        String wire = new String(response.compactBytes(), StandardCharsets.UTF_8);
        assertFalse(wire.contains("private-note-body"));
        assertFalse(wire.contains("database-password"));
        assertFalse(wire.contains("capability"));
    }

    @ParameterizedTest
    @CsvSource({"7, 0", "8, 0", "7, 1", "8, 1"})
    void allowsReadersToReadTheirOwnSessionOnAnyExistingNote(int noteAuthorId, int role) {
        when(users.getUserById(7)).thenReturn(User.builder().id(7).role(role).build());
        when(notes.selectById(3)).thenReturn(note(noteAuthorId));
        when(sessions.selectByIdForUser(9, 3, 7)).thenReturn(
                AiChatSession.builder().id(9).noteId(3).userId(7).build());
        when(messages.selectRecentSuccessful(9, 3)).thenReturn(List.of(
                new AiChatMessageVO(100, 9, "user", "reader's own history", "success", null)));
        AgentToolRequest request = request("capability", 3, 9L, role);

        AgentToolResponse response = service.execute(request);

        assertEquals(AgentToolResponse.Status.SUCCEEDED, response.status());
        assertEquals(List.of(new AgentToolResponse.Message("user", "reader's own history")), response.result().messages());
    }

    @ParameterizedTest
    @ValueSource(strings = {"user-missing", "role-mismatch", "note-missing", "session-missing", "admin-session-missing"})
    void resourceDenialStopsAtTheFailedStage(String stage) {
        allowResources();
        switch (stage) {
            case "user-missing" -> when(users.getUserById(7)).thenReturn(null);
            case "role-mismatch" -> when(users.getUserById(7)).thenReturn(User.builder().id(7).role(1).build());
            case "note-missing" -> when(notes.selectById(3)).thenReturn(null);
            case "session-missing" -> when(sessions.selectByIdForUser(9, 3, 7)).thenReturn(null);
            case "admin-session-missing" -> {
                when(users.getUserById(7)).thenReturn(User.builder().id(7).role(1).build());
                when(sessions.selectByIdForUser(9, 3, 7)).thenReturn(null);
            }
            default -> fail("unexpected stage");
        }
        AgentToolRequest request = request("capability", 10, 9L, stage.equals("admin-session-missing") ? 1 : 0);

        assertError(AgentToolError.TOOL_FORBIDDEN, () -> service.execute(request));

        InOrder order = inOrder(capabilities, users, notes, sessions);
        order.verify(capabilities).verifyAndConsume(request);
        order.verify(users).getUserById(7);
        if (!stage.startsWith("user") && !stage.startsWith("role")) order.verify(notes).selectById(3);
        if (stage.endsWith("session-missing")) order.verify(sessions).selectByIdForUser(9, 3, 7);
        order.verifyNoMoreInteractions();
        verifyNoInteractions(messages);
    }

    @ParameterizedTest
    @ValueSource(strings = {"signature", "binding", "expired", "replay", "unissued"})
    void actualCapabilityFailuresNeverTouchBusinessMappers(String failure) {
        AgentServiceProperties properties = new AgentServiceProperties();
        properties.setToolCapabilitySecret("test-agent-tool-capability-secret");
        MutableClock clock = new MutableClock(1700000000L);
        AgentCapabilityService real = new AgentCapabilityService(properties, clock,
                () -> UUID.fromString("00000000-0000-4000-8000-000000000001"));
        String capability = real.issue(REQUEST_ID, 7, 0, 3, 9L);
        AgentToolRequest request = request(capability, 10, 9L);
        if (failure.equals("signature")) {
            int dot = capability.lastIndexOf('.') + 1;
            request = request(capability.substring(0, dot) + "X" + capability.substring(dot + 1), 10, 9L);
        } else if (failure.equals("binding")) {
            request = request(capability, 10, 10L);
        } else if (failure.equals("expired")) {
            clock.at(1700000060L);
        } else if (failure.equals("replay")) {
            real.verifyAndConsume(request);
        } else if (failure.equals("unissued")) {
            real = new AgentCapabilityService(properties, clock, UUID::randomUUID);
        }
        AgentToolExecutionService guarded = new AgentToolExecutionService(real, users, notes, sessions, messages);
        AgentToolRequest denied = request;

        assertError(AgentToolError.TOOL_FORBIDDEN, () -> guarded.execute(denied));

        verifyNoInteractions(users, notes, sessions, messages);
    }

    @Test
    void sessionOutsideDatabaseIntegerRangeIsDeniedBeforeAnyMapper() {
        AgentToolRequest request = request("capability", 10, (long) Integer.MAX_VALUE + 1);

        assertError(AgentToolError.TOOL_FORBIDDEN, () -> service.execute(request));

        verify(capabilities).verifyAndConsume(request);
        verifyNoInteractions(users, notes, sessions, messages);
    }

    @ParameterizedTest
    @ValueSource(strings = {"user", "note", "session", "message"})
    void mapperExceptionsBecomeFixedSafeExecutionFailures(String stage) {
        allowResources();
        RuntimeException privateFailure = new IllegalStateException("database-password JWT service-token private SQL");
        switch (stage) {
            case "user" -> when(users.getUserById(7)).thenThrow(privateFailure);
            case "note" -> when(notes.selectById(3)).thenThrow(privateFailure);
            case "session" -> when(sessions.selectByIdForUser(9, 3, 7)).thenThrow(privateFailure);
            case "message" -> when(messages.selectRecentSuccessful(9, 10)).thenThrow(privateFailure);
            default -> fail("unexpected stage");
        }

        AgentToolException error = assertThrows(AgentToolException.class,
                () -> service.execute(request("capability", 10, 9L)));

        assertEquals(AgentToolError.TOOL_EXECUTION_FAILED, error.error());
        assertEquals("tool execution failed", error.getMessage());
        assertNull(error.getCause());
        if (stage.equals("user")) verifyNoInteractions(notes, sessions, messages);
        else if (stage.equals("note")) verifyNoInteractions(sessions, messages);
        else if (stage.equals("session")) verifyNoInteractions(messages);
    }

    @ParameterizedTest
    @ValueSource(ints = {7999, 8000, 8001})
    void enforcesExactCompleteEnvelopeUtf8ByteLimitWithoutTruncation(int targetBytes) {
        allowResources();
        AgentToolRequest request = request("capability", 10, 9L);
        String prefix = "中".repeat(50) + "\n\"\\";
        int prefixEnvelopeBytes = AgentToolResponse.success(request,
                List.of(new AgentToolResponse.Message("assistant", prefix))).compactBytes().length;
        String content = prefix + "x".repeat(targetBytes - prefixEnvelopeBytes);
        assertEquals(targetBytes, AgentToolResponse.success(request,
                List.of(new AgentToolResponse.Message("assistant", content))).compactBytes().length);
        when(messages.selectRecentSuccessful(9, 10)).thenReturn(List.of(
                new AiChatMessageVO(1, 9, "assistant", content, "success", null)));

        if (targetBytes <= 8000) {
            AgentToolResponse response = service.execute(request);
            assertEquals(targetBytes, response.compactBytes().length);
            assertEquals(content, response.result().messages().getFirst().content());
        } else {
            assertError(AgentToolError.TOOL_RESULT_TOO_LARGE, () -> service.execute(request));
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"system", "tool", "USER", ""})
    void invalidStoredMessageRoleDoesNotEscapeIntoSuccessfulResponse(String role) {
        allowResources();
        when(messages.selectRecentSuccessful(9, 10)).thenReturn(List.of(
                new AiChatMessageVO(1, 9, role, "private content", "success", null)));

        assertError(AgentToolError.TOOL_EXECUTION_FAILED, () -> service.execute(request("capability", 10, 9L)));
    }

    @Test
    void nullStoredMessageContentIsFixedSafeFailure() {
        allowResources();
        when(messages.selectRecentSuccessful(9, 10)).thenReturn(List.of(
                new AiChatMessageVO(1, 9, "assistant", null, "success", null)));

        assertError(AgentToolError.TOOL_EXECUTION_FAILED, () -> service.execute(request("capability", 10, 9L)));
    }

    private void allowResources() {
        when(users.getUserById(7)).thenReturn(User.builder().id(7).role(0).password("database-password").build());
        when(notes.selectById(3)).thenReturn(note(7));
        when(sessions.selectByIdForUser(9, 3, 7)).thenReturn(AiChatSession.builder().id(9).noteId(3).userId(7).build());
    }

    private static NoteDetailVO note(int userId) {
        return new NoteDetailVO(3, "private title", "private-note-body", 4, "course", userId, "user", 0, null, null);
    }

    private static AgentToolRequest request(String capability, int limit, long sessionId) {
        return request(capability, limit, sessionId, 0);
    }

    private static AgentToolRequest request(String capability, int limit, long sessionId, int role) {
        return new AgentToolRequest("v1", REQUEST_ID.toString(), "call_1", "read_session_context", capability,
                new AgentToolRequest.Context(new AgentToolRequest.User(7, role), new AgentToolRequest.Note(3),
                        new AgentToolRequest.Session(sessionId)), new AgentToolRequest.Arguments(limit));
    }

    private static Set<String> keys(JsonNode json) {
        Set<String> keys = new HashSet<>();
        json.fieldNames().forEachRemaining(keys::add);
        return keys;
    }

    private static void assertError(AgentToolError expected, org.junit.jupiter.api.function.Executable action) {
        assertEquals(expected, assertThrows(AgentToolException.class, action).error());
    }

    private static final class MutableClock extends Clock {
        private Instant now;

        MutableClock(long epochSecond) { at(epochSecond); }
        void at(long epochSecond) { now = Instant.ofEpochSecond(epochSecond); }
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }
}

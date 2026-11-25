package org.backend.service.impl;

import org.backend.config.AgentServiceProperties;
import org.backend.dto.AgentRunRequest;
import org.backend.dto.AgentToolRequest;
import org.backend.dto.AgentToolResponse;
import org.backend.entity.AgentToolAudit;
import org.backend.entity.AiChatSession;
import org.backend.entity.CurrentUser;
import org.backend.entity.User;
import org.backend.enums.AgentToolError;
import org.backend.exception.AgentToolException;
import org.backend.mapper.AgentToolAuditMapper;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.backend.mapper.NoteMapper;
import org.backend.mapper.UserMapper;
import org.backend.service.AgentCapabilityService;
import org.backend.service.AgentRequestFactory;
import org.backend.service.AgentToolAuditService;
import org.backend.service.AgentToolExecutionService;
import org.backend.utils.UserContextHolder;
import org.backend.vo.NoteDetailVO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.dao.QueryTimeoutException;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

/**
 * Acceptance tests for Story 9.3-C (Java Track):
 * 1. Tool audit persistence & redaction (requestId, invocationId, userId, toolName, promptVersion, status, durationMs)
 * 2. Idempotency deduplication on (requestId, invocationId) in memory and via DB unique key
 * 3. Prompt version configuration and per-request propagation
 */
class AgentAuditAndIdempotencyAcceptanceTest {

    private final AgentCapabilityService capabilityService = mock(AgentCapabilityService.class);
    private final UserMapper userMapper = mock(UserMapper.class);
    private final NoteMapper noteMapper = mock(NoteMapper.class);
    private final AiChatSessionMapper sessionMapper = mock(AiChatSessionMapper.class);
    private final AiChatMessageMapper messageMapper = mock(AiChatMessageMapper.class);
    private final AgentToolAuditMapper auditMapper = mock(AgentToolAuditMapper.class);

    private AgentServiceProperties properties;
    private AgentToolAuditService auditService;
    private AgentToolExecutionService executionService;

    @BeforeEach
    void setUp() {
        properties = new AgentServiceProperties();
        auditService = new AgentToolAuditService(auditMapper, properties);
        executionService = new AgentToolExecutionService(
                capabilityService, userMapper, noteMapper, sessionMapper, messageMapper, auditService);
        User user = new User();
        user.setId(7);
        user.setRole(0);
        when(userMapper.getUserById(7)).thenReturn(user);
        when(noteMapper.selectById(3)).thenReturn(
                new NoteDetailVO(3, "title", "SECRET_NOTE_CONTENT_DO_NOT_AUDIT", 4, "course", 7, "user", 0, null, null));
        when(sessionMapper.selectByIdForUser(9, 3, 7)).thenReturn(
                AiChatSession.builder().id(9).userId(7).noteId(3).title("chat").messageCount(0).build());
        when(messageMapper.selectRecentSuccessful(eq(9), anyInt())).thenReturn(List.of());
    }

    @AfterEach
    void tearDown() {
        UserContextHolder.clear();
    }

    private AgentToolRequest sampleRequest(String requestId, String invocationId) {
        return sampleRequest(requestId, invocationId, "v1.c2VjcmV0.c2lnbmF0dXJl");
    }

    private AgentToolRequest sampleRequest(String requestId, String invocationId, String capability) {
        return new AgentToolRequest(
                "v1",
                requestId,
                invocationId,
                "read_session_context",
                capability,
                new AgentToolRequest.Context(
                        new AgentToolRequest.User(7, 0),
                        new AgentToolRequest.Note(3),
                        new AgentToolRequest.Session(9L)),
                new AgentToolRequest.Arguments(5));
    }

    @Test
    void callbackExecutionRecordsAuditMetadataWithoutSensitivePayload() {
        String requestId = UUID.randomUUID().toString();
        AgentToolRequest request = sampleRequest(requestId, "inv-audit-1");

        AgentToolResponse response = executionService.execute(request);

        assertNotNull(response);
        ArgumentCaptor<AgentToolAudit> insertCaptor = ArgumentCaptor.forClass(AgentToolAudit.class);
        verify(auditMapper).insert(insertCaptor.capture());
        AgentToolAudit recorded = insertCaptor.getValue();
        assertEquals(requestId, recorded.getRequestId());
        assertEquals("inv-audit-1", recorded.getInvocationId());
        assertEquals(7, recorded.getUserId());
        assertEquals("read_session_context", recorded.getToolName());
        assertEquals("v2-grounding", recorded.getPromptVersion());
        assertNotNull(recorded.getStartedAt());
        assertNotNull(recorded.getArgsSummary());
        assertTrue(recorded.getArgsSummary().contains("\"limit\":5"));
        assertTrue(recorded.getArgsSummary().contains("\"noteId\":3"));
        assertTrue(recorded.getArgsSummary().contains("\"sessionId\":9"));
        assertFalse(recorded.getArgsSummary().contains("SECRET_NOTE_CONTENT_DO_NOT_AUDIT"));
        assertFalse(recorded.getArgsSummary().contains("v1.c2VjcmV0.c2lnbmF0dXJl"));
        assertFalse(recorded.getArgsSummary().contains("Bearer "));
        assertFalse(recorded.getArgsSummary().contains("eyJ"));

        ArgumentCaptor<LocalDateTime> finishedCaptor = ArgumentCaptor.forClass(LocalDateTime.class);
        ArgumentCaptor<Long> durationCaptor = ArgumentCaptor.forClass(Long.class);
        verify(auditMapper).updateTerminalState(
                eq(requestId),
                eq("inv-audit-1"),
                eq("succeeded"),
                isNull(),
                finishedCaptor.capture(),
                durationCaptor.capture());
        assertNotNull(finishedCaptor.getValue());
        assertTrue(durationCaptor.getValue() >= 0L);
        assertEquals("succeeded", recorded.getStatus());
        assertNotNull(recorded.getFinishedAt());
        assertTrue(recorded.getDurationMs() >= 0L);
    }

    @Test
    void duplicateInvocationIdDoesNotReexecuteWriteSideEffects() {
        String requestId = UUID.randomUUID().toString();
        AgentToolRequest first = sampleRequest(requestId, "inv-idempotent-1");
        AgentToolRequest duplicate = sampleRequest(requestId, "inv-idempotent-1");

        executionService.execute(first);

        AgentToolException thrown = assertThrows(AgentToolException.class, () -> executionService.execute(duplicate));
        assertEquals(AgentToolError.TOOL_FORBIDDEN, thrown.error());
        verify(messageMapper, times(1)).selectRecentSuccessful(anyInt(), anyInt());
        verify(auditMapper, times(1)).insert(any());
    }

    @Test
    void dbDuplicateKeyBlocksDuplicateExecutionOnFreshAuditServiceInstance() {
        AgentToolAuditMapper freshMapper = mock(AgentToolAuditMapper.class);
        when(freshMapper.insert(any())).thenThrow(new DuplicateKeyException("uk_agent_tool_audit_request_invocation"));
        AgentToolAuditService freshAuditService = new AgentToolAuditService(freshMapper, properties);
        AgentToolExecutionService freshExecution = new AgentToolExecutionService(
                capabilityService, userMapper, noteMapper, sessionMapper, messageMapper, freshAuditService);

        String requestId = UUID.randomUUID().toString();
        AgentToolRequest request = sampleRequest(requestId, "inv-db-dup-1");

        AgentToolException thrown = assertThrows(AgentToolException.class, () -> freshExecution.execute(request));
        assertEquals(AgentToolError.TOOL_FORBIDDEN, thrown.error());
        verifyNoInteractions(userMapper, noteMapper, sessionMapper, messageMapper);
        verify(freshMapper, never()).updateTerminalState(any(), any(), any(), any(), any(), any());
    }

    @Test
    void resourceDenialRecordsRejectedAuditState() {
        when(sessionMapper.selectByIdForUser(9, 3, 7)).thenReturn(null);
        String requestId = UUID.randomUUID().toString();
        AgentToolRequest request = sampleRequest(requestId, "inv-denied-1");

        AgentToolException thrown = assertThrows(AgentToolException.class, () -> executionService.execute(request));
        assertEquals(AgentToolError.TOOL_FORBIDDEN, thrown.error());

        verify(auditMapper).insert(any());
        verify(auditMapper).updateTerminalState(
                eq(requestId),
                eq("inv-denied-1"),
                eq("rejected"),
                eq("TOOL_FORBIDDEN"),
                any(LocalDateTime.class),
                anyLong());
    }

    @Test
    void capabilityFailureRecordsRejectedAuditWithoutLeakingCapability() {
        doThrow(new AgentToolException(AgentToolError.TOOL_FORBIDDEN)).when(capabilityService).verifyAndConsume(any());
        String requestId = UUID.randomUUID().toString();
        AgentToolRequest request = sampleRequest(requestId, "inv-cap-fail-1", "v1.c2VjcmV0.c2lnbmF0dXJl");

        AgentToolException thrown = assertThrows(AgentToolException.class, () -> executionService.execute(request));
        assertEquals(AgentToolError.TOOL_FORBIDDEN, thrown.error());

        ArgumentCaptor<AgentToolAudit> auditCaptor = ArgumentCaptor.forClass(AgentToolAudit.class);
        verify(auditMapper).insert(auditCaptor.capture());
        verify(auditMapper, never()).updateTerminalState(any(), any(), any(), any(), any(), any());
        verifyNoInteractions(userMapper, noteMapper, sessionMapper, messageMapper);

        AgentToolAudit rejected = auditCaptor.getValue();
        assertEquals("rejected", rejected.getStatus());
        assertEquals("TOOL_FORBIDDEN", rejected.getErrorCode());
        assertTrue(rejected.getInvocationId().startsWith("rejected:"));
        assertTrue(rejected.getInvocationId().contains("inv-cap-fail-1"));
        assertFalse(rejected.getArgsSummary().contains("v1.c2VjcmV0.c2lnbmF0dXJl"));
        assertFalse(rejected.getArgsSummary().contains("Bearer "));
        assertFalse(rejected.getArgsSummary().contains("eyJ"));
    }

    @Test
    void preExecutionCapabilityFailureDoesNotPoisonSubsequentValidExecution() {
        AgentServiceProperties realProps = new AgentServiceProperties();
        realProps.setToolCapabilitySecret("test-agent-tool-capability-secret");
        AgentCapabilityService realCap = new AgentCapabilityService(realProps);
        AgentToolAuditMapper uniqueMapper = uniqueKeyAuditMapper();
        AgentToolAuditService realAudit = new AgentToolAuditService(uniqueMapper, realProps);
        AgentToolExecutionService realExecution = new AgentToolExecutionService(
                realCap, userMapper, noteMapper, sessionMapper, messageMapper, realAudit);

        UUID requestUuid = UUID.randomUUID();
        String requestId = requestUuid.toString();
        String validCap = realCap.issue(requestUuid, 7, 0, 3, 9L);

        AgentToolRequest forged = sampleRequest(requestId, "inv-no-poison-1", "v1.ZmFrZQ.ZmFrZQ");
        AgentToolException rejected = assertThrows(AgentToolException.class, () -> realExecution.execute(forged));
        assertEquals(AgentToolError.TOOL_FORBIDDEN, rejected.error());

        AgentToolRequest valid = sampleRequest(requestId, "inv-no-poison-1", validCap);
        AgentToolResponse response = realExecution.execute(valid);
        assertEquals(AgentToolResponse.Status.SUCCEEDED, response.status());
        verify(messageMapper, times(1)).selectRecentSuccessful(eq(9), anyInt());
    }

    @Test
    void concurrentDuplicateCallbacksAllowExactlyOneExecution() throws Exception {
        AgentServiceProperties realProps = new AgentServiceProperties();
        realProps.setToolCapabilitySecret("test-agent-tool-capability-secret");
        AgentCapabilityService realCap = new AgentCapabilityService(realProps);
        AgentToolAuditMapper uniqueMapper = uniqueKeyAuditMapper();
        AgentToolAuditService realAudit = new AgentToolAuditService(uniqueMapper, realProps);
        AgentToolExecutionService realExecution = new AgentToolExecutionService(
                realCap, userMapper, noteMapper, sessionMapper, messageMapper, realAudit);

        UUID requestUuid = UUID.randomUUID();
        String requestId = requestUuid.toString();
        String validCap = realCap.issue(requestUuid, 7, 0, 3, 9L);
        AgentToolRequest req1 = sampleRequest(requestId, "inv-concurrent-1", validCap);
        AgentToolRequest req2 = sampleRequest(requestId, "inv-concurrent-1", validCap);

        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch start = new CountDownLatch(1);
        AtomicInteger successes = new AtomicInteger();
        AtomicInteger forbiddens = new AtomicInteger();

        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            List<Future<?>> futures = new ArrayList<>();
            for (AgentToolRequest req : List.of(req1, req2)) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    assertTrue(start.await(5, TimeUnit.SECONDS));
                    try {
                        AgentToolResponse res = realExecution.execute(req);
                        if (res.status() == AgentToolResponse.Status.SUCCEEDED) {
                            successes.incrementAndGet();
                        }
                    } catch (AgentToolException ex) {
                        if (ex.error() == AgentToolError.TOOL_FORBIDDEN) {
                            forbiddens.incrementAndGet();
                        } else {
                            throw ex;
                        }
                    }
                    return null;
                }));
            }
            assertTrue(ready.await(5, TimeUnit.SECONDS));
            start.countDown();
            for (Future<?> future : futures) {
                future.get(5, TimeUnit.SECONDS);
            }
        }

        assertEquals(1, successes.get());
        assertEquals(1, forbiddens.get());
        verify(messageMapper, times(1)).selectRecentSuccessful(eq(9), anyInt());
        AgentToolAudit persisted = uniqueMapper.selectByRequestAndInvocation(requestId, "inv-concurrent-1");
        assertNotNull(persisted);
        assertEquals("succeeded", persisted.getStatus());
    }

    @Test
    void mapperTimeoutRecordsTimedOutAuditState() {
        when(messageMapper.selectRecentSuccessful(eq(9), anyInt()))
                .thenThrow(new QueryTimeoutException("db query timeout"));
        String requestId = UUID.randomUUID().toString();
        AgentToolRequest request = sampleRequest(requestId, "inv-timeout-1");

        AgentToolException thrown = assertThrows(AgentToolException.class, () -> executionService.execute(request));
        assertEquals(AgentToolError.TOOL_EXECUTION_FAILED, thrown.error());
        assertNull(thrown.getCause());

        verify(auditMapper).insert(any());
        verify(auditMapper).updateTerminalState(
                eq(requestId),
                eq("inv-timeout-1"),
                eq("timed_out"),
                eq("TOOL_EXECUTION_FAILED"),
                any(LocalDateTime.class),
                anyLong());
    }

    private static AgentToolAuditMapper uniqueKeyAuditMapper() {
        ConcurrentHashMap<String, AgentToolAudit> rows = new ConcurrentHashMap<>();
        return new AgentToolAuditMapper() {
            @Override
            public int insert(AgentToolAudit audit) {
                String key = audit.getRequestId() + ":" + audit.getInvocationId();
                if (rows.putIfAbsent(key, audit) != null) {
                    throw new DuplicateKeyException("uk_agent_tool_audit_request_invocation");
                }
                return 1;
            }

            @Override
            public int updateTerminalState(String requestId, String invocationId, String status,
                                           String errorCode, LocalDateTime finishedAt, Long durationMs) {
                AgentToolAudit existing = rows.get(requestId + ":" + invocationId);
                if (existing != null) {
                    existing.setStatus(status);
                    existing.setErrorCode(errorCode);
                    existing.setFinishedAt(finishedAt);
                    existing.setDurationMs(durationMs);
                }
                return existing != null ? 1 : 0;
            }

            @Override
            public AgentToolAudit selectByRequestAndInvocation(String requestId, String invocationId) {
                return rows.get(requestId + ":" + invocationId);
            }
        };
    }

    @Test
    void mapperExceptionRecordsFailedAuditState() {
        when(messageMapper.selectRecentSuccessful(eq(9), anyInt()))
                .thenThrow(new IllegalStateException("database-password Bearer secretToken eyJhbGciOiJIUzI1NiJ9.payload.sig"));
        String requestId = UUID.randomUUID().toString();
        AgentToolRequest request = sampleRequest(requestId, "inv-failed-1");

        AgentToolException thrown = assertThrows(AgentToolException.class, () -> executionService.execute(request));
        assertEquals(AgentToolError.TOOL_EXECUTION_FAILED, thrown.error());

        verify(auditMapper).insert(any());
        verify(auditMapper).updateTerminalState(
                eq(requestId),
                eq("inv-failed-1"),
                eq("failed"),
                eq("TOOL_EXECUTION_FAILED"),
                any(LocalDateTime.class),
                anyLong());
    }

    @Test
    void agentRequestFactoryPropagatesCustomPromptVersionToAuditRecord() {
        AgentServiceProperties customProps = new AgentServiceProperties();
        customProps.setToolCapabilitySecret("test-agent-tool-capability-secret");
        customProps.setPromptVersion("v3-custom");
        AgentCapabilityService realCap = new AgentCapabilityService(customProps);
        AgentToolAuditService realAudit = new AgentToolAuditService(auditMapper, customProps);
        AgentRequestFactory factory = new AgentRequestFactory(realCap, customProps, realAudit);
        UserContextHolder.set(new CurrentUser(7, 0));

        NoteDetailVO note = new NoteDetailVO(3, "title", "SECRET_NOTE_CONTENT_DO_NOT_AUDIT", 4, "course", 7, "user", 0, null, null);
        AgentRunRequest runRequest = factory.create(note, List.of(), "question", 7, 9);
        assertEquals("v3-custom", runRequest.promptVersion());

        // Mutate default property afterward to confirm audit resolves the registered per-request version.
        customProps.setPromptVersion("v4-other");

        AgentToolExecutionService realExecution = new AgentToolExecutionService(
                realCap, userMapper, noteMapper, sessionMapper, messageMapper, realAudit);
        AgentToolRequest toolRequest = sampleRequest(
                runRequest.requestId().toString(),
                "inv-prompt-1",
                runRequest.toolCapabilities().get("read_session_context"));

        realExecution.execute(toolRequest);

        ArgumentCaptor<AgentToolAudit> auditCaptor = ArgumentCaptor.forClass(AgentToolAudit.class);
        verify(auditMapper).insert(auditCaptor.capture());
        assertEquals("v3-custom", auditCaptor.getValue().getPromptVersion());
    }

    @Test
    void sanitizeSummaryRedactsSensitiveTokensAndTruncates() {
        String longRaw = "{\"token\":\"Bearer abc.def.ghi\",\"jwt\":\"eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature\","
                + "\"cap\":\"v1.cGF5bG9hZA.c2lnbmF0dXJl\",\"pad\":\"" + "x".repeat(600) + "\"}";

        String sanitized = AgentToolAuditService.sanitizeSummary(longRaw);

        assertFalse(sanitized.contains("abc.def.ghi"));
        assertFalse(sanitized.contains("eyJhbGci"));
        assertFalse(sanitized.contains("v1.cGF5bG9hZA"));
        assertTrue(sanitized.contains("[REDACTED]"));
        assertTrue(sanitized.length() <= 512);
    }

    @Test
    void rejectedInvocationIdDoesNotSplitUtf16SurrogatePair() {
        String requestId = UUID.randomUUID().toString();
        String rawInvocationId = "a".repeat(109) + "\uD83D\uDE00" + "tail";

        auditService.recordRejectedBeforeExecution(
                sampleRequest(requestId, rawInvocationId),
                AgentToolError.TOOL_FORBIDDEN,
                LocalDateTime.now(),
                LocalDateTime.now(),
                5L);

        ArgumentCaptor<AgentToolAudit> auditCaptor = ArgumentCaptor.forClass(AgentToolAudit.class);
        verify(auditMapper).insert(auditCaptor.capture());
        String recordedId = auditCaptor.getValue().getInvocationId();
        assertTrue(recordedId.length() <= 128);
        assertFalse(Character.isHighSurrogate(recordedId.charAt(recordedId.length() - 1)));
    }

    @Test
    void agentServicePropertiesResolvePromptVersionHandlesNullBlankAndTrim() {
        assertEquals(AgentServiceProperties.DEFAULT_PROMPT_VERSION,
                AgentServiceProperties.resolvePromptVersion(null));

        AgentServiceProperties blankProps = new AgentServiceProperties();
        blankProps.setPromptVersion("   ");
        assertEquals(AgentServiceProperties.DEFAULT_PROMPT_VERSION,
                AgentServiceProperties.resolvePromptVersion(blankProps));

        AgentServiceProperties customProps = new AgentServiceProperties();
        customProps.setPromptVersion(" v3-custom ");
        assertEquals("v3-custom", AgentServiceProperties.resolvePromptVersion(customProps));
    }
}

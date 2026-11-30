package org.backend.service;

import lombok.extern.slf4j.Slf4j;
import org.backend.dto.AgentToolRequest;
import org.backend.dto.AgentToolResponse;
import org.backend.entity.AgentToolAudit;
import org.backend.entity.User;
import org.backend.enums.AgentToolError;
import org.backend.exception.AgentToolException;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.backend.mapper.NoteMapper;
import org.backend.mapper.UserMapper;
import org.backend.vo.NoteDetailVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.stereotype.Service;

import java.sql.SQLTimeoutException;
import java.time.LocalDateTime;
import java.util.Objects;
import java.util.concurrent.TimeoutException;

/**
 * Java is the only execution boundary for business data. The service never writes to the database.
 */
@Service
@Slf4j
public class AgentToolExecutionService {
    private final AgentCapabilityService capabilities;
    private final UserMapper users;
    private final NoteMapper notes;
    private final AiChatSessionMapper sessions;
    private final AiChatMessageMapper messages;
    private final AgentToolAuditService auditService;

    public AgentToolExecutionService(AgentCapabilityService capabilities, UserMapper users, NoteMapper notes,
                                     AiChatSessionMapper sessions, AiChatMessageMapper messages) {
        this(capabilities, users, notes, sessions, messages, new AgentToolAuditService(null, null));
    }

    @Autowired
    public AgentToolExecutionService(AgentCapabilityService capabilities, UserMapper users, NoteMapper notes,
                                     AiChatSessionMapper sessions, AiChatMessageMapper messages,
                                     @Autowired(required = false) AgentToolAuditService auditService) {
        this.capabilities = capabilities;
        this.users = users;
        this.notes = notes;
        this.sessions = sessions;
        this.messages = messages;
        this.auditService = auditService != null ? auditService : new AgentToolAuditService(null, null);
    }

    public AgentToolResponse execute(AgentToolRequest request) {
        LocalDateTime startedAt = LocalDateTime.now();
        long startNanos = System.nanoTime();
        AgentToolAudit audit = verifyAndBeginAudit(request, startedAt, startNanos);
        ExecutionPhase phase = new ExecutionPhase();
        try {
            int sessionId = validateContextAccess(request, phase);
            AgentToolResponse result = loadSafeResponse(request, sessionId, phase);
            auditService.completeExecution(
                    audit, AgentToolAuditService.STATUS_SUCCEEDED, null, LocalDateTime.now(), elapsedMs(startNanos));
            return result;
        } catch (AgentToolException error) {
            throw handleAgentToolFailure(request, audit, phase, startNanos, error);
        } catch (RuntimeException error) {
            throw handleUnexpectedFailure(request, audit, phase, startNanos, error);
        }
    }

    private AgentToolAudit verifyAndBeginAudit(AgentToolRequest request,
                                               LocalDateTime startedAt,
                                               long startNanos) {
        synchronized (auditService.lockFor(request)) {
            try {
                capabilities.verifyAndConsume(request);
            } catch (AgentToolException error) {
                auditService.recordRejectedBeforeExecution(
                        request, error.error(), startedAt, LocalDateTime.now(), elapsedMs(startNanos));
                throw error;
            }
            return auditService.beginIdempotentExecution(request, startedAt);
        }
    }

    private int validateContextAccess(AgentToolRequest request, ExecutionPhase phase) {
        Integer userId = request.context().user().userId();
        Integer noteId = request.context().note().noteId();
        long rawSessionId = request.context().session().sessionId();
        if (rawSessionId > Integer.MAX_VALUE) {
            forbidden();
        }
        int sessionId = (int) rawSessionId;
        User user = users.getUserById(userId);
        if (user == null || !Objects.equals(user.getRole(), request.context().user().role())) {
            forbidden();
        }
        phase.set("note");
        NoteDetailVO note = notes.selectById(noteId);
        // Existing notes are publicly readable; conversation ownership is checked separately below.
        if (note == null) {
            forbidden();
        }
        phase.set("session");
        if (sessions.selectByIdForUser(sessionId, noteId, userId) == null) {
            forbidden();
        }
        return sessionId;
    }

    private AgentToolResponse loadSafeResponse(AgentToolRequest request, int sessionId, ExecutionPhase phase) {
        phase.set("messages");
        var safeMessages = messages.selectRecentSuccessful(sessionId, Math.min(request.arguments().limit(), 10))
                .stream()
                .map(message -> new AgentToolResponse.Message(message.getRole(), message.getContent()))
                .toList();
        phase.set("result");
        AgentToolResponse result = AgentToolResponse.success(request, safeMessages);
        if (result.compactBytes().length > 8000) {
            throw new AgentToolException(AgentToolError.TOOL_RESULT_TOO_LARGE);
        }
        return result;
    }

    private AgentToolException handleAgentToolFailure(AgentToolRequest request,
                                                      AgentToolAudit audit,
                                                      ExecutionPhase phase,
                                                      long startNanos,
                                                      AgentToolException error) {
        String status = error.error().status() >= 500
                ? AgentToolAuditService.STATUS_FAILED
                : AgentToolAuditService.STATUS_REJECTED;
        auditService.completeExecution(
                audit, status, error.error().name(), LocalDateTime.now(), elapsedMs(startNanos));
        if (error.error() == AgentToolError.TOOL_EXECUTION_FAILED) {
            log.warn("Agent tool execution failed: requestId={}, phase={}, errorType={}",
                    request.requestId(), phase.name(), error.getClass().getSimpleName());
        }
        return error;
    }

    private AgentToolException handleUnexpectedFailure(AgentToolRequest request,
                                                       AgentToolAudit audit,
                                                       ExecutionPhase phase,
                                                       long startNanos,
                                                       RuntimeException error) {
        String terminalStatus = isTimeoutException(error)
                ? AgentToolAuditService.STATUS_TIMED_OUT
                : AgentToolAuditService.STATUS_FAILED;
        auditService.completeExecution(
                audit, terminalStatus, AgentToolError.TOOL_EXECUTION_FAILED.name(),
                LocalDateTime.now(), elapsedMs(startNanos));
        log.warn("Agent tool execution failed: requestId={}, phase={}, errorType={}",
                request.requestId(), phase.name(), error.getClass().getSimpleName());
        return new AgentToolException(AgentToolError.TOOL_EXECUTION_FAILED);
    }

    private static final class ExecutionPhase {
        private String name = "user";

        private void set(String name) {
            this.name = name;
        }

        private String name() {
            return name;
        }
    }

    private static boolean isTimeoutException(Throwable throwable) {
        Throwable current = throwable;
        for (int depth = 0; current != null && depth < 10; depth++) {
            if (current instanceof QueryTimeoutException
                    || current instanceof SQLTimeoutException
                    || current instanceof TimeoutException) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }

    private static long elapsedMs(long startNanos) {
        return Math.max(0L, (System.nanoTime() - startNanos) / 1_000_000L);
    }

    private static void forbidden() {
        throw new AgentToolException(AgentToolError.TOOL_FORBIDDEN);
    }
}

package org.backend.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.backend.config.AgentServiceProperties;
import org.backend.dto.AgentToolRequest;
import org.backend.entity.AgentToolAudit;
import org.backend.enums.AgentToolError;
import org.backend.exception.AgentToolException;
import org.backend.mapper.AgentToolAuditMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Persists redacted tool execution audit trails and enforces (requestId, invocationId) idempotency.
 */
@Slf4j
@Service
public class AgentToolAuditService {

    public static final String DEFAULT_PROMPT_VERSION = AgentServiceProperties.DEFAULT_PROMPT_VERSION;
    public static final String STATUS_RUNNING = "running";
    public static final String STATUS_SUCCEEDED = "succeeded";
    public static final String STATUS_REJECTED = "rejected";
    public static final String STATUS_TIMED_OUT = "timed_out";
    public static final String STATUS_FAILED = "failed";
    public static final String ERROR_DUPLICATE_INVOCATION = "DUPLICATE_INVOCATION";

    private static final int MAX_CACHE_SIZE = 10_000;
    private static final int LOCK_STRIPES = 256;
    private static final Duration INVOCATION_TTL = Duration.ofHours(1);
    private static final int MAX_ARGS_SUMMARY_LENGTH = 512;
    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Pattern BEARER_PATTERN = Pattern.compile("(?i)Bearer\\s+[A-Za-z0-9._~+/=-]+");
    private static final Pattern JWT_PATTERN = Pattern.compile("eyJ[A-Za-z0-9_-]*\\.[A-Za-z0-9_-]*\\.[A-Za-z0-9_-]*");
    private static final Pattern CAPABILITY_PATTERN = Pattern.compile("v1\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+");

    private final AgentToolAuditMapper auditMapper;
    private final AgentServiceProperties properties;
    private final BoundedTtlCache<String> promptVersions = new BoundedTtlCache<>(MAX_CACHE_SIZE, INVOCATION_TTL);
    private final BoundedTtlCache<Boolean> executedInvocations = new BoundedTtlCache<>(MAX_CACHE_SIZE, INVOCATION_TTL);
    private final Object[] keyLocks = new Object[LOCK_STRIPES];

    public AgentToolAuditService() {
        this(null, null);
    }

    @Autowired
    public AgentToolAuditService(
            @Autowired(required = false) AgentToolAuditMapper auditMapper,
            @Autowired(required = false) AgentServiceProperties properties) {
        this.auditMapper = auditMapper;
        this.properties = properties;
        for (int i = 0; i < keyLocks.length; i++) {
            keyLocks[i] = new Object();
        }
    }

    public Object lockFor(AgentToolRequest request) {
        String key = request == null ? "null:null" : invocationKey(request);
        return keyLocks[Math.floorMod(key.hashCode(), LOCK_STRIPES)];
    }

    public void registerPromptVersion(String requestId, String promptVersion) {
        if (requestId == null || requestId.isBlank()) {
            return;
        }
        String effective = (promptVersion == null || promptVersion.isBlank())
                ? AgentServiceProperties.resolvePromptVersion(properties)
                : promptVersion.trim();
        promptVersions.put(requestId, effective, Instant.now());
    }

    public String resolvePromptVersion(String requestId) {
        if (requestId != null) {
            String cached = promptVersions.getIfPresent(requestId, Instant.now());
            if (cached != null && !cached.isBlank()) {
                return cached;
            }
        }
        return AgentServiceProperties.resolvePromptVersion(properties);
    }

    /**
     * Strips sensitive credential tokens (Bearer, JWT, capability) and enforces column width limits.
     */
    public static String sanitizeSummary(String raw) {
        if (raw == null) {
            return "{}";
        }
        String sanitized = BEARER_PATTERN.matcher(raw).replaceAll("[REDACTED]");
        sanitized = JWT_PATTERN.matcher(sanitized).replaceAll("[REDACTED]");
        sanitized = CAPABILITY_PATTERN.matcher(sanitized).replaceAll("[REDACTED]");
        return truncateUtf16Safely(sanitized, MAX_ARGS_SUMMARY_LENGTH);
    }

    public String summarizeArguments(AgentToolRequest request) {
        if (request == null) {
            return "{}";
        }
        Map<String, Object> summary = new TreeMap<>();
        if (request.arguments() != null && request.arguments().limit() != null) {
            summary.put("limit", request.arguments().limit());
        }
        if (request.context() != null) {
            if (request.context().note() != null && request.context().note().noteId() != null) {
                summary.put("noteId", request.context().note().noteId());
            }
            if (request.context().session() != null && request.context().session().sessionId() != null) {
                summary.put("sessionId", request.context().session().sessionId());
            }
        }
        try {
            return sanitizeSummary(JSON.writeValueAsString(summary));
        } catch (JsonProcessingException ignored) {
            return "{}";
        }
    }

    public AgentToolAudit beginIdempotentExecution(AgentToolRequest request, LocalDateTime startedAt) {
        Instant now = Instant.now();
        String key = invocationKey(request);

        String promptVersion = resolvePromptVersion(request.requestId());
        String argsSummary = summarizeArguments(request);
        Integer userId = safeUserId(request);
        LocalDateTime effectiveStart = startedAt != null ? startedAt : LocalDateTime.now();

        if (!executedInvocations.putIfAbsent(key, Boolean.TRUE, now)) {
            logAudit(request.requestId(), request.invocationId(), userId, request.toolName(),
                    promptVersion, STATUS_REJECTED, ERROR_DUPLICATE_INVOCATION,
                    effectiveStart, effectiveStart, 0L, argsSummary);
            throw new AgentToolException(AgentToolError.TOOL_FORBIDDEN);
        }

        AgentToolAudit audit = AgentToolAudit.builder()
                .requestId(request.requestId())
                .invocationId(request.invocationId())
                .userId(userId)
                .toolName(request.toolName())
                .argsSummary(argsSummary)
                .promptVersion(promptVersion)
                .status(STATUS_RUNNING)
                .errorCode(null)
                .startedAt(effectiveStart)
                .createTime(effectiveStart)
                .build();

        if (auditMapper != null) {
            try {
                auditMapper.insert(audit);
            } catch (DuplicateKeyException duplicate) {
                logAudit(request.requestId(), request.invocationId(), userId, request.toolName(),
                        promptVersion, STATUS_REJECTED, ERROR_DUPLICATE_INVOCATION,
                        effectiveStart, effectiveStart, 0L, argsSummary);
                throw new AgentToolException(AgentToolError.TOOL_FORBIDDEN);
            } catch (RuntimeException error) {
                log.warn("Agent tool audit insert skipped: requestId={}, invocationId={}, errorType={}",
                        request.requestId(), request.invocationId(), error.getClass().getSimpleName());
            }
        }
        return audit;
    }

    public void completeExecution(AgentToolAudit audit, String status, String errorCode,
                                  LocalDateTime finishedAt, long durationMs) {
        if (audit == null) {
            return;
        }
        long safeDuration = Math.max(0L, durationMs);
        LocalDateTime effectiveFinish = finishedAt != null ? finishedAt : LocalDateTime.now();
        audit.setStatus(status);
        audit.setErrorCode(errorCode);
        audit.setFinishedAt(effectiveFinish);
        audit.setDurationMs(safeDuration);

        if (auditMapper != null) {
            try {
                auditMapper.updateTerminalState(audit.getRequestId(), audit.getInvocationId(),
                        status, errorCode, effectiveFinish, safeDuration);
            } catch (RuntimeException error) {
                log.warn("Agent tool audit terminal update skipped: requestId={}, invocationId={}, errorType={}",
                        audit.getRequestId(), audit.getInvocationId(), error.getClass().getSimpleName());
            }
        }
        logAudit(audit.getRequestId(), audit.getInvocationId(), audit.getUserId(), audit.getToolName(),
                audit.getPromptVersion(), status, errorCode,
                audit.getStartedAt(), effectiveFinish, safeDuration, audit.getArgsSummary());
    }

    public void recordRejectedBeforeExecution(AgentToolRequest request, AgentToolError error,
                                              LocalDateTime startedAt, LocalDateTime finishedAt, long durationMs) {
        if (request == null) {
            return;
        }
        long safeDuration = Math.max(0L, durationMs);
        LocalDateTime effectiveStart = startedAt != null ? startedAt : LocalDateTime.now();
        LocalDateTime effectiveFinish = finishedAt != null ? finishedAt : effectiveStart;
        String errorCode = error != null ? error.name() : AgentToolError.TOOL_FORBIDDEN.name();
        String promptVersion = resolvePromptVersion(request.requestId());
        String argsSummary = summarizeArguments(request);
        Integer userId = safeUserId(request);

        // Synthesize a non-colliding invocationId so unverified or concurrent capability failures
        // never claim or poison the real (request_id, invocation_id) idempotency slot.
        if (auditMapper != null && userId != null) {
            AgentToolAudit audit = AgentToolAudit.builder()
                    .requestId(request.requestId())
                    .invocationId(rejectedInvocationId(request.invocationId()))
                    .userId(userId)
                    .toolName(request.toolName())
                    .argsSummary(argsSummary)
                    .promptVersion(promptVersion)
                    .status(STATUS_REJECTED)
                    .errorCode(errorCode)
                    .startedAt(effectiveStart)
                    .finishedAt(effectiveFinish)
                    .durationMs(safeDuration)
                    .createTime(effectiveStart)
                    .build();
            try {
                auditMapper.insert(audit);
            } catch (DuplicateKeyException ignored) {
                // Defensive guard against unexpected collision.
            } catch (RuntimeException dbError) {
                log.warn("Agent pre-execution audit insert skipped: requestId={}, invocationId={}, errorType={}",
                        request.requestId(), request.invocationId(), dbError.getClass().getSimpleName());
            }
        }
        logAudit(request.requestId(), request.invocationId(), userId, request.toolName(),
                promptVersion, STATUS_REJECTED, errorCode,
                effectiveStart, effectiveFinish, safeDuration, argsSummary);
    }

    private static String rejectedInvocationId(String rawInvocationId) {
        String prefix = "rejected:" + UUID.randomUUID().toString().substring(0, 8) + ":";
        String safe = (rawInvocationId == null || rawInvocationId.isBlank()) ? "unknown" : rawInvocationId.trim();
        int maxTail = 128 - prefix.length();
        return prefix + truncateUtf16Safely(safe, maxTail);
    }

    private static String truncateUtf16Safely(String value, int maxLength) {
        if (value.length() <= maxLength) {
            return value;
        }
        int end = maxLength;
        if (end > 0 && Character.isHighSurrogate(value.charAt(end - 1))) {
            end--;
        }
        return value.substring(0, end);
    }

    /** Bounded insertion-ordered TTL cache with O(1) amortized expiration and overflow eviction. */
    private static final class BoundedTtlCache<V> {
        private record TimedEntry<V>(V value, Instant recordedAt) { }

        private final int maxSize;
        private final Duration ttl;
        private final LinkedHashMap<String, TimedEntry<V>> entries = new LinkedHashMap<>();

        private BoundedTtlCache(int maxSize, Duration ttl) {
            this.maxSize = maxSize;
            this.ttl = ttl;
        }

        private synchronized void put(String key, V value, Instant now) {
            evictExpired(now);
            entries.remove(key);
            evictOverflowIfNeeded();
            entries.put(key, new TimedEntry<>(value, now));
        }

        private synchronized V getIfPresent(String key, Instant now) {
            TimedEntry<V> entry = entries.get(key);
            if (entry == null) {
                return null;
            }
            if (entry.recordedAt().isBefore(now.minus(ttl))) {
                entries.remove(key);
                return null;
            }
            return entry.value();
        }

        private synchronized boolean putIfAbsent(String key, V value, Instant now) {
            evictExpired(now);
            TimedEntry<V> existing = entries.get(key);
            if (existing != null) {
                if (!existing.recordedAt().isBefore(now.minus(ttl))) {
                    return false;
                }
                entries.remove(key);
            }
            evictOverflowIfNeeded();
            entries.put(key, new TimedEntry<>(value, now));
            return true;
        }

        private void evictExpired(Instant now) {
            Instant cutoff = now.minus(ttl);
            Iterator<Map.Entry<String, TimedEntry<V>>> iterator = entries.entrySet().iterator();
            while (iterator.hasNext()) {
                if (iterator.next().getValue().recordedAt().isBefore(cutoff)) {
                    iterator.remove();
                } else {
                    break;
                }
            }
        }

        private void evictOverflowIfNeeded() {
            Iterator<Map.Entry<String, TimedEntry<V>>> iterator = entries.entrySet().iterator();
            while (entries.size() >= maxSize && iterator.hasNext()) {
                iterator.next();
                iterator.remove();
            }
        }
    }

    private static String invocationKey(AgentToolRequest request) {
        return request.requestId() + ":" + request.invocationId();
    }

    private static Integer safeUserId(AgentToolRequest request) {
        if (request.context() == null || request.context().user() == null) {
            return null;
        }
        return request.context().user().userId();
    }

    private static String formatTimestamp(LocalDateTime timestamp) {
        return timestamp == null ? "null" : DateTimeFormatter.ISO_LOCAL_DATE_TIME.format(timestamp);
    }

    private void logAudit(String requestId, String invocationId, Integer userId, String toolName,
                          String promptVersion, String status, String errorCode,
                          LocalDateTime startedAt, LocalDateTime finishedAt,
                          long durationMs, String argsSummary) {
        log.info("tool_audit requestId={} invocationId={} userId={} toolName={} promptVersion={} status={} errorCode={} startedAt={} finishedAt={} durationMs={} argsSummary={}",
                requestId, invocationId, userId, toolName, promptVersion, status, errorCode,
                formatTimestamp(startedAt), formatTimestamp(finishedAt), durationMs, argsSummary);
    }
}

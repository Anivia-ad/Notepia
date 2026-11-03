package org.backend.service;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.backend.config.AgentServiceProperties;
import org.backend.dto.AgentToolRequest;
import org.backend.enums.AgentToolError;
import org.backend.exception.AgentToolException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.Base64;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

/** Request-bound, one-use grants. Callback traffic must reach the Java process that issued the grant. */
@Service
public class AgentCapabilityService {
    private static final long TTL_SECONDS = 60;
    private static final String AUDIENCE = "agent-tool-callback";
    private static final Set<String> KEYS = Set.of("aud", "exp", "iat", "nonce", "noteId", "requestId",
            "role", "sessionId", "toolName", "userId");
    private static final ObjectMapper JSON = new ObjectMapper()
            .enable(JsonParser.Feature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);
    private static final Base64.Encoder ENCODER = Base64.getUrlEncoder().withoutPadding();
    private final ConcurrentHashMap<String, Grant> grants = new ConcurrentHashMap<>();
    private final AgentServiceProperties properties;
    private final Clock clock;
    private final Supplier<UUID> nonceSource;

    private record Grant(long expiresAt, String canonicalClaims) { }

    @Autowired
    public AgentCapabilityService(AgentServiceProperties properties) {
        this(properties, Clock.systemUTC(), UUID::randomUUID);
    }

    public AgentCapabilityService(AgentServiceProperties properties, Clock clock, Supplier<UUID> nonceSource) {
        this.properties = properties;
        this.clock = clock;
        this.nonceSource = nonceSource;
    }

    public String issue(UUID requestId, Integer userId, Integer role, Integer noteId, Long sessionId) {
        requireSecret();
        long now = clock.instant().getEpochSecond();
        cleanup(now);
        if (requestId == null || userId == null || userId <= 0 || noteId == null || noteId <= 0
                || sessionId == null || sessionId <= 0 || role == null || (role != 0 && role != 1)) forbidden();
        UUID nonce = nonceSource.get();
        if (nonce == null || nonce.version() != 4 || nonce.variant() != 2) forbidden();
        Map<String, Object> claims = new TreeMap<>();
        claims.put("aud", AUDIENCE);
        claims.put("exp", now + TTL_SECONDS);
        claims.put("iat", now);
        claims.put("nonce", nonce.toString());
        claims.put("noteId", noteId);
        claims.put("requestId", requestId.toString());
        claims.put("role", role);
        claims.put("sessionId", sessionId);
        claims.put("toolName", AgentToolRequest.TOOL_NAME);
        claims.put("userId", userId);
        try {
            String canonical = JSON.writeValueAsString(claims);
            String unsigned = "v1." + ENCODER.encodeToString(canonical.getBytes(StandardCharsets.UTF_8));
            String capability = unsigned + "." + ENCODER.encodeToString(sign(unsigned));
            if (grants.putIfAbsent(nonce.toString(), new Grant(now + TTL_SECONDS, canonical)) != null) forbidden();
            return capability;
        } catch (AgentToolException error) {
            throw error;
        } catch (Exception ignored) {
            throw new AgentToolException(AgentToolError.TOOL_EXECUTION_FAILED);
        }
    }

    public void verifyAndConsume(AgentToolRequest request) {
        requireSecret();
        long now = clock.instant().getEpochSecond();
        cleanup(now);
        try {
            String[] parts = request.capability().split("\\.", -1);
            if (parts.length != 3 || !"v1".equals(parts[0])) forbidden();
            byte[] payload = Base64.getUrlDecoder().decode(parts[1]);
            byte[] signature = Base64.getUrlDecoder().decode(parts[2]);
            if (!ENCODER.encodeToString(payload).equals(parts[1]) || !ENCODER.encodeToString(signature).equals(parts[2])
                    || !MessageDigest.isEqual(sign("v1." + parts[1]), signature)) forbidden();
            JsonNode claims = JSON.readTree(payload);
            if (claims == null || !claims.isObject()) forbidden();
            Set<String> keys = new HashSet<>();
            claims.fieldNames().forEachRemaining(keys::add);
            if (!KEYS.equals(keys)) forbidden();
            String audience = claimText(claims, "aud");
            String nonce = claimText(claims, "nonce");
            String requestId = claimText(claims, "requestId");
            String toolName = claimText(claims, "toolName");
            long issuedAt = claimInt(claims, "iat"), expiresAt = claimInt(claims, "exp");
            if (!AUDIENCE.equals(audience) || !AgentToolRequest.canonicalUuid(nonce)
                    || UUID.fromString(nonce).version() != 4 || UUID.fromString(nonce).variant() != 2
                    || !AgentToolRequest.canonicalUuid(requestId) || !request.requestId().equals(requestId)
                    || !AgentToolRequest.TOOL_NAME.equals(toolName) || !request.toolName().equals(toolName)
                    || issuedAt < 0 || issuedAt > now || issuedAt > Long.MAX_VALUE - TTL_SECONDS
                    || expiresAt != issuedAt + TTL_SECONDS || now >= expiresAt
                    || claimInt(claims, "userId") != request.context().user().userId()
                    || claimInt(claims, "role") != request.context().user().role()
                    || claimInt(claims, "noteId") != request.context().note().noteId()
                    || claimInt(claims, "sessionId") != request.context().session().sessionId()) forbidden();
            Map<String, Object> canonicalMap = new TreeMap<>();
            for (String key : KEYS) {
                JsonNode value = claims.get(key);
                if (value.isTextual()) canonicalMap.put(key, claimText(claims, key));
                else canonicalMap.put(key, claimInt(claims, key));
            }
            String canonical = JSON.writeValueAsString(canonicalMap);
            if (!MessageDigest.isEqual(canonical.getBytes(StandardCharsets.UTF_8), payload)) forbidden();
            // All signature, schema, lifetime and binding checks precede this atomic one-use transition.
            Grant grant = grants.remove(nonce);
            if (grant == null || grant.expiresAt() <= now || !grant.canonicalClaims().equals(canonical)) forbidden();
        } catch (AgentToolException error) {
            throw error;
        } catch (Exception ignored) {
            forbidden();
        }
    }

    private byte[] sign(String unsigned) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(properties.getToolCapabilitySecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return mac.doFinal(unsigned.getBytes(StandardCharsets.UTF_8));
    }

    private void requireSecret() {
        if (properties.getToolCapabilitySecret() == null || properties.getToolCapabilitySecret().isBlank()) forbidden();
    }

    private void cleanup(long now) { grants.entrySet().removeIf(entry -> entry.getValue().expiresAt() <= now); }

    private static String claimText(JsonNode claims, String name) {
        JsonNode value = claims.get(name);
        if (value == null || !value.isTextual() || !value.textValue().matches("[\\x20-\\x7E]+")) forbidden();
        return value.textValue();
    }

    private static long claimInt(JsonNode claims, String name) {
        JsonNode value = claims.get(name);
        if (value == null || !value.isIntegralNumber() || !value.canConvertToLong()) forbidden();
        return value.longValue();
    }

    private static void forbidden() { throw new AgentToolException(AgentToolError.TOOL_FORBIDDEN); }
}

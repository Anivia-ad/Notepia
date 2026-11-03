package org.backend.dto;

import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.backend.enums.AgentToolError;
import org.backend.exception.AgentToolException;

import java.util.HashSet;
import java.util.Base64;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

/** Strict callback schema, parsed independently from public API JSON coercion settings. */
public record AgentToolRequest(String toolProtocolVersion, String requestId, String invocationId,
                               String toolName, String capability, Context context, Arguments arguments) {
    public static final String TOOL_NAME = "read_session_context";
    private static final Pattern CAPABILITY = Pattern.compile("v1\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+");
    private static final ObjectMapper JSON = new ObjectMapper()
            .enable(JsonParser.Feature.STRICT_DUPLICATE_DETECTION)
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

    public record Context(User user, Note note, Session session) { }
    public record User(Integer userId, Integer role) { }
    public record Note(Integer noteId) { }
    public record Session(Long sessionId) { }
    public record Arguments(Integer limit) { }

    public static AgentToolRequest parse(String raw) {
        JsonNode root;
        try {
            root = JSON.readTree(raw);
        } catch (Exception ignored) {
            throw new AgentToolException(AgentToolError.INVALID_TOOL_ARGUMENT);
        }
        object(root, Set.of("toolProtocolVersion", "requestId", "invocationId", "toolName",
                "capability", "context", "arguments"), Set.of("toolProtocolVersion", "requestId",
                "invocationId", "toolName", "context", "arguments"));
        String version = text(root.get("toolProtocolVersion"));
        if (!"v1".equals(version)) throw new AgentToolException(AgentToolError.UNSUPPORTED_TOOL_PROTOCOL);
        String name = text(root.get("toolName"));
        if (!TOOL_NAME.equals(name)) throw new AgentToolException(AgentToolError.UNKNOWN_TOOL);
        String requestId = text(root.get("requestId"));
        if (!canonicalUuid(requestId)) invalid();
        String invocationId = text(root.get("invocationId"));
        if (!invocationId.matches("[\\x21-\\x7E]{1,128}")) invalid();
        JsonNode context = root.get("context");
        object(context, Set.of("user", "note", "session"), Set.of("user", "note", "session"));
        JsonNode user = context.get("user"), note = context.get("note"), session = context.get("session");
        object(user, Set.of("userId", "role"), Set.of("userId", "role"));
        object(note, Set.of("noteId"), Set.of("noteId"));
        object(session, Set.of("sessionId"), Set.of("sessionId"));
        int userId = positiveInt(user.get("userId")), noteId = positiveInt(note.get("noteId"));
        JsonNode roleNode = user.get("role");
        if (!roleNode.isIntegralNumber() || !roleNode.canConvertToInt()
                || (roleNode.intValue() != 0 && roleNode.intValue() != 1)) invalid();
        JsonNode sessionIdNode = session.get("sessionId");
        if (!sessionIdNode.isIntegralNumber() || !sessionIdNode.canConvertToLong() || sessionIdNode.longValue() <= 0) invalid();
        JsonNode arguments = root.get("arguments");
        object(arguments, Set.of("limit"), Set.of("limit"));
        int limit = positiveInt(arguments.get("limit"));
        if (limit > 10) invalid();
        JsonNode capabilityNode = root.get("capability");
        if (capabilityNode == null || !capabilityNode.isTextual()
                || !validCapabilityFormat(capabilityNode.textValue())) {
            throw new AgentToolException(AgentToolError.INVALID_CAPABILITY_FORMAT);
        }
        return new AgentToolRequest(version, requestId, invocationId, name, capabilityNode.textValue(),
                new Context(new User(userId, roleNode.intValue()), new Note(noteId),
                        new Session(sessionIdNode.longValue())), new Arguments(limit));
    }

    public static boolean canonicalUuid(String value) {
        try { return UUID.fromString(value).toString().equals(value); }
        catch (IllegalArgumentException ignored) { return false; }
    }

    private static boolean validCapabilityFormat(String value) {
        if (!CAPABILITY.matcher(value).matches()) return false;
        String[] parts = value.split("\\.");
        try {
            Base64.Encoder encoder = Base64.getUrlEncoder().withoutPadding();
            return encoder.encodeToString(Base64.getUrlDecoder().decode(parts[1])).equals(parts[1])
                    && encoder.encodeToString(Base64.getUrlDecoder().decode(parts[2])).equals(parts[2]);
        } catch (IllegalArgumentException ignored) { return false; }
    }

    private static void object(JsonNode value, Set<String> allowed, Set<String> required) {
        if (value == null || !value.isObject()) invalid();
        Set<String> keys = new HashSet<>();
        value.fieldNames().forEachRemaining(keys::add);
        if (!allowed.containsAll(keys) || !keys.containsAll(required)) invalid();
    }

    private static int positiveInt(JsonNode value) {
        if (value == null || !value.isIntegralNumber() || !value.canConvertToInt() || value.intValue() <= 0) invalid();
        return value.intValue();
    }

    private static String text(JsonNode value) {
        if (value == null || !value.isTextual()) invalid();
        return value.textValue();
    }

    private static void invalid() { throw new AgentToolException(AgentToolError.INVALID_TOOL_ARGUMENT); }
}

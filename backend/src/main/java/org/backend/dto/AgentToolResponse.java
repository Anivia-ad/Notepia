package org.backend.dto;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.annotation.JsonValue;
import org.backend.enums.AgentToolError;
import org.backend.exception.AgentToolException;

import java.util.List;

/** 完整 callback envelope 使用紧凑 UTF-8 JSON 序列化。 */
public record AgentToolResponse(String toolProtocolVersion, String requestId, String invocationId,
                                String toolName, Status status, AgentToolError error, Result result) {
    private static final ObjectMapper JSON = new ObjectMapper();
    public enum Status {
        SUCCEEDED;
        @JsonValue public String value() { return "succeeded"; }
    }
    public record Result(List<Message> messages) { }
    public record Message(String role, String content) {
        public Message {
            if (!("user".equals(role) || "assistant".equals(role)) || content == null) {
                throw new AgentToolException(AgentToolError.TOOL_EXECUTION_FAILED);
            }
        }
    }

    public static AgentToolResponse success(AgentToolRequest request, List<Message> messages) {
        return new AgentToolResponse("v1", request.requestId(), request.invocationId(), request.toolName(),
                Status.SUCCEEDED, null, new Result(List.copyOf(messages)));
    }

    public byte[] compactBytes() {
        try { return JSON.writeValueAsBytes(this); }
        catch (Exception ignored) { throw new AgentToolException(AgentToolError.TOOL_EXECUTION_FAILED); }
    }
}

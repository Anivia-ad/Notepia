package org.backend.enums;

/** Fixed errors for the private Agent callback; no exception details are exposed. */
public enum AgentToolError {
    AGENT_AUTHENTICATION_FAILED(401, "agent authentication failed"),
    TOOL_FORBIDDEN(403, "tool access forbidden"),
    UNSUPPORTED_TOOL_PROTOCOL(422, "unsupported tool protocol"),
    UNKNOWN_TOOL(422, "unknown tool"),
    INVALID_TOOL_ARGUMENT(422, "invalid tool argument"),
    INVALID_CAPABILITY_FORMAT(422, "invalid capability format"),
    TOOL_EXECUTION_FAILED(500, "tool execution failed"),
    TOOL_RESULT_TOO_LARGE(500, "tool result too large");

    private final int status;
    private final String message;

    AgentToolError(int status, String message) {
        this.status = status;
        this.message = message;
    }

    public int status() { return status; }
    public String message() { return message; }

    public byte[] body() {
        return ("{\"code\":\"" + name() + "\",\"message\":\"" + message
                + "\",\"data\":null}").getBytes(java.nio.charset.StandardCharsets.UTF_8);
    }
}

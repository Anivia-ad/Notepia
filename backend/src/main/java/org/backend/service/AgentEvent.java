package org.backend.service;

/** Internal, validated event emitted by the Python Agent stream. */
public record AgentEvent(Type type, String data, String requestId) {
    public enum Type { CHUNK, DONE, ERROR }

    public static AgentEvent chunk(String data) {
        return new AgentEvent(Type.CHUNK, data, null);
    }

    public static AgentEvent done(String requestId) {
        return new AgentEvent(Type.DONE, null, requestId);
    }

    public static AgentEvent error(String message) {
        return new AgentEvent(Type.ERROR, message, null);
    }
}

package org.backend.service;

/** Internal, validated event emitted by the Python Agent stream. */
public record AgentEvent(Type type, String data) {
    public enum Type { CHUNK, DONE, ERROR }

    public static AgentEvent chunk(String data) {
        return new AgentEvent(Type.CHUNK, data);
    }

    public static AgentEvent done() {
        return new AgentEvent(Type.DONE, null);
    }

    public static AgentEvent error(String message) {
        return new AgentEvent(Type.ERROR, message);
    }
}

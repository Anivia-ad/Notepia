package org.backend.exception;

import org.backend.enums.AgentToolError;

public final class AgentToolException extends RuntimeException {
    private final AgentToolError error;

    public AgentToolException(AgentToolError error) {
        super(error.message());
        this.error = error;
    }

    public AgentToolError error() { return error; }
}

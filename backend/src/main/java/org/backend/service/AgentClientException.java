package org.backend.service;

public class AgentClientException extends RuntimeException {
    public enum Category { AUTHENTICATION, PROTOCOL, INFRASTRUCTURE, BUSINESS, CANCELLED }

    private final Category category;

    public AgentClientException(Category category, String message) {
        super(message);
        this.category = category;
    }

    public AgentClientException(Category category, String message, Throwable cause) {
        super(message, cause);
        this.category = category;
    }

    public Category getCategory() {
        return category;
    }
}

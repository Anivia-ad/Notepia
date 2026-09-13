package org.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;


public record AgentRunRequest(
        Long sessionId,
        UserContext user,
        NoteContext note,
        List<ConversationMessage> conversationHistory,
        String currentQuestion
) {
    public record UserContext(
            @JsonProperty("userId")
            Integer userId,
            Integer role
    ) {
    }

    public record NoteContext(String content) {
    }

    public record ConversationMessage(
            String role,
            String content
    ) {
    }
}


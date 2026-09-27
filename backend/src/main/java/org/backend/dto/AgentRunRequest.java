package org.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;
import java.util.UUID;


public record AgentRunRequest(
        UUID requestId,
        Long sessionId,
        UserContext user,
        NoteContext note,
        List<ConversationMessage> conversationHistory,
        String currentQuestion,
        List<String> allowedTools,
        String promptVersion
) {
    public record UserContext(
            @JsonProperty("userId")
            Integer userId,
            Integer role
    ) {
    }

    public record NoteContext(
            Integer noteId,
            String title,
            String courseName,
            String content
    ) {
    }

    public record ConversationMessage(
            String role,
            String content
    ) {
    }
}


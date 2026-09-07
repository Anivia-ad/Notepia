package org.backend.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.util.List;


public record AgentRunRequest(
        String requestId,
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
            @JsonProperty("noteId")
            Integer noteId,
            String title,
            @JsonProperty("courseName")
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


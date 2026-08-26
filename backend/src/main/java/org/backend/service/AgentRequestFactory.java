package org.backend.service;

import org.backend.dto.AgentRunRequest;
import org.backend.vo.AiChatMessageVO;
import org.backend.vo.NoteDetailVO;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

/**
 * Builds the internal request sent to the Python agent service.
 */
@Component
public class AgentRequestFactory {

    private static final String PROMPT_VERSION = "v2-grounding";

    public AgentRunRequest create(
            NoteDetailVO note,
            List<AiChatMessageVO> memoryMessages,
            String question,
            Integer userId
    ) {
        List<AgentRunRequest.ConversationMessage> history =
                memoryMessages == null
                        ? List.of()
                        : memoryMessages.stream()
                        .map(message -> new AgentRunRequest.ConversationMessage(
                                message.getRole(),
                                message.getContent()
                        ))
                        .toList();

        return new AgentRunRequest(
                UUID.randomUUID().toString(),
                new AgentRunRequest.UserContext(userId, 0),
                new AgentRunRequest.NoteContext(
                        note.getId(),
                        note.getTitle(),
                        note.getCourseName(),
                        note.getContent()
                ),
                history,
                question,
                List.of("summarize"),
                PROMPT_VERSION
        );
    }
}

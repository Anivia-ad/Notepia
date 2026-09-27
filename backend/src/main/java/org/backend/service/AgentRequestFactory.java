package org.backend.service;

import org.backend.dto.AgentRunRequest;
import org.backend.vo.AiChatMessageVO;
import org.backend.vo.NoteDetailVO;
import org.backend.utils.MarkdownPromptTruncator;
import org.backend.utils.UserContextHolder;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

/**
 * Builds the internal request sent to the Python agent service.
 */
@Component
public class AgentRequestFactory {

    private static final int NOTE_CONTENT_SOFT_LIMIT = 10000;
    private static final int MEMORY_MESSAGE_LIMIT = 10;
    private static final String PROMPT_VERSION = "v2-grounding";

    public AgentRunRequest create(
            NoteDetailVO note,
            List<AiChatMessageVO> memoryMessages,
            String question,
            Integer userId,
            Integer sessionId
    ) {
        List<AgentRunRequest.ConversationMessage> history = memoryMessages == null
                ? List.of()
                : memoryMessages.stream()
                .map(message -> new AgentRunRequest.ConversationMessage(
                        message.getRole(),
                        message.getContent()
                ))
                .toList();

        if (history.size() > MEMORY_MESSAGE_LIMIT) {
            history = history.subList(history.size() - MEMORY_MESSAGE_LIMIT, history.size());
        }
        String content = note.getContent();

        if (content != null && content.length() > NOTE_CONTENT_SOFT_LIMIT) {
            content = MarkdownPromptTruncator.truncate(content)
                    + org.backend.constant.MessageConstant.AI_NOTE_TRUNCATED_SUFFIX;
        }

        Integer role = UserContextHolder.getRole();
        return new AgentRunRequest(
                UUID.randomUUID(),
                sessionId.longValue(),
                new AgentRunRequest.UserContext(userId, role == null ? 0 : role),
                new AgentRunRequest.NoteContext(
                        note.getId(), note.getTitle(), note.getCourseName(), content),
                history,
                question,
                List.of(),
                PROMPT_VERSION
        );
    }

}

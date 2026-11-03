package org.backend.service;

import org.backend.dto.AgentRunRequest;
import org.backend.utils.MarkdownPromptTruncator;
import org.backend.utils.UserContextHolder;
import org.backend.vo.AiChatMessageVO;
import org.backend.vo.NoteDetailVO;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Builds the internal request sent to the Python agent service.
 */
@Component
public class AgentRequestFactory {

    private static final int MEMORY_MESSAGE_LIMIT = 10;
    private static final String PROMPT_VERSION = "v2-grounding";
    private static final List<String> LEARNING_TOOL_NAMES =
            List.of("summarize", "quiz", "mindmap", "read_session_context");

    private final AgentCapabilityService capabilities;

    public AgentRequestFactory(AgentCapabilityService capabilities) { this.capabilities = capabilities; }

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
        String content = MarkdownPromptTruncator.truncateIfNeeded(note.getContent());

        Integer role = UserContextHolder.getRole();
        UUID requestId = UUID.randomUUID();
        int userRole = role == null ? 0 : role;
        String capability = capabilities.issue(requestId, userId, userRole, note.getId(), sessionId.longValue());
        return new AgentRunRequest(
                requestId,
                sessionId.longValue(),
                new AgentRunRequest.UserContext(userId, userRole),
                new AgentRunRequest.NoteContext(
                        note.getId(), note.getTitle(), note.getCourseName(), content),
                history,
                question,
                LEARNING_TOOL_NAMES,
                PROMPT_VERSION,
                Map.of("read_session_context", capability)
        );
    }

}

package org.backend.service;

import org.backend.dto.AgentRunRequest;
import org.backend.vo.AiChatMessageVO;
import org.backend.vo.NoteDetailVO;
import org.backend.utils.UserContextHolder;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Builds the internal request sent to the Python agent service.
 */
@Component
public class AgentRequestFactory {

    private static final int NOTE_CONTENT_SOFT_LIMIT = 10000;
    private static final int NOTE_CONTENT_HARD_LIMIT = 12000;
    private static final int TRUNCATION_LOOKBACK = 2000;
    private static final int MEMORY_MESSAGE_LIMIT = 10;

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
            content = truncateMarkdownForPrompt(content) + org.backend.constant.MessageConstant.AI_NOTE_TRUNCATED_SUFFIX;
        }

        Integer role = UserContextHolder.getRole();
        return new AgentRunRequest(
                sessionId.longValue(),
                new AgentRunRequest.UserContext(userId, role == null ? 0 : role),
                new AgentRunRequest.NoteContext(content),
                history,
                question
        );
    }

    private String truncateMarkdownForPrompt(String content) {
        int hardCut = Math.min(content.length(), NOTE_CONTENT_HARD_LIMIT);
        String capped = content.substring(0, hardCut);
        int searchStart = Math.max(0, hardCut - TRUNCATION_LOOKBACK);
        int paragraphBreak = capped.lastIndexOf("\n\n", hardCut);
        int cutAt = paragraphBreak >= searchStart ? paragraphBreak : -1;
        if (cutAt < 0) {
            int lineBreak = capped.lastIndexOf('\n', hardCut);
            cutAt = lineBreak >= searchStart ? lineBreak : hardCut;
        }
        String truncated = capped.substring(0, cutAt);
        if (countOccurrences(truncated, "```") % 2 != 0) truncated += "\n```";
        return truncated;
    }

    private int countOccurrences(String haystack, String needle) {
        int count = 0;
        int index = 0;
        while ((index = haystack.indexOf(needle, index)) >= 0) {
            count++;
            index += needle.length();
        }
        return count;
    }
}

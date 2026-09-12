package org.backend.service;

import org.backend.config.AgentServiceProperties;
import org.backend.entity.CurrentUser;
import org.backend.utils.UserContextHolder;
import org.backend.vo.AiChatMessageVO;
import org.backend.vo.NoteDetailVO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.backend.constant.MessageConstant.AI_NOTE_TRUNCATED_SUFFIX;
import static org.junit.jupiter.api.Assertions.*;

class AgentRequestFactoryTest {

    @AfterEach
    void clearUser() {
        UserContextHolder.clear();
    }

    @Test
    void buildsProtocolRequestWithRealRoleAndConfiguredLimits() {
        AgentServiceProperties properties = new AgentServiceProperties();
        properties.setMemoryMessageLimit(3);
        properties.setPromptVersion("v2-test");
        AgentRequestFactory factory = new AgentRequestFactory(properties);
        UserContextHolder.set(new CurrentUser(7, 1));

        List<AiChatMessageVO> history = new ArrayList<>();
        for (int index = 0; index < 5; index++) {
            history.add(new AiChatMessageVO(index, 9, "user", "message-" + index, "success", null));
        }

        var request = factory.create(note("# short note"), history, "question", 7);

        assertDoesNotThrow(() -> java.util.UUID.fromString(request.requestId()));
        assertEquals(1, request.user().role());
        assertEquals(3, request.conversationHistory().size());
        assertEquals("message-2", request.conversationHistory().getFirst().content());
        assertEquals("v2-test", request.promptVersion());
        assertFalse(request.allowedTools().isEmpty());
    }

    @Test
    void truncatesLongMarkdownAndClosesCodeFence() {
        AgentServiceProperties properties = new AgentServiceProperties();
        AgentRequestFactory factory = new AgentRequestFactory(properties);
        UserContextHolder.set(new CurrentUser(7, 0));
        String content = "# note\n\n```java\n" + "x".repeat(13000);

        var request = factory.create(note(content), List.of(), "question", 7);

        assertTrue(request.note().content().endsWith(AI_NOTE_TRUNCATED_SUFFIX));
        String truncated = request.note().content().substring(
                0, request.note().content().length() - AI_NOTE_TRUNCATED_SUFFIX.length());
        assertEquals(0, count(truncated, "```") % 2);
        assertTrue(request.note().content().length() < content.length());
    }

    @Test
    void clampsMemoryLimitToPythonProtocolMaximum() {
        AgentServiceProperties properties = new AgentServiceProperties();
        properties.setMemoryMessageLimit(99);
        assertEquals(12, properties.getMemoryMessageLimit());
    }

    private NoteDetailVO note(String content) {
        return new NoteDetailVO(3, "title", content, 4, "course", 7, "user", 0, null, null);
    }

    private int count(String text, String token) {
        int count = 0;
        for (int index = 0; (index = text.indexOf(token, index)) >= 0; index += token.length()) {
            count++;
        }
        return count;
    }
}

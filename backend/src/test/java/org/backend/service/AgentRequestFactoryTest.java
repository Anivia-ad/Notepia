package org.backend.service;

import org.backend.entity.CurrentUser;
import org.backend.config.AgentServiceProperties;
import org.backend.dto.AgentToolRequest;
import com.fasterxml.jackson.databind.ObjectMapper;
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
        AgentCapabilityService capabilities = capabilities();
        AgentRequestFactory factory = new AgentRequestFactory(capabilities);
        UserContextHolder.set(new CurrentUser(7, 1));

        List<AiChatMessageVO> history = new ArrayList<>();
        for (int index = 0; index < 12; index++) {
            history.add(new AiChatMessageVO(index, 9, "user", "message-" + index, "success", null));
        }

        var request = factory.create(note("# short note"), history, "question", 7, 9);

        assertEquals(9L, request.sessionId());
        assertEquals(1, request.user().role());
        assertEquals(10, request.conversationHistory().size());
        assertEquals("message-2", request.conversationHistory().getFirst().content());
        assertEquals(List.of("summarize", "quiz", "mindmap", "read_session_context"), request.allowedTools());
        assertEquals(1, request.toolCapabilities().size());
        capabilities.verifyAndConsume(new AgentToolRequest("v1", request.requestId().toString(), "call_1",
                "read_session_context", request.toolCapabilities().get("read_session_context"),
                new AgentToolRequest.Context(new AgentToolRequest.User(7, 1), new AgentToolRequest.Note(3),
                        new AgentToolRequest.Session(9L)), new AgentToolRequest.Arguments(10)));
        try {
            var json = new ObjectMapper().valueToTree(request);
            assertEquals(request.toolCapabilities().get("read_session_context"),
                    json.at("/toolCapabilities/read_session_context").textValue());
            assertFalse(json.toString().contains("test-capability-secret"));
        } catch (IllegalArgumentException exception) { throw new AssertionError(exception); }
    }

    @Test
    void truncatesLongMarkdownAndClosesCodeFence() {
        AgentRequestFactory factory = new AgentRequestFactory(capabilities());
        UserContextHolder.set(new CurrentUser(7, 0));
        String content = "# note\n\n```java\n" + "x".repeat(13000);

        var request = factory.create(note(content), List.of(), "question", 7, 9);

        assertTrue(request.note().content().endsWith(AI_NOTE_TRUNCATED_SUFFIX));
        String truncated = request.note().content().substring(
                0, request.note().content().length() - AI_NOTE_TRUNCATED_SUFFIX.length());
        assertEquals(0, count(truncated, "```") % 2);
        assertTrue(request.note().content().length() < content.length());
    }


    private NoteDetailVO note(String content) {
        return new NoteDetailVO(3, "title", content, 4, "course", 7, "user", 0, null, null);
    }

    private AgentCapabilityService capabilities() {
        AgentServiceProperties properties = new AgentServiceProperties();
        properties.setToolCapabilitySecret("test-capability-secret");
        return new AgentCapabilityService(properties);
    }

    private int count(String text, String token) {
        int count = 0;
        for (int index = 0; (index = text.indexOf(token, index)) >= 0; index += token.length()) {
            count++;
        }
        return count;
    }
}

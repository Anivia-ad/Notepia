package org.backend.service;

import lombok.extern.slf4j.Slf4j;
import org.backend.dto.AgentToolRequest;
import org.backend.dto.AgentToolResponse;
import org.backend.entity.User;
import org.backend.enums.AgentToolError;
import org.backend.exception.AgentToolException;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.backend.mapper.NoteMapper;
import org.backend.mapper.UserMapper;
import org.backend.vo.NoteDetailVO;
import org.springframework.stereotype.Service;

import java.util.Objects;

/**
 * Java is the only execution boundary for business data. The service never writes to the database.
 */
@Service
@Slf4j
public class AgentToolExecutionService {
    private final AgentCapabilityService capabilities;
    private final UserMapper users;
    private final NoteMapper notes;
    private final AiChatSessionMapper sessions;
    private final AiChatMessageMapper messages;

    public AgentToolExecutionService(AgentCapabilityService capabilities, UserMapper users, NoteMapper notes,
                                     AiChatSessionMapper sessions, AiChatMessageMapper messages) {
        this.capabilities = capabilities;
        this.users = users;
        this.notes = notes;
        this.sessions = sessions;
        this.messages = messages;
    }

    public AgentToolResponse execute(AgentToolRequest request) {
        capabilities.verifyAndConsume(request);
        String phase = "user";
        try {
            Integer userId = request.context().user().userId();
            Integer noteId = request.context().note().noteId();
            if (request.context().session().sessionId() > Integer.MAX_VALUE) forbidden();
            int sessionId = request.context().session().sessionId().intValue();
            User user = users.getUserById(userId);
            if (user == null || !Objects.equals(user.getRole(), request.context().user().role())) forbidden();
            phase = "note";
            NoteDetailVO note = notes.selectById(noteId);
            // Existing notes are publicly readable; conversation ownership is checked separately below.
            if (note == null) forbidden();
            phase = "session";
            if (sessions.selectByIdForUser(sessionId, noteId, userId) == null) forbidden();
            phase = "messages";
            var safeMessages = messages.selectRecentSuccessful(sessionId, Math.min(request.arguments().limit(), 10))
                    .stream().map(message -> new AgentToolResponse.Message(message.getRole(), message.getContent())).toList();
            phase = "result";
            AgentToolResponse result = AgentToolResponse.success(request, safeMessages);
            if (result.compactBytes().length > 8000) throw new AgentToolException(AgentToolError.TOOL_RESULT_TOO_LARGE);
            return result;
        } catch (AgentToolException error) {
            if (error.error() == AgentToolError.TOOL_EXECUTION_FAILED) {
                log.warn("Agent tool execution failed: requestId={}, phase={}, errorType={}",
                        request.requestId(), phase, error.getClass().getSimpleName());
            }
            throw error;
        } catch (RuntimeException error) {
            log.warn("Agent tool execution failed: requestId={}, phase={}, errorType={}",
                    request.requestId(), phase, error.getClass().getSimpleName());
            throw new AgentToolException(AgentToolError.TOOL_EXECUTION_FAILED);
        }
    }

    private static void forbidden() {
        throw new AgentToolException(AgentToolError.TOOL_FORBIDDEN);
    }
}

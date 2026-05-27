package org.backend.service;

import org.backend.dto.AiChatRequest;
import org.backend.vo.AiChatMessageVO;
import org.backend.vo.AiChatSessionVO;
import org.springframework.http.codec.ServerSentEvent;
import reactor.core.publisher.Flux;

import java.util.List;

public interface AiNoteService {
    AiChatSessionVO createSession(Integer noteId);

    List<AiChatSessionVO> listSessions(Integer noteId);

    List<AiChatMessageVO> listMessages(Integer noteId, Integer sessionId);

    void deleteSession(Integer noteId, Integer sessionId);

    Flux<ServerSentEvent<String>> chat(Integer noteId, Integer sessionId, AiChatRequest request);
}

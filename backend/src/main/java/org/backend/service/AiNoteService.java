package org.backend.service;

import org.backend.dto.AiChatRequest;
import org.backend.vo.AiChatMessageVO;
import org.backend.vo.AiChatSessionVO;
import org.backend.vo.MindmapResponse;
import org.springframework.http.codec.ServerSentEvent;
import reactor.core.publisher.Flux;

import java.util.List;

public interface AiNoteService {
    AiChatSessionVO createSession(Integer noteId);

    List<AiChatSessionVO> listSessions(Integer noteId);

    List<AiChatMessageVO> listMessages(Integer noteId, Integer sessionId);

    void deleteSession(Integer noteId, Integer sessionId);

    Flux<ServerSentEvent<String>> chat(Integer noteId, Integer sessionId, AiChatRequest request);

    /**
     * 基于当前笔记内容生成 Markmap.js 可渲染的层级 Markdown 大纲。
     * 思维导图为无状态生成，不依赖 AI 会话上下文，因此签名只有 noteId。
     */
    MindmapResponse generateMindmap(Integer noteId);
}

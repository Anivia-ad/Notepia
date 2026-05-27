package org.backend.controller;

import lombok.extern.slf4j.Slf4j;
import org.backend.dto.AiChatRequest;
import org.backend.entity.Result;
import org.backend.service.AiNoteService;
import org.backend.vo.AiChatMessageVO;
import org.backend.vo.AiChatSessionVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Flux;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api/user/note/{noteId}/ai")
public class UserNoteAiController {

    @Autowired
    private AiNoteService aiNoteService;

    @PostMapping("/sessions")
    public Result<AiChatSessionVO> createSession(@PathVariable Integer noteId) {
        log.info("创建AI笔记会话：noteId={}", noteId);
        return Result.success(aiNoteService.createSession(noteId));
    }

    @GetMapping("/sessions")
    public Result<List<AiChatSessionVO>> listSessions(@PathVariable Integer noteId) {
        log.info("查询AI笔记会话列表：noteId={}", noteId);
        return Result.success(aiNoteService.listSessions(noteId));
    }

    @GetMapping("/sessions/{sessionId}/messages")
    public Result<List<AiChatMessageVO>> listMessages(@PathVariable Integer noteId,
                                                      @PathVariable Integer sessionId) {
        log.info("查询AI笔记会话消息：noteId={}, sessionId={}", noteId, sessionId);
        return Result.success(aiNoteService.listMessages(noteId, sessionId));
    }

    @DeleteMapping("/sessions/{sessionId}")
    public Result<Void> deleteSession(@PathVariable Integer noteId,
                                      @PathVariable Integer sessionId) {
        log.info("删除AI笔记会话：noteId={}, sessionId={}", noteId, sessionId);
        aiNoteService.deleteSession(noteId, sessionId);
        return Result.success();
    }

    @PostMapping(value = "/sessions/{sessionId}/chat", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<String>> chat(@PathVariable Integer noteId,
                                              @PathVariable Integer sessionId,
                                              @RequestBody(required = false) AiChatRequest request) {
        log.info("AI笔记会话提问：noteId={}, sessionId={}", noteId, sessionId);
        return aiNoteService.chat(noteId, sessionId, request);
    }
}

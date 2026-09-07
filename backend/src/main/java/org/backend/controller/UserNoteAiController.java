package org.backend.controller;

import static org.backend.constant.MessageConstant.*;

import jakarta.validation.constraints.Positive;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.AiChatRequest;
import org.backend.entity.Result;
import org.backend.service.AiNoteService;
import org.backend.vo.AiChatMessageVO;
import org.backend.vo.AiChatSessionVO;
import org.backend.vo.MindmapResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import reactor.core.publisher.Flux;

import java.util.List;

@Slf4j
@Validated
@RestController
@RequestMapping("/api/user/note/{noteId}/ai")
public class UserNoteAiController {

    @Autowired
    private AiNoteService aiNoteService;

    @PostMapping("/sessions")
    public Result<AiChatSessionVO> createSession(@PathVariable @Positive(message = NOTE_ID_INVALID) Integer noteId) {
        log.info("创建AI笔记会话：noteId={}", noteId);
        return Result.success(aiNoteService.createSession(noteId));
    }

    @GetMapping("/sessions")
    public Result<List<AiChatSessionVO>> listSessions(@PathVariable @Positive(message = NOTE_ID_INVALID) Integer noteId) {
        log.info("查询AI笔记会话列表：noteId={}", noteId);
        return Result.success(aiNoteService.listSessions(noteId));
    }

    @GetMapping("/sessions/{sessionId}/messages")
    public Result<List<AiChatMessageVO>> listMessages(
            @PathVariable @Positive(message = NOTE_ID_INVALID) Integer noteId,
            @PathVariable @Positive(message = AI_SESSION_ID_INVALID) Integer sessionId) {
        log.info("查询AI笔记会话消息：noteId={}, sessionId={}", noteId, sessionId);
        return Result.success(aiNoteService.listMessages(noteId, sessionId));
    }

    @DeleteMapping("/sessions/{sessionId}")
    public Result<Void> deleteSession(@PathVariable @Positive(message = NOTE_ID_INVALID) Integer noteId,
                                      @PathVariable @Positive(message = AI_SESSION_ID_INVALID) Integer sessionId) {
        log.info("删除AI笔记会话：noteId={}, sessionId={}", noteId, sessionId);
        aiNoteService.deleteSession(noteId, sessionId);
        return Result.success();
    }

    @PostMapping(value = "/sessions/{sessionId}/chat", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<String>> chat(@PathVariable @Positive(message = NOTE_ID_INVALID) Integer noteId,
                                              @PathVariable @Positive(message = AI_SESSION_ID_INVALID) Integer sessionId,
                                              @RequestBody(required = false) AiChatRequest request) {
        log.info("AI笔记会话提问：noteId={}, sessionId={}", noteId, sessionId);
        return aiNoteService.chat(noteId, sessionId, request);
    }

    @PostMapping("/mindmap")
    public Result<MindmapResponse> generateMindmap(@PathVariable @Positive(message = NOTE_ID_INVALID) Integer noteId) {
        log.info("生成笔记思维导图：noteId={}", noteId);
        return Result.success(aiNoteService.generateMindmap(noteId));
    }
}

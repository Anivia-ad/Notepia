package org.backend.service.impl;

import cn.hutool.core.util.ObjectUtil;
import cn.hutool.core.util.StrUtil;
import cn.hutool.json.JSONUtil;
import lombok.extern.slf4j.Slf4j;
import org.backend.config.AgentServiceProperties;
import org.backend.dto.AgentRunRequest;
import org.backend.dto.AiChatRequest;
import org.backend.entity.AiChatMessage;
import org.backend.entity.AiChatSession;
import org.backend.exception.AgentToolException;
import org.backend.exception.BusinessException;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.backend.mapper.NoteMapper;
import org.backend.service.*;
import org.backend.utils.MarkdownPromptTruncator;
import org.backend.utils.UserContextHolder;
import org.backend.vo.*;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

import static org.backend.constant.MessageConstant.*;

@Slf4j
@Service
public class AiNoteServiceImpl implements AiNoteService {
    private static final String ROLE_USER = "user";
    private static final String ROLE_ASSISTANT = "assistant";
    private static final String STATUS_SUCCESS = SUCCESS;
    private static final String STATUS_FAILED = "failed";
    private static final String DEFAULT_SESSION_TITLE = AI_DEFAULT_SESSION_TITLE;
    private static final String MODEL_ERROR_MESSAGE = AI_SERVICE_FAILED;

    private static final String SYSTEM_PROMPT = """
            你是校园 Markdown 笔记学习助手。
            只能依据当前笔记内容和同一会话内的追问上下文回答。
            如果当前笔记内容不足以支撑回答，可以扩展回答，但是尽量与笔记内容相联系”。
            不要把能力扩展成开放域聊天。
            回答应简洁、准确，并优先使用中文。
            """;

    @Autowired
    private AiChatSessionMapper aiChatSessionMapper;

    @Autowired
    private AiChatMessageMapper aiChatMessageMapper;

    @Autowired
    private NoteMapper noteMapper;

    @Autowired(required = false)
    private AgentClient agentClient;

    @Autowired(required = false)
    private AgentRequestFactory agentRequestFactory;

    @Autowired(required = false)
    private AgentServiceProperties agentProperties;

    @Autowired
    private AiChatPersistenceService aiChatPersistenceService;

    @Autowired
    private ContentComplianceService contentComplianceService;

    private final ChatClient chatClient;
    private final AiMindmapService aiMindmapService;

    public AiNoteServiceImpl(ChatClient.Builder chatClientBuilder, AiMindmapService aiMindmapService) {
        this.chatClient = chatClientBuilder.build();
        this.aiMindmapService = aiMindmapService;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public AiChatSessionVO createSession(Integer noteId) {
        Integer userId = requireCurrentUserId();
        NoteDetailVO note = requireNote(noteId);
        LocalDateTime now = LocalDateTime.now();

        AiChatSession session = AiChatSession.builder()
                .userId(userId)
                .noteId(note.getId())
                .title(DEFAULT_SESSION_TITLE)
                .messageCount(0)
                .lastMessageAt(null)
                .createTime(now)
                .updateTime(now)
                .build();

        int affectedRows = aiChatSessionMapper.insert(session);
        if (affectedRows == 0 || session.getId() == null) {
            throw new BusinessException(AI_SESSION_CREATE_FAILED);
        }

        return new AiChatSessionVO(
                session.getId(),
                session.getNoteId(),
                session.getTitle(),
                session.getMessageCount(),
                session.getLastMessageAt(),
                session.getCreateTime(),
                session.getUpdateTime()
        );
    }

    @Override
    public List<AiChatSessionVO> listSessions(Integer noteId) {
        Integer userId = requireCurrentUserId();
        requireNote(noteId);
        return aiChatSessionMapper.listByNoteAndUser(noteId, userId);
    }

    @Override
    public List<AiChatMessageVO> listMessages(Integer noteId, Integer sessionId) {
        AiChatSession session = requireSession(noteId, sessionId);
        return aiChatMessageMapper.selectBySessionId(session.getId());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void deleteSession(Integer noteId, Integer sessionId) {
        Integer userId = requireCurrentUserId();
        validatePositiveId(noteId, NOTE_NOT_FOUND);
        validatePositiveId(sessionId, AI_SESSION_NOT_FOUND);

        int affectedRows = aiChatSessionMapper.deleteByIdForUserAndNote(sessionId, noteId, userId);
        if (affectedRows == 0) {
            throw new BusinessException(AI_SESSION_NOT_FOUND);
        }
    }

    @Override
    public Flux<ServerSentEvent<String>> chat(Integer noteId, Integer sessionId, AiChatRequest request) {
        return Flux.defer(() -> doChat(noteId, sessionId, request))
                .onErrorResume(BusinessException.class, ex -> Flux.just(errorEvent(ex.getMessage())));
    }

    @Override
    public MindmapResponse generateMindmap(Integer noteId) {
        return aiMindmapService.generateMindmap(noteId);
    }

    private Flux<ServerSentEvent<String>> doChat(Integer noteId, Integer sessionId, AiChatRequest request) {
        AiChatSession session = requireSession(noteId, sessionId);
        NoteDetailVO note = requireNote(noteId);
        String validationMessage = validateQuestion(request);
        if (StrUtil.isNotBlank(validationMessage)) {
            return Flux.just(errorEvent(validationMessage));
        }
        String question = StrUtil.trim(request.getQuestion());
        Objects.requireNonNull(contentComplianceService, "ContentComplianceService must not be null")
                .validate(question);

        List<AiChatMessageVO> memoryMessages =
                aiChatMessageMapper.selectRecentSuccessful(session.getId(), 10);

        AiChatMessage userMessage = saveMessage(
                session.getId(),
                ROLE_USER,
                question,
                STATUS_SUCCESS,
                LocalDateTime.now()
        );
        updateSessionAfterMessage(session, buildTitleIfNeeded(session, question), userMessage.getCreateTime());
        String prompt = buildUserPrompt(note, memoryMessages, question);
        StringBuilder assistantAnswer = new StringBuilder();
        boolean useAgent = agentProperties != null && agentProperties.isEnabled()
                && agentClient != null && agentRequestFactory != null;
        if (useAgent) {
            return streamWithAgent(note, session, memoryMessages, question, assistantAnswer, prompt);
        }
        return streamWithSpringAi(session.getId(), prompt, assistantAnswer);
    }

    private Flux<ServerSentEvent<String>> streamWithAgent(NoteDetailVO note,
                                                          AiChatSession session,
                                                          List<AiChatMessageVO> memoryMessages,
                                                          String question,
                                                          StringBuilder assistantAnswer,
                                                          String fallbackPrompt) {
        AgentRunRequest request;
        try {
            request = agentRequestFactory.create(
                    note, memoryMessages, question, requireCurrentUserId(), session.getId());
        } catch (AgentToolException error) {
            log.warn("AI agent request preparation failed: sessionId={}, code={}",
                    session.getId(), error.error().name());
            return Flux.just(saveAssistantFailedEvent(session.getId(), MODEL_ERROR_MESSAGE));
        }

        AgentStreamTracker tracker = new AgentStreamTracker();
        log.info("AI agent request started: requestId={}, sessionId={}, noteId={}, promptVersion={}",
                request.requestId(), session.getId(), note.getId(), request.promptVersion());

        return agentClient.stream(request)
                .concatMap(event -> handleAgentEvent(event, session.getId(), assistantAnswer, tracker))
                .onErrorResume(error -> handleAgentStreamError(
                        error, request, session.getId(), assistantAnswer, fallbackPrompt, tracker));
    }

    private Flux<ServerSentEvent<String>> handleAgentEvent(AgentEvent event,
                                                           Integer sessionId,
                                                           StringBuilder assistantAnswer,
                                                           AgentStreamTracker tracker) {
        if (tracker.isTerminalEmitted()) {
            return Flux.empty();
        }
        if (event.type() == AgentEvent.Type.CHUNK) {
            String chunk = event.data() == null ? "" : event.data();
            tracker.markChunkReceived(chunk);
            assistantAnswer.append(chunk);
            return Flux.just(chunkEvent(chunk));
        }
        if (event.type() == AgentEvent.Type.ERROR) {
            String errorMessage = event.data() == null ? MODEL_ERROR_MESSAGE : event.data();
            return Flux.error(new AgentClientException(
                    AgentClientException.Category.PROVIDER, errorMessage));
        }
        return handleAgentDoneEvent(sessionId, assistantAnswer, tracker);
    }

    private Flux<ServerSentEvent<String>> handleAgentDoneEvent(Integer sessionId,
                                                               StringBuilder assistantAnswer,
                                                               AgentStreamTracker tracker) {
        tracker.markDonePending();
        ServerSentEvent<String> terminalEvent = assistantAnswer.toString().isBlank()
                ? saveAssistantFailedEvent(sessionId, AI_EMPTY_RESPONSE)
                : saveAssistantDoneEvent(sessionId, assistantAnswer);
        tracker.markTerminalEmitted();
        return Flux.just(terminalEvent);
    }

    private Flux<ServerSentEvent<String>> handleAgentStreamError(Throwable error,
                                                                 AgentRunRequest request,
                                                                 Integer sessionId,
                                                                 StringBuilder assistantAnswer,
                                                                 String fallbackPrompt,
                                                                 AgentStreamTracker tracker) {
        if (tracker.isTerminalEmitted()) {
            return Flux.empty();
        }
        if (tracker.tryClaimFallback(isFallbackEligible(error), agentProperties.isFallbackEnabled())) {
            log.warn("AI agent fallback to Spring AI: requestId={}, sessionId={}, reason={}",
                    request.requestId(), sessionId, safeError(error));
            assistantAnswer.setLength(0);
            return streamWithSpringAi(sessionId, fallbackPrompt, assistantAnswer);
        }
        return Flux.just(saveAssistantFailedEvent(sessionId, MODEL_ERROR_MESSAGE));
    }

    private boolean isFallbackEligible(Throwable error) {
        if (!(error instanceof AgentClientException ace)) {
            return true;
        }
        return ace.getCategory() == AgentClientException.Category.INFRASTRUCTURE
                || ace.getCategory() == AgentClientException.Category.PROVIDER;
    }

    private enum AgentStreamState {
        RUNNING, AGENT_DONE_PENDING, TERMINAL_EMITTED
    }

    private static final class AgentStreamTracker {
        private final AtomicBoolean locked = new AtomicBoolean(false);
        private final AtomicBoolean fallbackUsed = new AtomicBoolean(false);
        private final AtomicReference<AgentStreamState> state =
                new AtomicReference<>(AgentStreamState.RUNNING);

        private boolean isTerminalEmitted() {
            return state.get() == AgentStreamState.TERMINAL_EMITTED;
        }

        private void markChunkReceived(String chunk) {
            if (!chunk.trim().isEmpty()) {
                locked.set(true);
            }
        }

        private void markDonePending() {
            state.set(AgentStreamState.AGENT_DONE_PENDING);
        }

        private void markTerminalEmitted() {
            state.set(AgentStreamState.TERMINAL_EMITTED);
        }

        private boolean tryClaimFallback(boolean fallbackAllowedByError, boolean fallbackEnabled) {
            return state.get() == AgentStreamState.RUNNING
                    && !locked.get()
                    && fallbackAllowedByError
                    && fallbackEnabled
                    && fallbackUsed.compareAndSet(false, true);
        }
    }

    private Flux<ServerSentEvent<String>> streamWithSpringAi(Integer sessionId,
                                                             String prompt,
                                                             StringBuilder assistantAnswer) {
        return chatClient.prompt()
                .system(SYSTEM_PROMPT)
                .user(prompt)
                .stream()
                .content()
                .map(chunk -> {
                    if (chunk != null) assistantAnswer.append(chunk);
                    return chunkEvent(chunk == null ? "" : chunk);
                })
                .concatWith(Mono.fromSupplier(() -> saveAssistantDoneEvent(sessionId, assistantAnswer)))
                .onErrorResume(ex -> Flux.just(saveAssistantFailedEvent(sessionId, MODEL_ERROR_MESSAGE)));
    }

    private String safeError(Throwable error) {
        if (error instanceof AgentClientException ace) return ace.getCategory().name();
        return error == null ? "unknown" : error.getClass().getSimpleName();
    }

    private ServerSentEvent<String> saveAssistantDoneEvent(Integer sessionId, StringBuilder assistantAnswer) {
        String answer = assistantAnswer.toString();
        if (StrUtil.isBlank(answer)) {
            return saveAssistantFailedEvent(sessionId, AI_EMPTY_RESPONSE);
        }

        try {
            Objects.requireNonNull(contentComplianceService, "ContentComplianceService must not be null")
                    .validate(answer);
        } catch (BusinessException ex) {
            log.warn("AI assistant final answer blocked by content compliance: sessionId={}", sessionId);
            return saveAssistantFailedEvent(sessionId, ex.getMessage());
        } catch (RuntimeException ex) {
            log.warn("AI assistant final answer compliance check failed unexpectedly: sessionId={}, errorType={}",
                    sessionId, ex.getClass().getSimpleName());
            return saveAssistantFailedEvent(sessionId, MODEL_ERROR_MESSAGE);
        }

        AiChatMessage assistantMessage = aiChatPersistenceService.saveSuccessfulAssistantMessage(sessionId, answer);

        return sseEvent("done", new AiChatDoneEvent(assistantMessage.getId()));
    }

    private ServerSentEvent<String> saveAssistantFailedEvent(Integer sessionId, String message) {
        try {
            AiChatMessage assistantMessage =
                    saveMessage(sessionId, ROLE_ASSISTANT, message, STATUS_FAILED, LocalDateTime.now());
            aiChatSessionMapper.updateAfterMessage(
                    sessionId,
                    null,
                    assistantMessage.getCreateTime(),
                    LocalDateTime.now()
            );
        } catch (Exception ignored) {
            // 流式错误事件仍应返回给前端，避免落库失败掩盖模型调用失败。
        }

        return errorEvent(message);
    }

    private AiChatMessage saveMessage(Integer sessionId,
                                      String role,
                                      String content,
                                      String status,
                                      LocalDateTime now) {
        AiChatMessage message = AiChatMessage.builder()
                .sessionId(sessionId)
                .role(role)
                .content(content)
                .status(status)
                .createTime(now)
                .build();

        int affectedRows = aiChatMessageMapper.insert(message);
        if (affectedRows == 0 || message.getId() == null) {
            throw new BusinessException(AI_MESSAGE_SAVE_FAILED);
        }

        return message;
    }

    private void updateSessionAfterMessage(AiChatSession session, String title, LocalDateTime messageTime) {
        int affectedRows = aiChatSessionMapper.updateAfterMessage(
                session.getId(),
                title,
                messageTime,
                LocalDateTime.now()
        );

        if (affectedRows == 0) {
            throw new BusinessException(AI_SESSION_UPDATE_FAILED);
        }
    }

    private String buildTitleIfNeeded(AiChatSession session, String question) {
        if (!DEFAULT_SESSION_TITLE.equals(session.getTitle())) {
            return null;
        }

        return StrUtil.maxLength(question, 30);
    }

    private String buildUserPrompt(NoteDetailVO note, List<AiChatMessageVO> memoryMessages, String question) {
        return """
                当前笔记：
                标题：%s
                课程：%s
                
                Markdown 正文：
                %s
                
                同一会话最近上下文：
                %s
                
                用户本轮问题：
                %s
                """.formatted(
                note.getTitle(),
                note.getCourseName(),
                MarkdownPromptTruncator.truncateIfNeeded(note.getContent()),
                formatMemoryMessages(memoryMessages),
                question
        );
    }

    private String formatMemoryMessages(List<AiChatMessageVO> memoryMessages) {
        if (memoryMessages == null || memoryMessages.isEmpty()) {
            return "无";
        }

        StringBuilder builder = new StringBuilder();
        for (AiChatMessageVO message : memoryMessages) {
            builder.append(message.getRole())
                    .append(": ")
                    .append(message.getContent())
                    .append("\n");
        }

        return builder.toString().trim();
    }

    private String validateQuestion(AiChatRequest request) {
        if (ObjectUtil.isNull(request) || StrUtil.isBlank(request.getQuestion())) {
            return QUESTION_REQUIRED;
        }

        if (StrUtil.trim(request.getQuestion()).length() > 1000) {
            return QUESTION_MAX_1000;
        }

        return "";
    }

    private AiChatSession requireSession(Integer noteId, Integer sessionId) {
        Integer userId = requireCurrentUserId();
        validatePositiveId(noteId, NOTE_NOT_FOUND);
        validatePositiveId(sessionId, AI_SESSION_NOT_FOUND);

        AiChatSession session = aiChatSessionMapper.selectByIdForUser(sessionId, noteId, userId);
        if (ObjectUtil.isNull(session)) {
            throw new BusinessException(AI_SESSION_NOT_FOUND);
        }

        return session;
    }

    private NoteDetailVO requireNote(Integer noteId) {
        validatePositiveId(noteId, NOTE_NOT_FOUND);
        NoteDetailVO note = noteMapper.selectById(noteId);
        if (ObjectUtil.isNull(note)) {
            throw new BusinessException(NOTE_NOT_FOUND);
        }

        if (StrUtil.isBlank(note.getContent())) {
            throw new BusinessException(AI_NOTE_EMPTY);
        }

        return note;
    }

    private Integer requireCurrentUserId() {
        Integer userId = UserContextHolder.getUserId();
        if (ObjectUtil.isNull(userId)) {
            throw new BusinessException(USER_NOT_LOGIN);
        }

        return userId;
    }

    private void validatePositiveId(Integer id, String message) {
        if (ObjectUtil.isNull(id) || id < 1) {
            throw new BusinessException(message);
        }
    }

    private ServerSentEvent<String> chunkEvent(String chunk) {
        return sseEvent("chunk", chunk);
    }

    private ServerSentEvent<String> errorEvent(String message) {
        return sseEvent("error", message);
    }

    private ServerSentEvent<String> sseEvent(String eventName, Object payload) {
        return ServerSentEvent.<String>builder()
                .event(eventName)
                .data(toJson(payload))
                .build();
    }

    private String toJson(Object value) {
        return JSONUtil.toJsonStr(value);
    }

}

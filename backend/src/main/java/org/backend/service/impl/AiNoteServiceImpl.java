package org.backend.service.impl;

import cn.hutool.core.util.ObjectUtil;
import cn.hutool.core.util.StrUtil;
import cn.hutool.json.JSONUtil;
import org.backend.dto.AiChatRequest;
import org.backend.entity.AiChatMessage;
import org.backend.entity.AiChatSession;
import org.backend.exception.BusinessException;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.backend.mapper.NoteMapper;
import org.backend.service.AiNoteService;
import org.backend.utils.UserContextHolder;
import org.backend.vo.AiChatDoneEvent;
import org.backend.vo.AiChatMessageVO;
import org.backend.vo.AiChatSessionVO;
import org.backend.vo.NoteDetailVO;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class AiNoteServiceImpl implements AiNoteService {
    private static final int MEMORY_MESSAGE_LIMIT = 12;
    private static final String ROLE_USER = "user";
    private static final String ROLE_ASSISTANT = "assistant";
    private static final String STATUS_SUCCESS = "success";
    private static final String STATUS_FAILED = "failed";
    private static final String DEFAULT_SESSION_TITLE = "新对话";
    private static final String MODEL_ERROR_MESSAGE = "AI服务调用失败，请稍后重试";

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

    private final ChatClient chatClient;

    public AiNoteServiceImpl(ChatClient.Builder chatClientBuilder) {
        this.chatClient = chatClientBuilder.build();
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
            throw new BusinessException("创建AI会话失败");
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
        validatePositiveId(noteId, "笔记不存在");
        validatePositiveId(sessionId, "AI会话不存在");

        int affectedRows = aiChatSessionMapper.deleteByIdForUserAndNote(sessionId, noteId, userId);
        if (affectedRows == 0) {
            throw new BusinessException("AI会话不存在");
        }
    }

    @Override
    public Flux<ServerSentEvent<String>> chat(Integer noteId, Integer sessionId, AiChatRequest request) {
        return Flux.defer(() -> doChat(noteId, sessionId, request))
                .onErrorResume(BusinessException.class, ex -> Flux.just(errorEvent(ex.getMessage())));
    }

    private Flux<ServerSentEvent<String>> doChat(Integer noteId, Integer sessionId, AiChatRequest request) {
        AiChatSession session = requireSession(noteId, sessionId);
        NoteDetailVO note = requireNote(noteId);
        String validationMessage = validateQuestion(request);
        if (StrUtil.isNotBlank(validationMessage)) {
            return Flux.just(errorEvent(validationMessage));
        }

        String question = StrUtil.trim(request.getQuestion());
        List<AiChatMessageVO> memoryMessages =
                aiChatMessageMapper.selectRecentSuccessful(session.getId(), MEMORY_MESSAGE_LIMIT);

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

        return chatClient.prompt()
                .system(SYSTEM_PROMPT)
                .user(prompt)
                .stream()
                .content()
                .map(chunk -> {
                    assistantAnswer.append(chunk);
                    return chunkEvent(chunk);
                })
                .concatWith(Mono.fromSupplier(() -> saveAssistantDoneEvent(session.getId(), assistantAnswer)))
                .onErrorResume(ex -> Flux.just(saveAssistantFailedEvent(session.getId(), MODEL_ERROR_MESSAGE)));
    }

    private ServerSentEvent<String> saveAssistantDoneEvent(Integer sessionId, StringBuilder assistantAnswer) {
        String answer = assistantAnswer.toString();
        if (StrUtil.isBlank(answer)) {
            return saveAssistantFailedEvent(sessionId, "AI服务未返回有效内容");
        }

        AiChatMessage assistantMessage =
                saveMessage(sessionId, ROLE_ASSISTANT, answer, STATUS_SUCCESS, LocalDateTime.now());
        aiChatSessionMapper.updateAfterMessage(
                sessionId,
                null,
                assistantMessage.getCreateTime(),
                LocalDateTime.now()
        );

        return ServerSentEvent.<String>builder()
                .event("done")
                .data(toJson(new AiChatDoneEvent(assistantMessage.getId())))
                .build();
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
            throw new BusinessException("保存AI消息失败");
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
            throw new BusinessException("更新AI会话失败");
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
                note.getContent(),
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
            return "问题不能为空";
        }

        if (StrUtil.trim(request.getQuestion()).length() > 1000) {
            return "问题不能超过1000个字符";
        }

        return "";
    }

    private AiChatSession requireSession(Integer noteId, Integer sessionId) {
        Integer userId = requireCurrentUserId();
        validatePositiveId(noteId, "笔记不存在");
        validatePositiveId(sessionId, "AI会话不存在");

        AiChatSession session = aiChatSessionMapper.selectByIdForUser(sessionId, noteId, userId);
        if (ObjectUtil.isNull(session)) {
            throw new BusinessException("AI会话不存在");
        }

        return session;
    }

    private NoteDetailVO requireNote(Integer noteId) {
        validatePositiveId(noteId, "笔记不存在");
        NoteDetailVO note = noteMapper.selectById(noteId);
        if (ObjectUtil.isNull(note)) {
            throw new BusinessException("笔记不存在");
        }

        if (StrUtil.isBlank(note.getContent())) {
            throw new BusinessException("当前笔记内容为空，无法使用AI学习助手");
        }

        return note;
    }

    private Integer requireCurrentUserId() {
        Integer userId = UserContextHolder.getUserId();
        if (ObjectUtil.isNull(userId)) {
            throw new BusinessException("未登录");
        }

        return userId;
    }

    private void validatePositiveId(Integer id, String message) {
        if (ObjectUtil.isNull(id) || id < 1) {
            throw new BusinessException(message);
        }
    }

    private ServerSentEvent<String> chunkEvent(String chunk) {
        return ServerSentEvent.<String>builder()
                .event("chunk")
                .data(toJson(chunk))
                .build();
    }

    private ServerSentEvent<String> errorEvent(String message) {
        return ServerSentEvent.<String>builder()
                .event("error")
                .data(toJson(message))
                .build();
    }

    private String toJson(Object value) {
        return JSONUtil.toJsonStr(value);
    }
}

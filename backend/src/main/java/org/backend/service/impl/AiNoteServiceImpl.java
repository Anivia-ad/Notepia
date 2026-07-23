package org.backend.service.impl;

import static org.backend.constant.MessageConstant.*;

import cn.hutool.core.util.ObjectUtil;
import cn.hutool.core.util.StrUtil;
import cn.hutool.json.JSONUtil;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.AiChatRequest;
import org.backend.entity.AiChatMessage;
import org.backend.entity.AiChatSession;
import org.backend.exception.BusinessException;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.backend.mapper.NoteMapper;
import org.backend.service.AiNoteService;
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

@Slf4j
@Service
public class AiNoteServiceImpl implements AiNoteService {
    private static final int MEMORY_MESSAGE_LIMIT = 12;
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

    private static final String MINDMAP_SYSTEM_PROMPT = """
            你是 Markdown 笔记结构化助手，专门把笔记内容转换为 Markmap.js 可直接渲染的层级 Markdown 大纲。
            严格遵守以下输出契约：
            1. 只输出层级 Markdown 大纲，不要解释、不要前后缀、不要代码块包裹（不要使用 `` 包围）。
            2. 第一行必须是「# 」开头的根节点，使用笔记主题作为根标题。
            3. 二级及以下节点使用「## 」「### 」等标准标题层级，最多 4 层。
            4. 不允许编造笔记中不存在的信息；如果某段内容不足以拆分，则保留为单一节点。
            5. 不要输出表格、HTML、图片或链接，纯标题层级即可。
            """;

    private static final String MINDMAP_USER_PROMPT_TEMPLATE = """
            请基于下面的笔记内容生成思维导图大纲。
            
            笔记标题：%s
            所属课程：%s
            
            笔记 Markdown 正文：
            %s
            """;

    private static final int MIN_MINDMAP_LENGTH = 4;
    private static final String MINDMAP_FAILED_MESSAGE = AI_MINDMAP_FAILED;
    private static final String MINDMAP_EMPTY_MESSAGE = AI_MINDMAP_EMPTY;

    // 思维导图 prompt 上下文截断：超过 soft limit 触发结构感知截断；hard limit 给 20% 缓冲。
    private static final int MINDMAP_NOTE_CONTENT_SOFT_LIMIT = 10000;
    private static final int MINDMAP_NOTE_CONTENT_HARD_LIMIT = 12000;
    private static final int MINDMAP_TRUNCATION_LOOKBACK = 1500;
    private static final String MINDMAP_TRUNCATION_NOTICE =
            AI_NOTE_TRUNCATED_SUFFIX;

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
        requireCurrentUserId();
        NoteDetailVO note = requireNote(noteId);

        String content = note.getContent() == null ? "" : note.getContent();
        String suffix = "";
        if (content.length() > MINDMAP_NOTE_CONTENT_SOFT_LIMIT) {
            content = truncateMarkdownForPrompt(content);
            suffix = MINDMAP_TRUNCATION_NOTICE;
        }

        String userPrompt = MINDMAP_USER_PROMPT_TEMPLATE.formatted(
                note.getTitle(),
                note.getCourseName(),
                content
        ) + suffix;

        String rawOutput;

        try {
            rawOutput = chatClient.prompt()
                    .system(MINDMAP_SYSTEM_PROMPT)
                    .user(userPrompt)
                    .call()
                    .content();
        } catch (Exception e) {
            log.warn("生成思维导图失败：noteId={}", noteId, e);
            throw new BusinessException(MINDMAP_FAILED_MESSAGE, e);
        }

        String sanitized = sanitizeMindmapMarkdown(rawOutput);
        if (StrUtil.isBlank(sanitized) || sanitized.length() < MIN_MINDMAP_LENGTH) {
            throw new BusinessException(MINDMAP_EMPTY_MESSAGE);
        }

        // 首行不是「# 」开头时，补一个根节点，避免 Markmap 渲染空白
        if (!sanitized.startsWith("# ")) {
            sanitized = AI_MINDMAP_ROOT_TITLE + sanitized;
        }

        return new MindmapResponse(sanitized);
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
            return saveAssistantFailedEvent(sessionId, AI_EMPTY_RESPONSE);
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

    /**
     * Markdown 结构感知截断：先按 hard limit 兜底，再向前找最近的段落 / 行边界，
     * 最后补一道闭合 ``` 护栏，避免把模型 prompt 卡在未闭合的代码块里。
     */
    private String truncateMarkdownForPrompt(String content) {
        int hardCut = Math.min(content.length(), MINDMAP_NOTE_CONTENT_HARD_LIMIT);
        String capped = content.substring(0, hardCut);
        int searchStart = Math.max(0, hardCut - MINDMAP_TRUNCATION_LOOKBACK);

        // 1. 优先在 lookback 窗口里找最后一个空行（段落边界）
        int paragraphBreak = capped.lastIndexOf("\n\n", hardCut);
        int cutAt = paragraphBreak >= searchStart ? paragraphBreak : -1;

        // 2. 找不到段落边界则退到最后一个换行
        if (cutAt < 0) {
            int lineBreak = capped.lastIndexOf('\n', hardCut);
            cutAt = lineBreak >= searchStart ? lineBreak : hardCut;
        }

        String truncated = capped.substring(0, cutAt);

        // 3. 围栏对称性兜底：如果 ``` 数量为奇数，补一个闭合
        if (countOccurrences(truncated, "```") % 2 != 0) {
            truncated = truncated + "\n```";
        }

        return truncated;
    }

    private int countOccurrences(String haystack, String needle) {
        int count = 0;
        int idx = 0;
        while ((idx = haystack.indexOf(needle, idx)) != -1) {
            count++;
            idx += needle.length();
        }
        return count;
    }

    /**
     * 收紧模型输出：剥掉 ``` 围栏、首尾空白；
     * 不在此处补根节点，调用方先做空检查再决定是否前置根。
     */
    private String sanitizeMindmapMarkdown(String raw) {
        if (StrUtil.isBlank(raw)) {
            return "";
        }

        String trimmed = raw.trim();

        // 1. 剥掉 ```markdown ... ``` / ``` ... ``` 围栏
        if (trimmed.startsWith("```")) {
            int firstNewline = trimmed.indexOf('\n');
            if (firstNewline > 0) {
                // 多行围栏：跳过首行的 ```lang
                trimmed = trimmed.substring(firstNewline + 1);
            } else {
                // 单行围栏：直接剥掉前 3 个反引号
                trimmed = trimmed.substring(3);
            }
            if (trimmed.endsWith("```")) {
                trimmed = trimmed.substring(0, trimmed.length() - 3);
            }
            trimmed = trimmed.trim();
        }

        return trimmed;
    }
}

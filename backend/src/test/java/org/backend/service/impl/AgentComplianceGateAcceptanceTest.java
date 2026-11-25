package org.backend.service.impl;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.backend.config.AgentServiceProperties;
import org.backend.constant.MessageConstant;
import org.backend.dto.AiChatRequest;
import org.backend.entity.AiChatMessage;
import org.backend.entity.AiChatSession;
import org.backend.entity.CurrentUser;
import org.backend.exception.BusinessException;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.backend.mapper.NoteMapper;
import org.backend.service.AgentCapabilityService;
import org.backend.service.AgentClient;
import org.backend.service.AgentEvent;
import org.backend.service.AgentRequestFactory;
import org.backend.service.AiMindmapService;
import org.backend.service.ContentComplianceService;
import org.backend.utils.UserContextHolder;
import org.backend.vo.NoteDetailVO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.test.util.ReflectionTestUtils;
import reactor.core.publisher.Flux;

import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Acceptance tests for Story 9.3-C:
 * 合规闸门 (Compliance Gate for user question before Agent call & non-streaming final answer before persistence).
 */
class AgentComplianceGateAcceptanceTest {

    private final ChatClient.Builder chatClientBuilder = mock(ChatClient.Builder.class);
    private final ChatClient chatClient = mock(ChatClient.class, RETURNS_DEEP_STUBS);
    private final AiMindmapService mindmapService = mock(AiMindmapService.class);
    private final AiChatSessionMapper sessionMapper = mock(AiChatSessionMapper.class);
    private final AiChatMessageMapper messageMapper = mock(AiChatMessageMapper.class);
    private final NoteMapper noteMapper = mock(NoteMapper.class);
    private final AgentClient agentClient = mock(AgentClient.class);
    private final ContentComplianceService complianceService = mock(ContentComplianceService.class);
    private final AgentServiceProperties properties = new AgentServiceProperties();
    private final AgentRequestFactory requestFactory = new AgentRequestFactory(new AgentCapabilityService(properties));
    private AiNoteServiceImpl service;

    @BeforeEach
    void setUp() {
        when(chatClientBuilder.build()).thenReturn(chatClient);
        service = new AiNoteServiceImpl(chatClientBuilder, mindmapService);
        ReflectionTestUtils.setField(service, "aiChatSessionMapper", sessionMapper);
        ReflectionTestUtils.setField(service, "aiChatMessageMapper", messageMapper);
        ReflectionTestUtils.setField(service, "noteMapper", noteMapper);
        ReflectionTestUtils.setField(service, "agentClient", agentClient);
        ReflectionTestUtils.setField(service, "agentRequestFactory", requestFactory);
        ReflectionTestUtils.setField(service, "agentProperties", properties);
        ReflectionTestUtils.setField(service, "contentComplianceService", complianceService);
        ReflectionTestUtils.setField(service, "aiChatPersistenceService",
                new AiChatPersistenceService(messageMapper, sessionMapper));

        properties.setEnabled(true);
        properties.setToolCapabilitySecret("test-capability-secret");
        properties.setFallbackEnabled(true);
        UserContextHolder.set(new CurrentUser(7, 0));

        AiChatSession session = AiChatSession.builder()
                .id(9).userId(7).noteId(3).title("new chat").messageCount(0).build();
        when(sessionMapper.selectByIdForUser(9, 3, 7)).thenReturn(session);
        when(noteMapper.selectById(3)).thenReturn(
                new NoteDetailVO(3, "title", "# note", 4, "course", 7, "user", 0, null, null));
        when(messageMapper.selectRecentSuccessful(9, 10)).thenReturn(List.of());
        when(sessionMapper.updateAfterMessage(any(), any(), any(), any())).thenReturn(1);
        AtomicInteger ids = new AtomicInteger(100);
        when(messageMapper.insert(any())).thenAnswer(invocation -> {
            AiChatMessage message = invocation.getArgument(0);
            message.setId(ids.incrementAndGet());
            return 1;
        });
    }

    @AfterEach
    void tearDown() {
        UserContextHolder.clear();
    }

    @Test
    void blockedUserQuestionDoesNotCallAgentOrPersistMessages() {
        String blockedQuestion = "包含违禁词的问题";
        doThrow(new BusinessException("内容包含违规信息，请修改后重试"))
                .when(complianceService).validate(blockedQuestion);

        AiChatRequest request = new AiChatRequest();
        request.setQuestion(blockedQuestion);

        List<ServerSentEvent<String>> events = service.chat(3, 9, request).collectList().block();

        assertNotNull(events);
        assertEquals(List.of("error"), events.stream().map(ServerSentEvent::event).toList());
        verifyNoInteractions(agentClient);
        verifyNoInteractions(chatClient);
        verify(messageMapper, never()).insert(any());
    }

    @Test
    void blockedFinalAssistantAnswerIsNotPersistedAsSuccessAndEmitsError() {
        String cleanQuestion = "总结这篇笔记";
        String unsafeAnswer = "包含违规词的最终回答";
        String safeBlockedMessage = "内容包含违规信息，请修改后重试";
        doNothing().when(complianceService).validate(cleanQuestion);
        doThrow(new BusinessException(safeBlockedMessage))
                .when(complianceService).validate(unsafeAnswer);

        when(agentClient.stream(any())).thenReturn(
                Flux.just(AgentEvent.chunk(unsafeAnswer), AgentEvent.done()));

        AiChatRequest request = new AiChatRequest();
        request.setQuestion(cleanQuestion);

        List<ServerSentEvent<String>> events = service.chat(3, 9, request).collectList().block();

        assertNotNull(events);
        assertTrue(events.stream().noneMatch(e -> "done".equals(e.event())));
        assertEquals("error", events.getLast().event());
        verify(messageMapper, never()).insert(argThat(msg ->
                "assistant".equals(msg.getRole())
                        && ("SUCCESS".equals(msg.getStatus()) || "success".equals(msg.getStatus()))));

        ArgumentCaptor<AiChatMessage> captor = ArgumentCaptor.forClass(AiChatMessage.class);
        verify(messageMapper, times(2)).insert(captor.capture());
        List<AiChatMessage> inserted = captor.getAllValues();
        assertTrue(inserted.stream().noneMatch(msg ->
                msg.getContent() != null && msg.getContent().contains(unsafeAnswer)));
        AiChatMessage assistantMessage = inserted.getLast();
        assertEquals("assistant", assistantMessage.getRole());
        assertEquals("failed", assistantMessage.getStatus());
        assertEquals(safeBlockedMessage, assistantMessage.getContent());
    }

    @Test
    void compliantQuestionAndFinalAnswerProceedNormally() {
        String cleanQuestion = "总结这篇笔记";
        String safeAnswer = "栈是一种后进先出的数据结构。";
        doNothing().when(complianceService).validate(any());

        when(agentClient.stream(any())).thenReturn(
                Flux.just(AgentEvent.chunk(safeAnswer), AgentEvent.done()));

        AiChatRequest request = new AiChatRequest();
        request.setQuestion(cleanQuestion);

        List<ServerSentEvent<String>> events = service.chat(3, 9, request).collectList().block();

        assertNotNull(events);
        assertEquals(List.of("chunk", "done"), events.stream().map(ServerSentEvent::event).toList());
        verify(complianceService).validate(cleanQuestion);
        verify(complianceService).validate(safeAnswer);
        verify(messageMapper, times(2)).insert(any());
    }

    @Test
    void springAiDirectPathBlockedFinalAnswerIsNotPersistedAsSuccessAndEmitsError() {
        properties.setEnabled(false);
        String cleanQuestion = "总结这篇笔记";
        String unsafeAnswer = "包含违规词的 Spring AI 最终回答";
        String safeBlockedMessage = "内容包含违规信息，请修改后重试";
        doNothing().when(complianceService).validate(cleanQuestion);
        doThrow(new BusinessException(safeBlockedMessage))
                .when(complianceService).validate(unsafeAnswer);
        when(chatClient.prompt().system(any(String.class)).user(any(String.class)).stream().content())
                .thenReturn(Flux.just(unsafeAnswer));

        AiChatRequest request = new AiChatRequest();
        request.setQuestion(cleanQuestion);

        List<ServerSentEvent<String>> events = service.chat(3, 9, request).collectList().block();

        assertNotNull(events);
        assertTrue(events.stream().noneMatch(e -> "done".equals(e.event())));
        assertEquals("error", events.getLast().event());
        assertEquals(safeBlockedMessage, events.getLast().data());
        verifyNoInteractions(agentClient);
        verify(complianceService).validate(cleanQuestion);
        verify(complianceService).validate(unsafeAnswer);
        verify(messageMapper, never()).insert(argThat(msg ->
                "assistant".equals(msg.getRole())
                        && ("SUCCESS".equals(msg.getStatus()) || "success".equals(msg.getStatus()))));

        ArgumentCaptor<AiChatMessage> captor = ArgumentCaptor.forClass(AiChatMessage.class);
        verify(messageMapper, times(2)).insert(captor.capture());
        List<AiChatMessage> inserted = captor.getAllValues();
        assertTrue(inserted.stream().noneMatch(msg ->
                msg.getContent() != null && msg.getContent().contains(unsafeAnswer)));
        AiChatMessage assistantMessage = inserted.getLast();
        assertEquals("assistant", assistantMessage.getRole());
        assertEquals("failed", assistantMessage.getStatus());
        assertEquals(safeBlockedMessage, assistantMessage.getContent());
    }

    @Test
    void springAiStreamErrorDoesNotPersistOrEmitRawUnvalidatedAssistantAnswer() {
        properties.setEnabled(false);
        String cleanQuestion = "总结这篇笔记";
        String partialUnsafeAnswer = "包含违规词的半截回复";
        doNothing().when(complianceService).validate(cleanQuestion);
        when(chatClient.prompt().system(any(String.class)).user(any(String.class)).stream().content())
                .thenReturn(Flux.just(partialUnsafeAnswer).concatWith(Flux.error(new RuntimeException("stream fail"))));

        AiChatRequest request = new AiChatRequest();
        request.setQuestion(cleanQuestion);

        List<ServerSentEvent<String>> events = service.chat(3, 9, request).collectList().block();

        assertNotNull(events);
        assertTrue(events.stream().noneMatch(e -> "done".equals(e.event())));
        assertEquals("error", events.getLast().event());
        assertFalse(events.getLast().data().contains(partialUnsafeAnswer));
        verify(messageMapper, never()).insert(argThat(msg ->
                "assistant".equals(msg.getRole())
                        && ("SUCCESS".equals(msg.getStatus()) || "success".equals(msg.getStatus()))));

        ArgumentCaptor<AiChatMessage> captor = ArgumentCaptor.forClass(AiChatMessage.class);
        verify(messageMapper, times(2)).insert(captor.capture());
        List<AiChatMessage> inserted = captor.getAllValues();
        assertTrue(inserted.stream().noneMatch(msg ->
                msg.getContent() != null && msg.getContent().contains(partialUnsafeAnswer)));
        assertEquals("failed", inserted.getLast().getStatus());
    }

    @Test
    void unexpectedComplianceRuntimeExceptionFailsClosedWithoutLeakingAnswer() {
        String cleanQuestion = "总结这篇笔记";
        String rawAnswer = "SENSITIVE_ANSWER_BODY_DO_NOT_LEAK";
        doNothing().when(complianceService).validate(cleanQuestion);
        doThrow(new IllegalStateException("COMPLIANCE_INTERNAL_SECRET " + rawAnswer))
                .when(complianceService).validate(rawAnswer);
        when(agentClient.stream(any())).thenReturn(
                Flux.just(AgentEvent.chunk(rawAnswer), AgentEvent.done()));

        Logger logger = (Logger) LoggerFactory.getLogger(AiNoteServiceImpl.class);
        ListAppender<ILoggingEvent> appender = new ListAppender<>();
        appender.start();
        logger.addAppender(appender);
        List<ServerSentEvent<String>> events;
        try {
            AiChatRequest request = new AiChatRequest();
            request.setQuestion(cleanQuestion);
            events = service.chat(3, 9, request).collectList().block();
        } finally {
            logger.detachAppender(appender);
            appender.stop();
        }

        assertNotNull(events);
        assertTrue(events.stream().noneMatch(e -> "done".equals(e.event())));
        assertEquals("error", events.getLast().event());
        assertEquals(MessageConstant.AI_SERVICE_FAILED, events.getLast().data());
        assertFalse(events.getLast().data().contains(rawAnswer));
        assertFalse(events.getLast().data().contains("COMPLIANCE_INTERNAL_SECRET"));
        verifyNoInteractions(chatClient);
        verify(messageMapper, never()).insert(argThat(msg ->
                "assistant".equals(msg.getRole())
                        && ("SUCCESS".equals(msg.getStatus()) || "success".equals(msg.getStatus()))));

        ArgumentCaptor<AiChatMessage> captor = ArgumentCaptor.forClass(AiChatMessage.class);
        verify(messageMapper, times(2)).insert(captor.capture());
        List<AiChatMessage> inserted = captor.getAllValues();
        assertTrue(inserted.stream().noneMatch(msg ->
                msg.getContent() != null
                        && (msg.getContent().contains(rawAnswer)
                        || msg.getContent().contains("COMPLIANCE_INTERNAL_SECRET"))));
        AiChatMessage assistantMessage = inserted.getLast();
        assertEquals("assistant", assistantMessage.getRole());
        assertEquals("failed", assistantMessage.getStatus());
        assertEquals(MessageConstant.AI_SERVICE_FAILED, assistantMessage.getContent());

        List<ILoggingEvent> logs = appender.list;
        assertTrue(logs.stream().anyMatch(event ->
                event.getLevel() == Level.WARN
                        && event.getFormattedMessage().contains("compliance")
                        && event.getFormattedMessage().contains("sessionId=9")
                        && event.getFormattedMessage().contains("IllegalStateException")));
        assertTrue(logs.stream().noneMatch(event ->
                event.getFormattedMessage().contains(rawAnswer)
                        || event.getFormattedMessage().contains("COMPLIANCE_INTERNAL_SECRET")));
    }
}

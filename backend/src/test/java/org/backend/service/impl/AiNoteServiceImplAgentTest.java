package org.backend.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.backend.config.AgentServiceProperties;
import org.backend.dto.AiChatRequest;
import org.backend.entity.AiChatMessage;
import org.backend.entity.AiChatSession;
import org.backend.entity.CurrentUser;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.backend.mapper.NoteMapper;
import org.backend.service.*;
import org.backend.utils.UserContextHolder;
import org.backend.vo.NoteDetailVO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.Disposable;
import reactor.core.publisher.Flux;
import reactor.netty.DisposableServer;
import reactor.netty.http.server.HttpServer;

import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AiNoteServiceImplAgentTest {
    private final ChatClient.Builder chatClientBuilder = mock(ChatClient.Builder.class);
    private final ChatClient chatClient = mock(ChatClient.class, RETURNS_DEEP_STUBS);
    private final AiMindmapService mindmapService = mock(AiMindmapService.class);
    private final AiChatSessionMapper sessionMapper = mock(AiChatSessionMapper.class);
    private final AiChatMessageMapper messageMapper = mock(AiChatMessageMapper.class);
    private final NoteMapper noteMapper = mock(NoteMapper.class);
    private final AgentClient agentClient = mock(AgentClient.class);
    private final ContentComplianceService contentComplianceService = mock(ContentComplianceService.class);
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
        ReflectionTestUtils.setField(service, "contentComplianceService", contentComplianceService);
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
    void agentSuccessMapsChunksAndPersistsOnceBeforeDone() {
        when(agentClient.stream(any())).thenReturn(
                Flux.just(AgentEvent.chunk("first"), AgentEvent.chunk("second"), AgentEvent.done()));

        List<ServerSentEvent<String>> events = chat().collectList().block();

        assertNotNull(events);
        assertEquals(List.of("chunk", "chunk", "done"), events.stream().map(ServerSentEvent::event).toList());
        assertTrue(events.getLast().data().contains("messageId"));
        verify(messageMapper, times(2)).insert(any());
        verifyNoInteractions(chatClient);
    }

    @Test
    void preTokenFailureFallsBackOnceWithoutDuplicatingUserMessage() {
        when(agentClient.stream(any())).thenReturn(Flux.error(new AgentClientException(
                AgentClientException.Category.INFRASTRUCTURE, "down")));
        when(chatClient.prompt().system(any(String.class)).user(any(String.class)).stream().content())
                .thenReturn(Flux.just("fallback"));

        List<ServerSentEvent<String>> events = chat().collectList().block();

        assertNotNull(events);
        assertEquals(List.of("chunk", "done"), events.stream().map(ServerSentEvent::event).toList());
        verify(agentClient, times(1)).stream(any());
        verify(messageMapper, times(2)).insert(any());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" "})
    void missingCapabilitySecretReturnsSafeSseAndPersistsFailedAssistantWithoutFallback(String secret) {
        properties.setToolCapabilitySecret(secret);

        List<ServerSentEvent<String>> events = chat().collectList().block();

        assertNotNull(events);
        assertEquals(List.of("error"), events.stream().map(ServerSentEvent::event).toList());
        assertEquals(org.backend.constant.MessageConstant.AI_SERVICE_FAILED,
                events.getFirst().data());
        ArgumentCaptor<AiChatMessage> saved = ArgumentCaptor.forClass(AiChatMessage.class);
        verify(messageMapper, times(2)).insert(saved.capture());
        assertEquals("user", saved.getAllValues().getFirst().getRole());
        assertEquals("success", saved.getAllValues().getFirst().getStatus());
        assertEquals("assistant", saved.getAllValues().getLast().getRole());
        assertEquals("failed", saved.getAllValues().getLast().getStatus());
        verifyNoInteractions(agentClient, chatClient);
    }

    @Test
    void providerErrorBeforeFirstTokenFallsBackOnce() {
        when(agentClient.stream(any())).thenReturn(Flux.just(AgentEvent.error("provider unavailable")));
        when(chatClient.prompt().system(any(String.class)).user(any(String.class)).stream().content())
                .thenReturn(Flux.just("fallback"));

        List<ServerSentEvent<String>> events = chat().collectList().block();

        assertNotNull(events);
        assertEquals(List.of("chunk", "done"), events.stream().map(ServerSentEvent::event).toList());
        verify(agentClient, times(1)).stream(any());
        verify(messageMapper, times(2)).insert(any());
    }

    @Test
    void postTokenFailureNeverFallsBackAndPersistsFailedPartialAnswer() {
        when(agentClient.stream(any())).thenReturn(Flux.concat(
                Flux.just(AgentEvent.chunk("partial")),
                Flux.error(new AgentClientException(AgentClientException.Category.INFRASTRUCTURE, "disconnect"))));

        List<ServerSentEvent<String>> events = chat().collectList().block();

        assertNotNull(events);
        assertEquals(List.of("chunk", "error"), events.stream().map(ServerSentEvent::event).toList());
        assertEquals("AI服务调用失败，请稍后重试", events.getLast().data());
        verifyNoInteractions(chatClient);
        verify(messageMapper, times(2)).insert(any());
    }

    @Test
    void providerErrorAfterFirstTokenNeverFallsBack() {
        when(agentClient.stream(any())).thenReturn(Flux.just(
                AgentEvent.chunk("partial"), AgentEvent.error("provider unavailable")));

        List<ServerSentEvent<String>> events = chat().collectList().block();

        assertNotNull(events);
        assertEquals(List.of("chunk", "error"), events.stream().map(ServerSentEvent::event).toList());
        verifyNoInteractions(chatClient);
        verify(messageMapper, times(2)).insert(any());
    }

    @Test
    void doneWithoutAnswerReturnsErrorAndDoesNotPersistSuccess() {
        properties.setFallbackEnabled(false);
        when(agentClient.stream(any())).thenReturn(Flux.just(AgentEvent.done()));

        List<ServerSentEvent<String>> events = chat().collectList().block();
        assertNotNull(events);
        assertEquals(List.of("error"), events.stream().map(ServerSentEvent::event).toList());
        verify(messageMapper, times(2)).insert(any());
    }

    @Test
    void successfulDoneSuppressesAnyLaterUpstreamError() {
        when(agentClient.stream(any())).thenReturn(Flux.concat(
                Flux.just(AgentEvent.chunk("answer"), AgentEvent.done()),
                Flux.error(new IllegalStateException("late upstream failure"))));

        List<ServerSentEvent<String>> events = chat().collectList().block();

        assertNotNull(events);
        assertEquals(List.of("chunk", "done"), events.stream().map(ServerSentEvent::event).toList());
        verifyNoInteractions(chatClient);
        verify(messageMapper, times(2)).insert(any());
    }

    @Test
    void emptyDoneSuppressesLaterErrorAndDoesNotFallback() {
        when(agentClient.stream(any())).thenReturn(Flux.concat(
                Flux.just(AgentEvent.done()),
                Flux.error(new AgentClientException(
                        AgentClientException.Category.INFRASTRUCTURE, "late upstream failure"))));

        List<ServerSentEvent<String>> events = chat().collectList().block();

        assertNotNull(events);
        assertEquals(List.of("error"), events.stream().map(ServerSentEvent::event).toList());
        verifyNoInteractions(chatClient);
        verify(messageMapper, times(2)).insert(any());
    }

    @Test
    void authenticationFailureDoesNotFallback() {
        when(agentClient.stream(any())).thenReturn(Flux.error(new AgentClientException(
                AgentClientException.Category.AUTHENTICATION, "unauthorized")));

        List<ServerSentEvent<String>> events = chat().collectList().block();

        assertNotNull(events);
        assertEquals(List.of("error"), events.stream().map(ServerSentEvent::event).toList());
        verifyNoInteractions(chatClient);
        verify(messageMapper, times(2)).insert(any());
    }

    @Test
    void protocolFailureDoesNotFallback() {
        when(agentClient.stream(any())).thenReturn(Flux.error(new AgentClientException(
                AgentClientException.Category.PROTOCOL, "malformed event")));

        List<ServerSentEvent<String>> events = chat().collectList().block();

        assertNotNull(events);
        assertEquals(List.of("error"), events.stream().map(ServerSentEvent::event).toList());
        verifyNoInteractions(chatClient);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "Tool invocation rejected", "Tool result unavailable",
            "Tool execution timed out", "Tool execution limit reached", "HTTP_422", "HTTP_403"
    })
    void toolSafetyFailureNeverFallsBackAndPersistsFailedAssistant(String failure) {
        ObjectMapper mapper = new ObjectMapper();
        AtomicReference<String> authorization = new AtomicReference<>();
        AtomicReference<String> requestBody = new AtomicReference<>();
        DisposableServer server = HttpServer.create().host("127.0.0.1").port(0)
                .handle((request, response) -> request.receive().aggregate().asString()
                        .flatMap(body -> {
                            authorization.set(request.requestHeaders().get("Authorization"));
                            requestBody.set(body);
                            if (failure.startsWith("HTTP_")) {
                                return response.status(Integer.parseInt(failure.substring(5))).send().then();
                            }
                            return response.header("Content-Type", "text/event-stream")
                                    .sendString(Flux.just("event: error\ndata: \"" + failure
                                            + "\"\n\nevent: done\ndata: {}\n\n")).then();
                        })).bindNow();
        try {
            properties.setUrl("http://127.0.0.1:" + server.port());
            properties.setToken("internal-service-token");
            ReflectionTestUtils.setField(service, "agentClient",
                    new AgentClientImpl(WebClient.builder(), properties, mapper));

            List<ServerSentEvent<String>> events = chat().collectList().block(Duration.ofSeconds(5));

            assertNotNull(events);
            assertEquals(List.of("error"), events.stream().map(ServerSentEvent::event).toList());
            verifyNoInteractions(chatClient);
            ArgumentCaptor<AiChatMessage> saved = ArgumentCaptor.forClass(AiChatMessage.class);
            verify(messageMapper, times(2)).insert(saved.capture());
            assertEquals("success", saved.getAllValues().getFirst().getStatus());
            assertEquals("failed", saved.getAllValues().getLast().getStatus());
            assertEquals("assistant", saved.getAllValues().getLast().getRole());
            assertEquals("Bearer internal-service-token", authorization.get());
            JsonNode payload = mapper.readTree(requestBody.get());
            assertEquals(mapper.valueToTree(List.of("summarize", "quiz", "mindmap", "read_session_context")),
                    payload.get("allowedTools"));
            assertTrue(payload.at("/toolCapabilities/read_session_context").textValue().startsWith("v1."));
            assertEquals(7, payload.at("/user/userId").intValue());
            assertFalse(payload.has("token"));
            assertFalse(payload.get("user").has("token"));
        } catch (java.io.IOException exception) {
            throw new AssertionError(exception);
        } finally {
            server.disposeNow();
        }
    }

    @Test
    void sessionUpdateFailureDoesNotEmitDone() {
        when(sessionMapper.updateAfterMessage(any(), any(), any(), any())).thenReturn(1, 0, 0);
        when(agentClient.stream(any())).thenReturn(Flux.just(AgentEvent.chunk("answer"), AgentEvent.done()));

        List<ServerSentEvent<String>> events = chat().collectList().block();

        assertNotNull(events);
        assertEquals(List.of("chunk", "error"), events.stream().map(ServerSentEvent::event).toList());
        verify(sessionMapper, times(3)).updateAfterMessage(any(), any(), any(), any());
    }

    @Test
    void springAiFallbackPromptUsesTheSharedTruncatedNote() {
        String longContent = "paragraph\n\n".repeat(1100) + "TAIL_SENTINEL";
        String prompt = ReflectionTestUtils.invokeMethod(service, "buildUserPrompt",
                new NoteDetailVO(3, "title", longContent, 4, "course", 7, "user", 0, null, null),
                List.of(), "question");

        assertNotNull(prompt);
        assertTrue(prompt.contains(org.backend.constant.MessageConstant.AI_NOTE_TRUNCATED_SUFFIX));
        assertFalse(prompt.contains("TAIL_SENTINEL"));
    }

    @Test
    void disabledAgentUsesLegacySpringAiPath() {
        properties.setEnabled(false);
        when(chatClient.prompt().system(any(String.class)).user(any(String.class)).stream().content())
                .thenReturn(Flux.just("legacy"));

        List<ServerSentEvent<String>> events = chat().collectList().block();

        assertNotNull(events);
        assertEquals(List.of("chunk", "done"), events.stream().map(ServerSentEvent::event).toList());
        verifyNoInteractions(agentClient);
        verify(messageMapper, times(2)).insert(any());
    }

    @Test
    void cancellationPropagatesWithoutFallbackOrAssistantPersistence() {
        AtomicBoolean cancelled = new AtomicBoolean();
        when(agentClient.stream(any())).thenReturn(Flux.<AgentEvent>never().doOnCancel(() -> cancelled.set(true)));

        Disposable subscription = chat().subscribe();
        subscription.dispose();

        assertTrue(cancelled.get());
        verifyNoInteractions(chatClient);
        verify(messageMapper, times(1)).insert(any());
    }

    private Flux<ServerSentEvent<String>> chat() {
        AiChatRequest request = new AiChatRequest();
        ReflectionTestUtils.setField(request, "question", "question");
        return service.chat(3, 9, request);
    }
}

package org.backend.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.backend.config.AgentServiceProperties;
import org.backend.dto.AgentToolRequest;
import org.backend.dto.AgentToolResponse;
import org.backend.entity.Result;
import org.backend.entity.AiChatSession;
import org.backend.entity.User;
import org.backend.enums.AgentToolError;
import org.backend.exception.AgentToolException;
import org.backend.exception.AgentToolExceptionHandler;
import org.backend.exception.BusinessException;
import org.backend.exception.GlobalExceptionHandler;
import org.backend.interceptor.AgentServiceTokenInterceptor;
import org.backend.interceptor.JwtTokenAdminInterceptor;
import org.backend.interceptor.JwtTokenUserInterceptor;
import org.backend.service.AgentToolExecutionService;
import org.backend.service.AgentCapabilityService;
import org.backend.mapper.AiChatMessageMapper;
import org.backend.mapper.AiChatSessionMapper;
import org.backend.mapper.NoteMapper;
import org.backend.mapper.UserMapper;
import org.backend.utils.WebConfig;
import org.backend.vo.AiChatMessageVO;
import org.backend.vo.NoteDetailVO;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockServletContext;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AgentToolControllerTest {
    private static final String PATH = "/internal/v1/agent/tools/execute";
    private static final String TOKEN = "test-service-token";
    private static final String REQUEST_ID = "12345678-1234-4abc-8abc-123456789abc";
    private static final String BODY = "{\"toolProtocolVersion\":\"v1\",\"requestId\":\"" + REQUEST_ID + "\","
            + "\"invocationId\":\"call_1\",\"toolName\":\"read_session_context\","
            + "\"capability\":\"v1.cGF5bG9hZA.c2lnbmF0dXJl\",\"context\":{\"user\":{\"userId\":7,\"role\":0},"
            + "\"note\":{\"noteId\":3},\"session\":{\"sessionId\":9}},\"arguments\":{\"limit\":10}}";
    private AgentToolExecutionService execution;
    private AgentServiceProperties properties;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        execution = mock(AgentToolExecutionService.class);
        properties = new AgentServiceProperties();
        properties.setToken(TOKEN);
        properties.setToolCapabilitySecret("test-agent-tool-capability-secret");
        mvc = MockMvcBuilders.standaloneSetup(new AgentToolController(execution), new PublicControlController())
                .setControllerAdvice(new AgentToolExceptionHandler(), new GlobalExceptionHandler())
                .addMappedInterceptors(new String[]{"/internal/v1/agent/tools/**"},
                        new AgentServiceTokenInterceptor(properties))
                .build();
    }

    @Test
    void sendsCompactUtf8SuccessEnvelopeAndDelegatesStrictTypedRequest() throws Exception {
        AgentToolRequest expected = AgentToolRequest.parse(BODY);
        AgentToolResponse response = AgentToolResponse.success(expected,
                List.of(new AgentToolResponse.Message("user", "中文\n\"quoted\"\\")));
        when(execution.execute(any())).thenReturn(response);

        mvc.perform(post(PATH).header("Authorization", "Bearer " + TOKEN)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(content().bytes(response.compactBytes()));

        ArgumentCaptor<AgentToolRequest> request = ArgumentCaptor.forClass(AgentToolRequest.class);
        verify(execution).execute(request.capture());
        assertEquals(expected, request.getValue());
        verifyNoMoreInteractions(execution);
    }

    @Test
    void productionWebConfigAuthenticatesBeforeParsingAndKeepsPublicRoutesSeparate() throws Exception {
        try (AnnotationConfigWebApplicationContext context = new AnnotationConfigWebApplicationContext()) {
            context.setServletContext(new MockServletContext());
            context.register(ProductionMvcConfiguration.class);
            context.addBeanFactoryPostProcessor(factory -> {
                factory.registerSingleton("testAdminInterceptor", mock(JwtTokenAdminInterceptor.class));
                factory.registerSingleton("testUserInterceptor", mock(JwtTokenUserInterceptor.class));
            });
            context.refresh();
            MockMvc production = MockMvcBuilders.webAppContextSetup(context).build();

            assertError(production.perform(post(PATH).contentType(MediaType.APPLICATION_JSON)
                            .content("{")).andReturn(),
                    401, "AGENT_AUTHENTICATION_FAILED", "agent authentication failed");
            assertError(production.perform(post(PATH).header("Authorization", "Bearer " + TOKEN)
                            .contentType(MediaType.APPLICATION_JSON).content("{")).andReturn(),
                    422, "INVALID_TOOL_ARGUMENT", "invalid tool argument");
            production.perform(post("/api/test/public-error"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.code").value(0));
            verifyNoInteractions(context.getBean(AgentToolExecutionService.class),
                    context.getBean(JwtTokenAdminInterceptor.class),
                    context.getBean(JwtTokenUserInterceptor.class));
        }
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"Bearer wrong", "Bearer ", "bearer test-service-token", "test-service-token", "Bearer test-service-token "})
    void authenticationTakesPriorityOverMalformedJson(String authorization) throws Exception {
        var request = post(PATH).contentType(MediaType.APPLICATION_JSON).content("{");
        if (authorization != null) request.header("Authorization", authorization);

        assertError(mvc.perform(request).andReturn(), 401, "AGENT_AUTHENTICATION_FAILED", "agent authentication failed");
        verifyNoInteractions(execution);
    }

    @Test
    void productionCallbackAllowsSharedNoteReaderButRejectsForeignSession() throws Exception {
        UserMapper users = mock(UserMapper.class);
        NoteMapper notes = mock(NoteMapper.class);
        AiChatSessionMapper sessions = mock(AiChatSessionMapper.class);
        AiChatMessageMapper messages = mock(AiChatMessageMapper.class);
        when(users.getUserById(7)).thenReturn(User.builder().id(7).role(0).build());
        when(notes.selectById(3)).thenReturn(new NoteDetailVO(3, "shared note", "shared content", 4,
                "course", 8, "author", 0, null, null));
        when(sessions.selectByIdForUser(9, 3, 7)).thenReturn(
                AiChatSession.builder().id(9).noteId(3).userId(7).build());
        when(sessions.selectByIdForUser(10, 3, 8)).thenReturn(
                AiChatSession.builder().id(10).noteId(3).userId(8).build());
        when(messages.selectRecentSuccessful(9, 10)).thenReturn(List.of(
                new AiChatMessageVO(100, 9, "user", "reader's own history", "success", null)));
        AgentCapabilityService capabilities = new AgentCapabilityService(properties);
        AgentToolExecutionService boundary = new AgentToolExecutionService(capabilities, users, notes, sessions, messages);

        try (AnnotationConfigWebApplicationContext context = new AnnotationConfigWebApplicationContext()) {
            context.setServletContext(new MockServletContext());
            context.register(ProductionMvcConfiguration.class);
            context.addBeanFactoryPostProcessor(factory -> {
                factory.registerSingleton("toolExecutionService", boundary);
                factory.registerSingleton("testAdminInterceptor", mock(JwtTokenAdminInterceptor.class));
                factory.registerSingleton("testUserInterceptor", mock(JwtTokenUserInterceptor.class));
            });
            context.refresh();
            MockMvc production = MockMvcBuilders.webAppContextSetup(context).build();
            String ownCapability = capabilities.issue(UUID.fromString(REQUEST_ID), 7, 0, 3, 9L);
            String ownBody = BODY.replace("v1.cGF5bG9hZA.c2lnbmF0dXJl", ownCapability);

            production.perform(post(PATH).header("Authorization", "Bearer " + TOKEN)
                            .contentType(MediaType.APPLICATION_JSON).content(ownBody))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("succeeded"))
                    .andExpect(jsonPath("$.result.messages.length()").value(1))
                    .andExpect(jsonPath("$.result.messages[0].content").value("reader's own history"));
            verify(messages).selectRecentSuccessful(9, 10);
            clearInvocations(users, notes, sessions, messages);

            String foreignCapability = capabilities.issue(UUID.fromString(REQUEST_ID), 7, 0, 3, 10L);
            String foreignBody = BODY.replace("v1.cGF5bG9hZA.c2lnbmF0dXJl", foreignCapability)
                    .replace("\"invocationId\":\"call_1\"", "\"invocationId\":\"call_2\"")
                    .replace("\"sessionId\":9", "\"sessionId\":10");
            assertError(production.perform(post(PATH).header("Authorization", "Bearer " + TOKEN)
                            .contentType(MediaType.APPLICATION_JSON).content(foreignBody)).andReturn(),
                    403, "TOOL_FORBIDDEN", "tool access forbidden");
            verify(sessions).selectByIdForUser(10, 3, 7);
            verifyNoInteractions(messages);
        }
    }

    @Test
    void authenticationAlsoTakesPriorityOverMissingRequestBody() throws Exception {
        assertError(mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON)).andReturn(),
                401, "AGENT_AUTHENTICATION_FAILED", "agent authentication failed");
        verifyNoInteractions(execution);
    }

    @ParameterizedTest
    @ValueSource(strings = {"token", "secret"})
    void emptyConfigurationRejectsEvenMatchingBearerBeforeParsing(String emptyField) throws Exception {
        if (emptyField.equals("token")) properties.setToken("");
        else properties.setToolCapabilitySecret("");

        assertError(mvc.perform(post(PATH).header("Authorization", "Bearer " + TOKEN)
                        .contentType(MediaType.APPLICATION_JSON).content("{")).andReturn(),
                401, "AGENT_AUTHENTICATION_FAILED", "agent authentication failed");
        verifyNoInteractions(execution);
    }

    @ParameterizedTest
    @MethodSource("invalidSchemaBodies")
    void rejectsMalformedUnknownDuplicateAndCoercedFieldsBeforeExecution(String body) throws Exception {
        assertError(invoke(body), 422, "INVALID_TOOL_ARGUMENT", "invalid tool argument");
        verifyNoInteractions(execution);
    }

    static Stream<String> invalidSchemaBodies() {
        Stream<String> jsonShapes = Stream.of("{", "", "null", "[]", "true", "{}", BODY + "{}",
                BODY.replace("\"context\":{\"user\":{\"userId\":7,\"role\":0},\"note\":{\"noteId\":3},\"session\":{\"sessionId\":9}}",
                        "\"context\":null"),
                BODY.replace("\"arguments\":{\"limit\":10}", "\"arguments\":[]"),
                BODY.replace("\"user\":{\"userId\":7,\"role\":0}", "\"user\":null"),
                BODY.replace("\"note\":{\"noteId\":3}", "\"note\":{}"),
                BODY.replace("\"session\":{\"sessionId\":9}", "\"session\":\"9\""));
        Stream<String> unknownFields = Stream.of(
                BODY.replace("{\"toolProtocolVersion\"", "{\"extra\":1,\"toolProtocolVersion\""),
                BODY.replace("\"context\":{", "\"context\":{\"extra\":1,"),
                BODY.replace("\"user\":{", "\"user\":{\"jwt\":\"private\","),
                BODY.replace("\"note\":{", "\"note\":{\"content\":\"private\","),
                BODY.replace("\"session\":{", "\"session\":{\"userId\":7,"),
                BODY.replace("\"arguments\":{", "\"arguments\":{\"raw_content\":\"private\","));
        Stream<String> duplicates = Stream.of(
                BODY.replace("\"toolProtocolVersion\":\"v1\"", "\"toolProtocolVersion\":\"v1\",\"toolProtocolVersion\":\"v1\""),
                BODY.replace("\"context\":{\"user\":", "\"context\":{\"user\":{\"userId\":7,\"role\":0},\"user\":"),
                BODY.replace("\"userId\":7", "\"userId\":7,\"userId\":7"),
                BODY.replace("\"noteId\":3", "\"noteId\":3,\"noteId\":3"),
                BODY.replace("\"sessionId\":9", "\"sessionId\":9,\"sessionId\":9"),
                BODY.replace("\"limit\":10", "\"limit\":10,\"limit\":10"));
        Stream<String> numbers = Stream.of(
                BODY.replace("\"userId\":7", "\"userId\":\"7\""),
                BODY.replace("\"userId\":7", "\"userId\":7.0"),
                BODY.replace("\"userId\":7", "\"userId\":0"),
                BODY.replace("\"userId\":7", "\"userId\":2147483648"),
                BODY.replace("\"role\":0", "\"role\":false"),
                BODY.replace("\"role\":0", "\"role\":\"0\""),
                BODY.replace("\"role\":0", "\"role\":0.0"),
                BODY.replace("\"role\":0", "\"role\":2"),
                BODY.replace("\"noteId\":3", "\"noteId\":true"),
                BODY.replace("\"noteId\":3", "\"noteId\":-3"),
                BODY.replace("\"sessionId\":9", "\"sessionId\":\"9\""),
                BODY.replace("\"sessionId\":9", "\"sessionId\":9.0"),
                BODY.replace("\"sessionId\":9", "\"sessionId\":0"),
                BODY.replace("\"sessionId\":9", "\"sessionId\":9223372036854775808"),
                BODY.replace("\"limit\":10", "\"limit\":true"),
                BODY.replace("\"limit\":10", "\"limit\":\"10\""),
                BODY.replace("\"limit\":10", "\"limit\":10.0"),
                BODY.replace("\"limit\":10", "\"limit\":0"),
                BODY.replace("\"limit\":10", "\"limit\":11"),
                BODY.replace("\"limit\":10", "\"limit\":null"));
        Stream<String> ids = Stream.of(
                BODY.replace(REQUEST_ID, REQUEST_ID.toUpperCase(Locale.ROOT)),
                BODY.replace(REQUEST_ID, "1-1-1-1-1"),
                BODY.replace("call_1", ""),
                BODY.replace("call_1", " "),
                BODY.replace("call_1", "中文"),
                BODY.replace("call_1", "x".repeat(129)));
        return Stream.of(jsonShapes, unknownFields, duplicates, numbers, ids).flatMap(stream -> stream);
    }

    @ParameterizedTest
    @MethodSource("protocolErrors")
    void rejectsUnknownProtocolOrToolBeforeExecution(String body, String code, String message) throws Exception {
        assertError(invoke(body), 422, code, message);
        verifyNoInteractions(execution);
    }

    static Stream<Arguments> protocolErrors() {
        return Stream.of(
                Arguments.of(BODY.replace("\"toolProtocolVersion\":\"v1\"", "\"toolProtocolVersion\":\"v2\""),
                        "UNSUPPORTED_TOOL_PROTOCOL", "unsupported tool protocol"),
                Arguments.of(BODY.replace("read_session_context", "summarize"), "UNKNOWN_TOOL", "unknown tool"));
    }

    @ParameterizedTest
    @MethodSource("invalidCapabilityBodies")
    void missingEmptyOrMalformedCapabilityIsFixed422BeforeExecution(String body) throws Exception {
        assertError(invoke(body), 422, "INVALID_CAPABILITY_FORMAT", "invalid capability format");
        verifyNoInteractions(execution);
    }

    static Stream<String> invalidCapabilityBodies() {
        String field = "\"capability\":\"v1.cGF5bG9hZA.c2lnbmF0dXJl\"";
        return Stream.of(BODY.replace(field + ",", ""), BODY.replace(field, "\"capability\":null"),
                BODY.replace(field, "\"capability\":true"), BODY.replace(field, "\"capability\":\"\""),
                BODY.replace(field, "\"capability\":\" \""), BODY.replace(field, "\"capability\":\"v1.payload\""),
                BODY.replace(field, "\"capability\":\"v1.cA==.cA==\""),
                BODY.replace(field, "\"capability\":\"v1._._\""),
                BODY.replace(field, "\"capability\":\"v1.Zh.cw\""),
                BODY.replace(field, "\"capability\":\"v2.payload.signature\""));
    }

    @ParameterizedTest
    @MethodSource("fixedErrors")
    void callbackAdviceKeepsAllFrozenErrorsOutOfGlobalResult(AgentToolError error, int httpStatus,
                                                            String code, String message) throws Exception {
        when(execution.execute(any())).thenThrow(new AgentToolException(error));

        assertError(invoke(BODY), httpStatus, code, message);
        verify(execution).execute(any());
        verifyNoMoreInteractions(execution);
    }

    static Stream<Arguments> fixedErrors() {
        return Stream.of(
                Arguments.of(AgentToolError.AGENT_AUTHENTICATION_FAILED, 401, "AGENT_AUTHENTICATION_FAILED", "agent authentication failed"),
                Arguments.of(AgentToolError.TOOL_FORBIDDEN, 403, "TOOL_FORBIDDEN", "tool access forbidden"),
                Arguments.of(AgentToolError.UNSUPPORTED_TOOL_PROTOCOL, 422, "UNSUPPORTED_TOOL_PROTOCOL", "unsupported tool protocol"),
                Arguments.of(AgentToolError.UNKNOWN_TOOL, 422, "UNKNOWN_TOOL", "unknown tool"),
                Arguments.of(AgentToolError.INVALID_TOOL_ARGUMENT, 422, "INVALID_TOOL_ARGUMENT", "invalid tool argument"),
                Arguments.of(AgentToolError.INVALID_CAPABILITY_FORMAT, 422, "INVALID_CAPABILITY_FORMAT", "invalid capability format"),
                Arguments.of(AgentToolError.TOOL_EXECUTION_FAILED, 500, "TOOL_EXECUTION_FAILED", "tool execution failed"),
                Arguments.of(AgentToolError.TOOL_RESULT_TOO_LARGE, 500, "TOOL_RESULT_TOO_LARGE", "tool result too large"));
    }

    @Test
    void unexpectedRuntimeFailureIsSafe500EvenWithGlobalHandlerRegistered() throws Exception {
        when(execution.execute(any())).thenThrow(new IllegalStateException("private SQL JWT service-token"));

        assertError(invoke(BODY), 500, "TOOL_EXECUTION_FAILED", "tool execution failed");
    }

    @Test
    void callbackAdviceDoesNotReplacePublicApiResultHandler() throws Exception {
        mvc.perform(post("/api/test/public-error"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("public business error"));
        verifyNoInteractions(execution);
    }

    private MvcResult invoke(String body) throws Exception {
        return mvc.perform(post(PATH).header("Authorization", "Bearer " + TOKEN)
                .contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
    }

    private static void assertError(MvcResult result, int httpStatus, String code, String message) throws Exception {
        assertEquals(httpStatus, result.getResponse().getStatus());
        assertTrue(MediaType.APPLICATION_JSON.isCompatibleWith(MediaType.parseMediaType(result.getResponse().getContentType())));
        String expected = "{\"code\":\"" + code + "\",\"message\":\"" + message + "\",\"data\":null}";
        assertArrayEquals(expected.getBytes(StandardCharsets.UTF_8), result.getResponse().getContentAsByteArray());
        JsonNode json = new ObjectMapper().readTree(result.getResponse().getContentAsByteArray());
        Set<String> keys = new HashSet<>();
        json.fieldNames().forEachRemaining(keys::add);
        assertEquals(Set.of("code", "message", "data"), keys);
    }

    @RestController
    static class PublicControlController {
        @PostMapping("/api/test/public-error")
        public Result<Void> publicError() { throw new BusinessException("public business error"); }
    }

    @Configuration
    @EnableWebMvc
    @Import(WebConfig.class)
    static class ProductionMvcConfiguration {
        @Bean
        AgentServiceProperties agentServiceProperties() {
            AgentServiceProperties settings = new AgentServiceProperties();
            settings.setToken(TOKEN);
            settings.setToolCapabilitySecret("test-agent-tool-capability-secret");
            return settings;
        }

        @Bean
        AgentServiceTokenInterceptor serviceTokenInterceptor(AgentServiceProperties settings) {
            return new AgentServiceTokenInterceptor(settings);
        }

        @Bean
        AgentToolExecutionService toolExecutionService() { return mock(AgentToolExecutionService.class); }

        @Bean
        AgentToolController toolController(AgentToolExecutionService boundary) {
            return new AgentToolController(boundary);
        }

        @Bean
        PublicControlController publicControlController() { return new PublicControlController(); }

        @Bean
        AgentToolExceptionHandler toolExceptionHandler() { return new AgentToolExceptionHandler(); }

        @Bean
        GlobalExceptionHandler globalExceptionHandler() { return new GlobalExceptionHandler(); }
    }
}

package org.backend.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.backend.config.AgentServiceProperties;
import org.backend.dto.AgentRunRequest;
import org.backend.service.AgentClientException;
import org.backend.service.AgentEvent;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Flux;
import reactor.netty.http.server.HttpServer;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class AgentClientImplTest {
    private reactor.netty.DisposableServer server;

    @AfterEach
    void stopServer() {
        if (server != null) server.disposeNow();
    }

    @Test
    void mapsAuthenticatedHttpSseResponse() {
        server = HttpServer.create().port(0).handle((request, response) -> response.sendString(
                Flux.just("event: chunk\ndata: \"one\"\n\nevent: done\ndata: {}\n\n"))
        ).bindNow();
        AgentServiceProperties properties = properties(server.port());
        AgentClientImpl client = new AgentClientImpl(WebClient.builder(), properties, new ObjectMapper());

        List<AgentEvent> events = client.stream(request()).collectList().block();

        assertNotNull(events);
        assertEquals(List.of(AgentEvent.chunk("one"), AgentEvent.done()), events);
    }

    @Test
    void classifiesUnauthorizedResponse() {
        server = HttpServer.create().port(0).handle((request, response) -> response.status(401).send()).bindNow();
        AgentClientImpl client = new AgentClientImpl(WebClient.builder(), properties(server.port()), new ObjectMapper());

        AgentClientException exception = assertThrows(AgentClientException.class,
                () -> client.stream(request()).blockLast());

        assertEquals(AgentClientException.Category.AUTHENTICATION, exception.getCategory());
    }

    @Test
    void classifiesUnknownToolWhitelistResponseAsProtocolFailure() {
        server = HttpServer.create().port(0)
                .handle((request, response) -> response.status(422).send()).bindNow();
        AgentClientImpl client = new AgentClientImpl(WebClient.builder(), properties(server.port()), new ObjectMapper());

        AgentClientException exception = assertThrows(AgentClientException.class,
                () -> client.stream(request()).blockLast());

        assertEquals(AgentClientException.Category.PROTOCOL, exception.getCategory());
    }

    private AgentServiceProperties properties(int port) {
        AgentServiceProperties properties = new AgentServiceProperties();
        properties.setUrl("http://127.0.0.1:" + port);
        properties.setToken("dev-token");
        properties.setResponseTimeout(Duration.ofSeconds(2));
        return properties;
    }

    private AgentRunRequest request() {
        return new AgentRunRequest(UUID.randomUUID(), 9L, new AgentRunRequest.UserContext(1, 0),
                new AgentRunRequest.NoteContext(3, "title", "course", "content"), List.of(),
                "question", List.of(), "v2-grounding", Map.of());
    }
}

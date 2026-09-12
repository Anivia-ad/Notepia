package org.backend.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.backend.config.AgentServiceProperties;
import org.backend.dto.AgentRunRequest;
import org.backend.service.AgentClient;
import org.backend.service.AgentClientException;
import org.backend.service.AgentEvent;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.core.io.buffer.DataBufferUtils;
import reactor.netty.http.client.HttpClient;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.beans.factory.annotation.Autowired;
import io.netty.channel.ChannelOption;
import reactor.core.publisher.Flux;
import reactor.core.publisher.SignalType;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.nio.charset.StandardCharsets;

@Service
public class AgentClientImpl implements AgentClient {
    private final WebClient webClient;
    private final AgentServiceProperties properties;
    private final ObjectMapper objectMapper;
    private final AgentCircuitBreaker circuitBreaker;

    @Autowired
    public AgentClientImpl(AgentServiceProperties properties) {
        this(WebClient.builder(), properties, new ObjectMapper());
    }

    AgentClientImpl(WebClient.Builder builder, AgentServiceProperties properties, ObjectMapper objectMapper) {
        int connectTimeoutMillis = (int) Math.max(1, properties.getConnectTimeout().toMillis());
        HttpClient httpClient = HttpClient.create()
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, connectTimeoutMillis)
                .responseTimeout(properties.getResponseTimeout());
        this.webClient = builder
                .clientConnector(new ReactorClientHttpConnector(httpClient))
                .baseUrl(properties.getUrl())
                .build();
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.circuitBreaker = new AgentCircuitBreaker(properties);
    }

    @Override
    public Flux<AgentEvent> stream(AgentRunRequest request) {
        if (!circuitBreaker.tryAcquire()) {
            return Flux.error(new AgentClientException(AgentClientException.Category.INFRASTRUCTURE,
                    "agent circuit breaker is open"));
        }
        String token = properties.getToken();
        Flux<AgentEvent> response = webClient.post()
                .uri("/internal/v1/agent/runs/stream")
                .header(HttpHeaders.AUTHORIZATION, token == null || token.isBlank() ? "" : "Bearer " + token)
                .header(HttpHeaders.ACCEPT, MediaType.TEXT_EVENT_STREAM_VALUE)
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(request)
                .exchangeToFlux(exchange -> {
                    int status = exchange.statusCode().value();
                    if (status == 401 || status == 403) {
                        return Flux.error(new AgentClientException(AgentClientException.Category.AUTHENTICATION,
                                "agent authentication failed"));
                    }
                    if (status == 422) {
                        return Flux.error(new AgentClientException(AgentClientException.Category.PROTOCOL,
                                "agent request rejected"));
                    }
                    if (status >= 500) {
                        return Flux.error(new AgentClientException(AgentClientException.Category.INFRASTRUCTURE,
                                "agent service unavailable"));
                    }
                    if (status < 200 || status >= 300) {
                        return Flux.error(new AgentClientException(AgentClientException.Category.PROTOCOL,
                                "agent service returned unexpected status"));
                    }
                    SseParser parser = new SseParser(objectMapper);
                    return exchange.bodyToFlux(DataBuffer.class)
                            .map(dataBuffer -> decode(dataBuffer))
                            .concatMapIterable(parser::feed)
                            .concatWith(Flux.defer(parser::finish));
                });
        Duration timeout = properties.getResponseTimeout();
        if (timeout != null && !timeout.isZero() && !timeout.isNegative()) {
            response = response.timeout(timeout, Flux.error(new AgentClientException(
                    AgentClientException.Category.INFRASTRUCTURE, "agent response timed out")));
        }
        return response
                .doOnComplete(circuitBreaker::recordSuccess)
                .doOnError(error -> {
                    if (!(error instanceof AgentClientException ace)
                            || ace.getCategory() == AgentClientException.Category.INFRASTRUCTURE) {
                        circuitBreaker.recordFailure();
                    }
                })
                .doFinally(signal -> {
                    if (signal == SignalType.CANCEL) {
                        circuitBreaker.releasePermit();
                    }
                });
    }

    private String decode(DataBuffer dataBuffer) {
        try {
            byte[] bytes = new byte[dataBuffer.readableByteCount()];
            dataBuffer.read(bytes);
            return new String(bytes, StandardCharsets.UTF_8);
        } finally {
            DataBufferUtils.release(dataBuffer);
        }
    }

    static final class SseParser {
        private final ObjectMapper mapper;
        private final StringBuilder buffer = new StringBuilder();
        private boolean doneSeen;
        private boolean pendingCarriageReturn;

        SseParser(ObjectMapper mapper) {
            this.mapper = mapper;
        }

        List<AgentEvent> feed(String fragment) {
            if (fragment == null || fragment.isEmpty()) return List.of();
            appendNormalized(fragment);
            List<AgentEvent> result = new ArrayList<>();
            int boundary;
            while ((boundary = buffer.indexOf("\n\n")) >= 0) {
                String frame = buffer.substring(0, boundary);
                buffer.delete(0, boundary + 2);
                AgentEvent parsed = parseFrame(frame);
                if (parsed != null) result.add(parsed);
            }
            return result;
        }

        Flux<AgentEvent> finish() {
            if (pendingCarriageReturn) {
                buffer.append('\n');
                pendingCarriageReturn = false;
            }
            if (!buffer.isEmpty()) {
                throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "incomplete agent SSE event");
            }
            if (!doneSeen) {
                throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "agent SSE stream ended before done event");
            }
            return Flux.empty();
        }

        private void appendNormalized(String fragment) {
            int index = 0;
            if (pendingCarriageReturn) {
                buffer.append('\n');
                pendingCarriageReturn = false;
                if (fragment.charAt(0) == '\n') {
                    index = 1;
                }
            }
            for (; index < fragment.length(); index++) {
                char character = fragment.charAt(index);
                if (character == '\r') {
                    if (index + 1 < fragment.length()) {
                        buffer.append('\n');
                        if (fragment.charAt(index + 1) == '\n') {
                            index++;
                        }
                    } else {
                        pendingCarriageReturn = true;
                    }
                } else {
                    buffer.append(character);
                }
            }
        }

        private AgentEvent parseFrame(String frame) {
            String frameEvent = null;
            List<String> frameData = new ArrayList<>();
            for (String line : frame.split("\n", -1)) {
                if (line.isBlank() || line.startsWith(":")) continue;
                if (line.startsWith("event:")) frameEvent = line.substring(6).trim();
                else if (line.startsWith("data:")) frameData.add(line.substring(5).stripLeading());
                else throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "malformed agent SSE line");
            }
            if (frameEvent == null || frameData.isEmpty()) {
                throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "agent SSE event is missing event or data");
            }
            if (doneSeen) {
                throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "agent SSE event received after done");
            }
            String data = String.join("\n", frameData);
            return switch (frameEvent) {
                case "chunk" -> AgentEvent.chunk(parseText(data));
                case "error" -> AgentEvent.error(parseText(data));
                case "done" -> {
                    doneSeen = true;
                    yield AgentEvent.done(parseRequestId(data));
                }
                default -> throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "unknown agent SSE event");
            };
        }

        private String parseText(String data) {
            try {
                JsonNode node = mapper.readTree(data);
                if (node == null || !node.isTextual()) {
                    throw new IllegalArgumentException("event data must be a JSON string");
                }
                return node.textValue();
            } catch (Exception exception) {
                throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "invalid agent text event data", exception);
            }
        }

        private String parseRequestId(String data) {
            try {
                JsonNode node = mapper.readTree(data);
                if (node == null || !node.isObject() || node.path("requestId").asText().isBlank()) {
                    throw new IllegalArgumentException();
                }
                return node.path("requestId").asText();
            } catch (Exception e) {
                throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "invalid agent done event", e);
            }
        }
    }

    static final class AgentCircuitBreaker {
        private final AgentServiceProperties properties;
        private int failures;
        private long openedAt;
        private int halfOpenCalls;

        AgentCircuitBreaker(AgentServiceProperties properties) { this.properties = properties; }

        synchronized boolean tryAcquire() {
            if (openedAt == 0) return true;
            long wait = properties.getCircuitBreaker().getWaitDuration().toMillis();
            if (System.currentTimeMillis() - openedAt < wait) return false;
            int max = Math.max(1, properties.getCircuitBreaker().getHalfOpenMaxCalls());
            if (halfOpenCalls >= max) return false;
            halfOpenCalls++;
            return true;
        }

        synchronized void recordSuccess() {
            failures = 0;
            openedAt = 0;
            halfOpenCalls = 0;
        }

        synchronized void recordFailure() {
            if (halfOpenCalls > 0) halfOpenCalls--;
            failures++;
            if (failures >= Math.max(1, properties.getCircuitBreaker().getFailureThreshold())) openedAt = System.currentTimeMillis();
        }

        synchronized void releasePermit() {
            if (halfOpenCalls > 0) halfOpenCalls--;
        }
    }
}

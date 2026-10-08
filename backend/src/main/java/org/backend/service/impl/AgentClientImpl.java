package org.backend.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.netty.channel.ChannelOption;
import org.backend.config.AgentServiceProperties;
import org.backend.dto.AgentRunRequest;
import org.backend.service.AgentClient;
import org.backend.service.AgentClientException;
import org.backend.service.AgentEvent;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.core.io.buffer.DataBufferUtils;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Flux;
import reactor.netty.http.client.HttpClient;

import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.CharsetDecoder;
import java.nio.charset.CoderResult;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;

@Service
public class AgentClientImpl implements AgentClient {
    private final WebClient webClient;
    private final AgentServiceProperties properties;
    private final ObjectMapper objectMapper;

    @Autowired
    public AgentClientImpl(AgentServiceProperties properties) {
        this(WebClient.builder(), properties, new ObjectMapper());
    }

    AgentClientImpl(WebClient.Builder builder, AgentServiceProperties properties, ObjectMapper objectMapper) {
        HttpClient httpClient = HttpClient.create()
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, 5000)
                .responseTimeout(properties.getResponseTimeout());
        this.webClient = builder
                .clientConnector(new ReactorClientHttpConnector(httpClient))
                .baseUrl(properties.getUrl())
                .build();
        this.properties = properties;
        this.objectMapper = objectMapper;
    }


    @Override
    public Flux<AgentEvent> stream(AgentRunRequest request) {
        String token = properties.getToken();
        AtomicReference<SseParser> parserReference = new AtomicReference<>();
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
                    parserReference.set(parser);
                    return exchange.bodyToFlux(DataBuffer.class)
                            .concatMapIterable(dataBuffer -> parser.feed(readBytes(dataBuffer)))
                            .concatWith(Flux.defer(parser::finish))
                            .onErrorMap(parser::classifyStreamFailure);
                });
        Duration timeout = properties.getResponseTimeout();
        if (timeout != null && !timeout.isZero() && !timeout.isNegative()) {
            response = response.timeout(timeout, Flux.defer(() -> {
                SseParser parser = parserReference.get();
                if (parser != null && parser.hasSeenDone()) {
                    return Flux.error(new StreamCompletedBeforeTimeoutException());
                }
                return Flux.error(new AgentClientException(
                        AgentClientException.Category.INFRASTRUCTURE, "agent response timed out"));
            }));
        }
        return response;
    }

    private byte[] readBytes(DataBuffer dataBuffer) {
        try {
            byte[] bytes = new byte[dataBuffer.readableByteCount()];
            dataBuffer.read(bytes);
            return bytes;
        } finally {
            DataBufferUtils.release(dataBuffer);
        }
    }

    private static class StreamCompletedBeforeTimeoutException extends RuntimeException {
        StreamCompletedBeforeTimeoutException() {
            super("Stream completed before timeout fired");
        }
    }
    static final class SseParser {
        private final ObjectMapper mapper;
        private final StringBuilder buffer = new StringBuilder();
        private final CharsetDecoder utf8Decoder = StandardCharsets.UTF_8.newDecoder();
        private ByteBuffer undecodedBytes = ByteBuffer.allocate(0);
        private volatile boolean doneSeen;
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

        List<AgentEvent> feed(byte[] fragment) {
            if (fragment == null || fragment.length == 0) return List.of();
            ByteBuffer input = ByteBuffer.allocate(undecodedBytes.remaining() + fragment.length);
            input.put(undecodedBytes);
            input.put(fragment);
            input.flip();

            CharBuffer decoded = CharBuffer.allocate(Math.max(1, input.remaining()));
            CoderResult result = utf8Decoder.decode(input, decoded, false);
            if (result.isError()) {
                throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "agent SSE contains invalid UTF-8");
            }

            undecodedBytes = ByteBuffer.allocate(input.remaining());
            undecodedBytes.put(input).flip();
            decoded.flip();
            return feed(decoded.toString());
        }

        Flux<AgentEvent> finish() {
            CharBuffer decoded = CharBuffer.allocate(Math.max(1, undecodedBytes.remaining()));
            CoderResult result = utf8Decoder.decode(undecodedBytes, decoded, true);
            if (result.isError()) {
                throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "agent SSE ends with incomplete UTF-8");
            }
            result = utf8Decoder.flush(decoded);
            if (result.isError()) {
                throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "agent SSE contains invalid UTF-8");
            }
            decoded.flip();
            List<AgentEvent> finalEvents = new ArrayList<>(feed(decoded.toString()));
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
            finalEvents.add(AgentEvent.done());
            return Flux.fromIterable(finalEvents);
        }

        boolean hasSeenDone() {
            return doneSeen;
        }

        Throwable classifyStreamFailure(Throwable error) {
            if (error instanceof StreamCompletedBeforeTimeoutException) {
                return new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "stream completed but late timeout fired (reactor race)", error);
            }
            if (!doneSeen) return error;
            if (error instanceof AgentClientException exception
                    && exception.getCategory() == AgentClientException.Category.PROTOCOL) {
                return error;
            }
            return new AgentClientException(AgentClientException.Category.PROTOCOL,
                    "agent SSE stream failed after done", error);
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
                case "error" -> parseError(data);
                case "done" -> {
                    validateDone(data);
                    doneSeen = true;
                    yield null;
                }
                default -> throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "unknown agent SSE event");
            };
        }

        private AgentEvent parseError(String data) {
            String message = parseText(data);
            // v1 工具安全终态使用固定字符串，不能当成 provider 故障绕过工具边界降级。
            return switch (message) {
                case "Tool invocation rejected", "Tool result unavailable",
                     "Tool execution timed out", "Tool execution limit reached" ->
                        throw new AgentClientException(AgentClientException.Category.PROTOCOL, message);
                default -> AgentEvent.error(message);
            };
        }

        private void validateDone(String data) {
            try {
                JsonNode node = mapper.readTree(data);
                if (node == null || !node.isObject()) {
                    throw new IllegalArgumentException();
                }
            } catch (Exception exception) {
                throw new AgentClientException(AgentClientException.Category.PROTOCOL,
                        "invalid agent done event", exception);
            }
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

    }

}

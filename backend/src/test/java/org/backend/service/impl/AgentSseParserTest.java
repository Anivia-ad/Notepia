package org.backend.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.backend.service.AgentClientException;
import org.backend.service.AgentEvent;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class AgentSseParserTest {

    @Test
    void parsesEventsSplitAcrossArbitraryBoundaries() {
        AgentClientImpl.SseParser parser = new AgentClientImpl.SseParser(new ObjectMapper());
        List<AgentEvent> events = new ArrayList<>();

        events.addAll(parser.feed("event: chu"));
        events.addAll(parser.feed("nk\ndata: \"你好\"\n\n"));
        events.addAll(parser.feed("event: done\ndata: {}\n\n"));
        events.addAll(parser.finish().collectList().block());

        assertEquals(List.of(AgentEvent.chunk("你好"), AgentEvent.done()), events);
    }

    @Test
    void decodesUtf8CharactersSplitAcrossByteFragments() {
        AgentClientImpl.SseParser parser = new AgentClientImpl.SseParser(new ObjectMapper());
        byte[] response = ("event: chunk\ndata: \"你好，世界🌍\"\n\n"
                + "event: done\ndata: {}\n\n").getBytes(StandardCharsets.UTF_8);
        List<AgentEvent> events = new ArrayList<>();

        for (byte value : response) {
            events.addAll(parser.feed(new byte[]{value}));
        }
        events.addAll(parser.finish().collectList().block());

        assertEquals(List.of(AgentEvent.chunk("你好，世界🌍"), AgentEvent.done()), events);
    }

    @Test
    void joinsMultiLineDataBeforeJsonValidation() {
        AgentClientImpl.SseParser parser = new AgentClientImpl.SseParser(new ObjectMapper());

        AgentClientException exception = assertThrows(AgentClientException.class,
                () -> parser.feed("event: chunk\ndata: \"line one\ndata: line two\"\n\n"));

        assertEquals(AgentClientException.Category.PROTOCOL, exception.getCategory());
    }

    @Test
    void rejectsUnknownMalformedAndPostDoneEvents() {
        assertProtocolError("event: tool\ndata: \"x\"\n\n");
        assertProtocolError("event: chunk\n\n");
        assertProtocolError("event: chunk\ndata: {bad}\n\n");

        AgentClientImpl.SseParser parser = new AgentClientImpl.SseParser(new ObjectMapper());
        parser.feed("event: done\ndata: {}\n\n");
        assertThrows(AgentClientException.class,
                () -> parser.feed("event: chunk\ndata: \"late\"\n\n"));
    }

    @Test
    void doesNotEmitDoneBeforeCleanEndOfStream() {
        AgentClientImpl.SseParser parser = new AgentClientImpl.SseParser(new ObjectMapper());

        assertTrue(parser.feed("event: done\ndata: {}\n\n").isEmpty());
        AgentClientException exception = assertThrows(AgentClientException.class,
                () -> parser.feed("event: chunk\ndata: \"late\"\n\n"));

        assertEquals(AgentClientException.Category.PROTOCOL, exception.getCategory());
    }

    @Test
    void classifiesTransportFailureAfterDoneAsProtocolError() {
        AgentClientImpl.SseParser parser = new AgentClientImpl.SseParser(new ObjectMapper());
        parser.feed("event: done\ndata: {}\n\n");

        Throwable classified = parser.classifyStreamFailure(new IllegalStateException("incomplete response"));

        assertInstanceOf(AgentClientException.class, classified);
        assertEquals(AgentClientException.Category.PROTOCOL,
                ((AgentClientException) classified).getCategory());
    }

    @Test
    void rejectsStreamWithoutDone() {
        AgentClientImpl.SseParser parser = new AgentClientImpl.SseParser(new ObjectMapper());
        parser.feed("event: chunk\ndata: \"partial\"\n\n");
        AgentClientException exception = assertThrows(AgentClientException.class,
                () -> parser.finish().blockLast());
        assertEquals(AgentClientException.Category.PROTOCOL, exception.getCategory());
    }

    private void assertProtocolError(String frame) {
        AgentClientImpl.SseParser parser = new AgentClientImpl.SseParser(new ObjectMapper());
        AgentClientException exception = assertThrows(AgentClientException.class, () -> parser.feed(frame));
        assertEquals(AgentClientException.Category.PROTOCOL, exception.getCategory());
    }
}

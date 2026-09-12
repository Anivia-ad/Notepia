package org.backend.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.backend.service.AgentClientException;
import org.backend.service.AgentEvent;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class AgentSseParserTest {

    @Test
    void parsesEventsSplitAcrossArbitraryCrLfBoundaries() {
        AgentClientImpl.SseParser parser = new AgentClientImpl.SseParser(new ObjectMapper());
        List<AgentEvent> events = new ArrayList<>();

        events.addAll(parser.feed("event: chu"));
        events.addAll(parser.feed("nk\r"));
        events.addAll(parser.feed("\ndata: \"你"));
        events.addAll(parser.feed("好\"\r\n\r"));
        events.addAll(parser.feed("\nevent: done\ndata: {\"requestId\":\"id-1\"}\n\n"));
        parser.finish().blockLast();

        assertEquals(List.of(AgentEvent.chunk("你好"), AgentEvent.done("id-1")), events);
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
        parser.feed("event: done\ndata: {\"requestId\":\"id-1\"}\n\n");
        assertThrows(AgentClientException.class,
                () -> parser.feed("event: chunk\ndata: \"late\"\n\n"));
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

package org.backend.service;

import org.backend.dto.AgentRunRequest;
import reactor.core.publisher.Flux;

public interface AgentClient {
    Flux<AgentEvent> stream(AgentRunRequest request);
}

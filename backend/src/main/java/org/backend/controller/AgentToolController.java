package org.backend.controller;

import org.backend.dto.AgentToolRequest;
import org.backend.service.AgentToolExecutionService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Internal callback only; service authentication runs before body parsing. */
@RestController
public class AgentToolController {
    private final AgentToolExecutionService execution;

    public AgentToolController(AgentToolExecutionService execution) { this.execution = execution; }

    @PostMapping(value = "/internal/v1/agent/tools/execute", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<byte[]> execute(@RequestBody String raw) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON)
                .body(execution.execute(AgentToolRequest.parse(raw)).compactBytes());
    }
}

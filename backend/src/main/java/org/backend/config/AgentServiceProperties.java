package org.backend.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.time.Duration;

/** Runtime configuration for the internal Python Agent integration. */
@Data
@Component
@ConfigurationProperties(prefix = "agent.service")
public class AgentServiceProperties {
    private boolean enabled = false;
    private String url = "http://localhost:8001";
    private String token = "";
    private Duration connectTimeout = Duration.ofSeconds(3);
    private Duration responseTimeout = Duration.ofSeconds(60);
    private boolean fallbackEnabled = true;
    private int memoryMessageLimit = 12;
    private String promptVersion = "v2-grounding";
    private CircuitBreaker circuitBreaker = new CircuitBreaker();

    public int getMemoryMessageLimit() {
        return Math.max(0, Math.min(memoryMessageLimit, 12));
    }

    @Data
    public static class CircuitBreaker {
        private int failureThreshold = 5;
        private Duration waitDuration = Duration.ofSeconds(30);
        private int halfOpenMaxCalls = 1;
    }
}

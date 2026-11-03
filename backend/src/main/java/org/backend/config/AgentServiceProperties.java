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
    private String toolCapabilitySecret = "";
    private Duration responseTimeout = Duration.ofSeconds(60);
    private boolean fallbackEnabled = true;
}

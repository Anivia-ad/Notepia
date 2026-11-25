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
    public static final String DEFAULT_PROMPT_VERSION = "v2-grounding";

    private boolean enabled = false;
    private String url = "http://localhost:8001";
    private String token = "";
    private String toolCapabilitySecret = "";
    private Duration responseTimeout = Duration.ofSeconds(60);
    private boolean fallbackEnabled = true;
    private String promptVersion = DEFAULT_PROMPT_VERSION;

    /**
     * Resolves the effective prompt version, falling back to {@link #DEFAULT_PROMPT_VERSION} when null or blank.
     */
    public static String resolvePromptVersion(AgentServiceProperties properties) {
        if (properties != null && properties.getPromptVersion() != null
                && !properties.getPromptVersion().isBlank()) {
            return properties.getPromptVersion().trim();
        }
        return DEFAULT_PROMPT_VERSION;
    }
}

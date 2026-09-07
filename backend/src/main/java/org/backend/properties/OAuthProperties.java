package org.backend.properties;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Data
@Component
@ConfigurationProperties(prefix = "notepia.oauth")
public class OAuthProperties {
    private String frontendCallbackUrl;
    private Github github = new Github();

    @Data
    public static class Github {
        private String clientId;
        private String clientSecret;
        private String redirectUri;
    }
}

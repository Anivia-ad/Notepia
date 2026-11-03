package org.backend.interceptor;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.backend.config.AgentServiceProperties;
import org.backend.enums.AgentToolError;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** The shared credential authenticates the service, while capabilities authorize resource identities. */
@Component
public class AgentServiceTokenInterceptor implements HandlerInterceptor {
    private final AgentServiceProperties properties;

    public AgentServiceTokenInterceptor(AgentServiceProperties properties) { this.properties = properties; }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) throws Exception {
        String token = properties.getToken(), secret = properties.getToolCapabilitySecret();
        String authorization = request.getHeader("Authorization");
        if (token != null && !token.isBlank() && secret != null && !secret.isBlank() && authorization != null
                && MessageDigest.isEqual(("Bearer " + token).getBytes(StandardCharsets.UTF_8),
                authorization.getBytes(StandardCharsets.UTF_8))) return true;
        AgentToolError error = AgentToolError.AGENT_AUTHENTICATION_FAILED;
        response.setStatus(error.status());
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType("application/json");
        response.getOutputStream().write(error.body());
        return false;
    }
}

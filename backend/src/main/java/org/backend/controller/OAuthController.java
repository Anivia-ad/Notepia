package org.backend.controller;

import static org.backend.constant.MessageConstant.*;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.constraints.NotBlank;
import me.zhyd.oauth.model.AuthCallback;
import me.zhyd.oauth.model.AuthUser;
import me.zhyd.oauth.utils.AuthStateUtils;
import org.backend.entity.Result;
import org.backend.exception.BusinessException;
import org.backend.properties.OAuthProperties;
import org.backend.service.OAuthLoginService;
import org.backend.service.oauth.OAuthLoginStrategy;
import org.backend.service.oauth.OAuthLoginStrategyRegistry;
import org.backend.service.oauth.OAuthRedirectValidator;
import org.backend.vo.LoginResponse;
import org.springframework.context.annotation.Lazy;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.util.UriUtils;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

@RestController
@Validated
@RequestMapping("/api/oauth")
public class OAuthController {

    private final OAuthProperties oauthProperties;
    private final OAuthLoginService oAuthLoginService;
    private final OAuthLoginStrategyRegistry strategyRegistry;

    public OAuthController(OAuthProperties oauthProperties,
                           @Lazy OAuthLoginService oAuthLoginService,
                           OAuthLoginStrategyRegistry strategyRegistry) {
        this.oauthProperties = oauthProperties;
        this.oAuthLoginService = oAuthLoginService;
        this.strategyRegistry = strategyRegistry;
    }

    @GetMapping("/authorize/{provider}")
    public void authorize(@PathVariable String provider,
                          @RequestParam(name = "redirect", required = false) String redirect,
                          HttpServletResponse response) throws IOException {
        OAuthLoginStrategy strategy = strategyRegistry.getStrategy(provider);
        String resolvedProvider = resolveProvider(strategy, provider);
        String state = AuthStateUtils.createState();
        String safeRedirect = OAuthRedirectValidator.sanitize(redirect);
        oAuthLoginService.saveStateRedirect(resolvedProvider, state, safeRedirect);
        response.sendRedirect(strategy.authorize(state));
    }

    @GetMapping("/callback/{provider}")
    public void callback(@PathVariable String provider, AuthCallback callback,
                         HttpServletResponse response) throws IOException {
        try {
            OAuthLoginStrategy strategy = strategyRegistry.getStrategy(provider);
            AuthUser identity = strategy.executeLogin(callback);

            LoginResponse loginResponse = oAuthLoginService.login(provider, identity);
            String ticket = oAuthLoginService.createLoginTicket(loginResponse);
            String state = callback != null ? callback.getState() : null;
            String safeRedirect = oAuthLoginService.consumeStateRedirect(resolveProvider(strategy, provider), state);

            response.sendRedirect(buildFrontendSuccessUrl(ticket, safeRedirect));
        } catch (BusinessException e) {
            response.sendRedirect(buildFrontendErrorUrl(e.getMessage()));
        }
    }

    @PostMapping("/exchange")
    public Result<LoginResponse> exchange(@RequestParam @NotBlank(message = LOGIN_TICKET_REQUIRED) String ticket) {
        return Result.success(oAuthLoginService.exchangeLoginTicket(ticket));
    }

    private String buildFrontendSuccessUrl(String ticket, String safeRedirect) {
        return UriComponentsBuilder
                .fromUriString(oauthProperties.getFrontendCallbackUrl())
                .queryParam("ticket", encodeQueryValue(ticket))
                .queryParam("redirect", encodeQueryValue(safeRedirect))
                .build(true)
                .toUriString();
    }

    private String buildFrontendErrorUrl(String message) {
        return UriComponentsBuilder
                .fromUriString(oauthProperties.getFrontendCallbackUrl())
                .queryParam("error", encodeQueryValue(message))
                .build(true)
                .toUriString();
    }

    private String resolveProvider(OAuthLoginStrategy strategy, String fallbackProvider) {
        String strategyProvider = strategy.provider();
        return strategyProvider != null && !strategyProvider.isBlank() ? strategyProvider : fallbackProvider;
    }

    private String encodeQueryValue(String value) {
        return UriUtils.encodeQueryParam(value == null ? "" : value, StandardCharsets.UTF_8);
    }
}

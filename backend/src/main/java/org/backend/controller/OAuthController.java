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

import java.io.IOException;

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
    public void authorize(@PathVariable String provider, HttpServletResponse response) throws IOException {
        OAuthLoginStrategy strategy = strategyRegistry.getStrategy(provider);
        response.sendRedirect(strategy.authorize(AuthStateUtils.createState()));
    }

    @GetMapping("/callback/{provider}")
    public void callback(@PathVariable String provider, AuthCallback callback,
                         HttpServletResponse response) throws IOException {
        try {
            OAuthLoginStrategy strategy = strategyRegistry.getStrategy(provider);
            AuthUser identity = strategy.executeLogin(callback);

            LoginResponse loginResponse = oAuthLoginService.login(provider, identity);
            String ticket = oAuthLoginService.createLoginTicket(loginResponse);

            response.sendRedirect(buildFrontendCallbackUrl("ticket", ticket));
        } catch (BusinessException e) {
            response.sendRedirect(buildFrontendCallbackUrl("error", e.getMessage()));
        }
    }

    @PostMapping("/exchange")
    public Result<LoginResponse> exchange(@RequestParam @NotBlank(message = LOGIN_TICKET_REQUIRED) String ticket) {
        return Result.success(oAuthLoginService.exchangeLoginTicket(ticket));
    }


    private String buildFrontendCallbackUrl(String paramName, String paramValue) {
        return UriComponentsBuilder
                .fromUriString(oauthProperties.getFrontendCallbackUrl())
                .queryParam(paramName, paramValue)
                .build()
                .encode()
                .toUriString();
    }
}

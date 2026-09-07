package org.backend.controller;

import static org.backend.constant.MessageConstant.*;

import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.constraints.NotBlank;
import me.zhyd.oauth.cache.AuthStateCache;
import me.zhyd.oauth.config.AuthConfig;
import me.zhyd.oauth.model.AuthCallback;
import me.zhyd.oauth.model.AuthResponse;
import me.zhyd.oauth.model.AuthUser;
import me.zhyd.oauth.request.AuthGithubRequest;
import me.zhyd.oauth.request.AuthRequest;
import me.zhyd.oauth.utils.AuthStateUtils;
import org.backend.entity.Result;
import org.backend.exception.BusinessException;
import org.backend.properties.OAuthProperties;
import org.backend.service.OAuthLoginService;
import org.backend.vo.LoginResponse;
import org.springframework.context.annotation.Lazy;
import org.springframework.validation.annotation.Validated;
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

    private static final String GITHUB_PROMPT_SELECT_ACCOUNT = "select_account";

    private final OAuthProperties oauthProperties;
    private final OAuthLoginService oAuthLoginService;
    private final AuthStateCache authStateCache;

    public OAuthController(OAuthProperties oauthProperties,
                           @Lazy OAuthLoginService oAuthLoginService,
                           @Lazy AuthStateCache authStateCache) {
        this.oauthProperties = oauthProperties;
        this.oAuthLoginService = oAuthLoginService;
        this.authStateCache = authStateCache;
    }

    @RequestMapping("/authorize/github")
    public void authorizeAuth(HttpServletResponse response) throws IOException {
        AuthRequest authRequest = getGithubAuthRequest();
        String authorizeUrl = buildGithubAuthorizeUrl(authRequest.authorize(AuthStateUtils.createState()));

        response.sendRedirect(authorizeUrl);
    }

    @RequestMapping("/callback/github")
    public void callbackGithub(AuthCallback callback, HttpServletResponse response) throws IOException {
        AuthRequest githubAuthRequest = getGithubAuthRequest();
        AuthResponse<AuthUser> authResponse = githubAuthRequest.login(callback);

        if (!authResponse.ok()) {
            throw new BusinessException(GITHUB_LOGIN_FAILED_PREFIX + authResponse.getMsg());
        }

        LoginResponse loginResponse = oAuthLoginService.loginWithGithub(authResponse.getData());
        String ticket = oAuthLoginService.createLoginTicket(loginResponse);

        response.sendRedirect(buildFrontendCallbackUrl(ticket));
    }

    @PostMapping("/exchange/github")
    public Result<LoginResponse> exchange(@RequestParam @NotBlank(message = LOGIN_TICKET_REQUIRED) String ticket) {
        return Result.success(oAuthLoginService.exchangeLoginTicket(ticket));
    }

    private AuthRequest getGithubAuthRequest() {
        OAuthProperties.Github github = oauthProperties.getGithub();

        return new AuthGithubRequest(AuthConfig.builder()
                .clientId(github.getClientId())
                .clientSecret(github.getClientSecret())
                .redirectUri(github.getRedirectUri())
                .build(), authStateCache);
    }

    private String buildGithubAuthorizeUrl(String authorizeUrl) {
        return UriComponentsBuilder
                .fromUriString(authorizeUrl)
                .queryParam("prompt", GITHUB_PROMPT_SELECT_ACCOUNT)
                .build(true)
                .toUriString();
    }

    private String buildFrontendCallbackUrl(String ticket) {
        return UriComponentsBuilder
                .fromUriString(oauthProperties.getFrontendCallbackUrl())
                .queryParam("ticket", ticket)
                .build()
                .encode()
                .toUriString();
    }
}

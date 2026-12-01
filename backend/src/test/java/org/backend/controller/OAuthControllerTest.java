package org.backend.controller;

import static org.backend.constant.MessageConstant.OAUTH_LOGIN_FAILED_PREFIX;
import static org.backend.constant.MessageConstant.OAUTH_PROVIDER_UNSUPPORTED;
import static org.mockito.ArgumentMatchers.any;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import me.zhyd.oauth.model.AuthCallback;
import me.zhyd.oauth.model.AuthResponse;
import me.zhyd.oauth.model.AuthUser;
import org.backend.exception.BusinessException;
import org.backend.exception.GlobalExceptionHandler;
import org.backend.properties.OAuthProperties;
import org.backend.service.OAuthLoginService;
import org.backend.service.oauth.GithubLoginStrategy;
import org.backend.service.oauth.OAuthLoginStrategy;
import org.backend.service.oauth.OAuthLoginStrategyRegistry;
import org.backend.vo.LoginResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.util.UriUtils;

import java.nio.charset.StandardCharsets;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class
OAuthControllerTest {

    private final OAuthLoginService loginService = mock(OAuthLoginService.class);
    private final OAuthLoginStrategy githubStrategy = mock(OAuthLoginStrategy.class);
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        OAuthProperties properties = new OAuthProperties();
        properties.setFrontendCallbackUrl("http://localhost:5173/oauth/callback");

        OAuthLoginStrategyRegistry registry = OAuthLoginStrategyRegistry.builder()
                .register(GithubLoginStrategy.PROVIDER, githubStrategy)
                .build();
        when(githubStrategy.provider()).thenReturn(GithubLoginStrategy.PROVIDER);
        when(githubStrategy.executeLogin(any(AuthCallback.class))).thenCallRealMethod();

        OAuthController controller = new OAuthController(properties, loginService, registry);
        mvc = MockMvcBuilders
                .standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void authorizeRedirectsForEnabledProvider() throws Exception {
        when(githubStrategy.authorize(any()))
                .thenReturn("https://github.com/login/oauth/authorize?state=s1&prompt=select_account");

        mvc.perform(get("/api/oauth/authorize/github").param("redirect", "/notes/12"))
                .andExpect(status().is3xxRedirection())
                .andExpect(header().string("Location",
                        "https://github.com/login/oauth/authorize?state=s1&prompt=select_account"));

        ArgumentCaptor<String> stateCaptor = ArgumentCaptor.forClass(String.class);
        verify(githubStrategy).authorize(stateCaptor.capture());
        verify(loginService).saveStateRedirect("github", stateCaptor.getValue(), "/notes/12");
    }

    @Test
    void authorizeSanitizesMaliciousAndAdminRedirectBeforeBindingState() throws Exception {
        when(githubStrategy.authorize(any()))
                .thenReturn("https://github.com/login/oauth/authorize?state=s2");

        mvc.perform(get("/api/oauth/authorize/github").param("redirect", "https://evil.example"))
                .andExpect(status().is3xxRedirection());
        mvc.perform(get("/api/oauth/authorize/github").param("redirect", "/admin/dashboard"))
                .andExpect(status().is3xxRedirection());

        ArgumentCaptor<String> redirectCaptor = ArgumentCaptor.forClass(String.class);
        verify(loginService, org.mockito.Mockito.times(2))
                .saveStateRedirect(eq("github"), any(), redirectCaptor.capture());
        assertEquals("/courses", redirectCaptor.getAllValues().get(0));
        assertEquals("/courses", redirectCaptor.getAllValues().get(1));
    }

    @Test
    void authorizeRejectsUnsupportedProvider() throws Exception {
        mvc.perform(get("/api/oauth/authorize/google"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value(OAUTH_PROVIDER_UNSUPPORTED));
    }

    @Test
    void callbackDelegatesToProviderStrategyAndRedirectsWithTicket() throws Exception {
        AuthUser identity = AuthUser.builder().uuid("gh-42").username("octocat").build();
        when(githubStrategy.login(any(AuthCallback.class)))
                .thenReturn(AuthResponse.<AuthUser>builder().code(2000).data(identity).build());

        LoginResponse loginResponse = new LoginResponse("jwt-1", 9, "octocat", "o@example.com", 0, "/a.png");
        when(loginService.login(eq("github"), eq(identity))).thenReturn(loginResponse);
        when(loginService.createLoginTicket(loginResponse)).thenReturn("ticket-xyz");
        when(loginService.consumeStateRedirect("github", "s1")).thenReturn("/notes?courseId=3&page=2");

        String location = mvc.perform(get("/api/oauth/callback/github")
                        .param("code", "c1")
                        .param("state", "s1"))
                .andExpect(status().is3xxRedirection())
                .andReturn()
                .getResponse()
                .getHeader("Location");

        var queryParams = UriComponentsBuilder.fromUriString(location).build().getQueryParams();
        assertEquals("ticket-xyz", queryParams.getFirst("ticket"));
        assertEquals("/notes?courseId=3&page=2",
                UriUtils.decode(queryParams.getFirst("redirect"), StandardCharsets.UTF_8));

        ArgumentCaptor<AuthCallback> callbackCaptor = ArgumentCaptor.forClass(AuthCallback.class);
        verify(githubStrategy).login(callbackCaptor.capture());
        assertEquals("c1", callbackCaptor.getValue().getCode());
        assertEquals("s1", callbackCaptor.getValue().getState());
        verify(loginService).consumeStateRedirect("github", "s1");
    }

    @Test
    void callbackRedirectsToFrontendWithErrorWhenStrategyFailsWithoutTouchingLocalLogin() throws Exception {
        when(githubStrategy.login(any(AuthCallback.class)))
                .thenReturn(AuthResponse.<AuthUser>builder().code(5009).msg("Illegal state [state]").build());

        String location = mvc.perform(get("/api/oauth/callback/github")
                        .param("code", "c1")
                        .param("state", "forged"))
                .andExpect(status().is3xxRedirection())
                .andReturn()
                .getResponse()
                .getHeader("Location");

        String decodedLocation = UriUtils.decode(location, StandardCharsets.UTF_8);
        assertTrue(decodedLocation.startsWith("http://localhost:5173/oauth/callback?error="));
        assertTrue(decodedLocation.contains(OAUTH_LOGIN_FAILED_PREFIX + "Illegal state [state]"));

        ArgumentCaptor<AuthCallback> callbackCaptor = ArgumentCaptor.forClass(AuthCallback.class);
        verify(githubStrategy).login(callbackCaptor.capture());
        assertEquals("c1", callbackCaptor.getValue().getCode());
        assertEquals("forged", callbackCaptor.getValue().getState());
        verify(loginService, never()).login(any(), any());
    }

    @Test
    void exchangeUsesProviderAgnosticEndpointAndRemovedGithubAlias() throws Exception {
        LoginResponse loginResponse = new LoginResponse("jwt-1", 9, "octocat", "o@example.com", 0, "/a.png");
        when(loginService.exchangeLoginTicket("t-1")).thenReturn(loginResponse);

        mvc.perform(post("/api/oauth/exchange").param("ticket", "t-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(1))
                .andExpect(jsonPath("$.data.token").value("jwt-1"))
                .andExpect(jsonPath("$.data.userId").value(9));

        mvc.perform(post("/api/oauth/exchange/github").param("ticket", "t-1"))
                .andExpect(jsonPath("$.code").value(0));
    }

    @Test
    void exchangeSurfacesExpiredOrReusedTicketFailure() throws Exception {
        when(loginService.exchangeLoginTicket("used"))
                .thenThrow(new BusinessException("第三方登录凭证已失效，请重新登录"));

        mvc.perform(post("/api/oauth/exchange").param("ticket", "used"))
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.message").value("第三方登录凭证已失效，请重新登录"));
    }
}

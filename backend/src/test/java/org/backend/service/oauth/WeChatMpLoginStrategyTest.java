package org.backend.service.oauth;

import me.chanjar.weixin.common.api.WxConsts;
import me.chanjar.weixin.common.bean.oauth2.WxOAuth2AccessToken;
import me.chanjar.weixin.common.service.WxOAuth2Service;
import me.chanjar.weixin.mp.api.WxMpService;
import me.zhyd.oauth.model.AuthCallback;
import me.zhyd.oauth.model.AuthResponse;
import me.zhyd.oauth.model.AuthUser;
import org.backend.properties.WeChatMpProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WeChatMpLoginStrategyTest {

    private Map<String, String> redisStore;
    private StringRedisTemplate redisTemplate;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        redisStore = new ConcurrentHashMap<>();
        redisTemplate = mock(StringRedisTemplate.class);
        ValueOperations<String, String> ops = mock(ValueOperations.class);
        when(redisTemplate.opsForValue()).thenReturn(ops);
        doAnswer(inv -> {
            redisStore.put(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(ops).set(anyString(), anyString(), anyLong(), any(TimeUnit.class));
        when(ops.get(anyString())).thenAnswer(inv -> redisStore.get(inv.getArgument(0)));
        when(ops.getAndDelete(anyString())).thenAnswer(inv -> redisStore.remove(inv.getArgument(0)));
    }

    @Test
    @DisplayName("provider 为 wechat_mp 且仅在配置 appId 后启用")
    void providerAndEnabledState() {
        WxMpService wxMpService = mock(WxMpService.class);
        WeChatMpProperties properties = new WeChatMpProperties();

        WeChatMpLoginStrategy strategy = new WeChatMpLoginStrategy(wxMpService, properties, redisTemplate);
        assertEquals("wechat_mp", strategy.provider());
        assertFalse(strategy.isEnabled());

        properties.setAppId("wx1234567890");
        assertTrue(strategy.isEnabled());
    }

    @Test
    @DisplayName("authorize 生成回调地址并在 Redis 缓存按 wechat_mp 隔离的 state")
    void authorizeBuildsWeChatMpCallbackUrlAndCachesState() {
        WxMpService wxMpService = mock(WxMpService.class);
        WxOAuth2Service oauth2Service = mock(WxOAuth2Service.class);
        when(wxMpService.getOAuth2Service()).thenReturn(oauth2Service);

        WeChatMpProperties properties = new WeChatMpProperties();
        properties.setBackendUrl("https://mp.example.com/");
        String expectedRedirectUri = "https://mp.example.com/api/oauth/callback/wechat_mp";
        when(oauth2Service.buildAuthorizationUrl(expectedRedirectUri, WxConsts.OAuth2Scope.SNSAPI_BASE, "s1"))
                .thenReturn("https://open.weixin.qq.com/connect/oauth2/authorize?state=s1");

        WeChatMpLoginStrategy strategy = new WeChatMpLoginStrategy(wxMpService, properties, redisTemplate);
        String url = strategy.authorize("s1");

        assertTrue(url.contains("state=s1"));
        assertEquals("s1", redisStore.get("oauth:state:wechat_mp:s1"));
        verify(oauth2Service).buildAuthorizationUrl(expectedRedirectUri, WxConsts.OAuth2Scope.SNSAPI_BASE, "s1");
    }

    @Test
    @DisplayName("login 校验 code 与一次性 state，有效 state 仅可使用一次且拒绝重放或伪造")
    void loginValidatesCodeAndSingleUseState() throws Exception {
        WxMpService wxMpService = mock(WxMpService.class);
        WxOAuth2Service oauth2Service = mock(WxOAuth2Service.class);
        when(wxMpService.getOAuth2Service()).thenReturn(oauth2Service);

        WeChatMpProperties properties = new WeChatMpProperties();
        properties.setBackendUrl("https://mp.example.com");
        WeChatMpLoginStrategy strategy = new WeChatMpLoginStrategy(wxMpService, properties, redisTemplate);

        AuthResponse<AuthUser> missingCodeResp = strategy.login(AuthCallback.builder().code(" ").state("s1").build());
        assertFalse(missingCodeResp.ok());

        redisStore.put("oauth:state:github:other-state", "other-state");
        AuthResponse<AuthUser> crossProviderResp = strategy.login(
                AuthCallback.builder().code("valid_code").state("other-state").build());
        assertFalse(crossProviderResp.ok());

        AuthResponse<AuthUser> forgedStateResp = strategy.login(
                AuthCallback.builder().code("valid_code").state("forged").build());
        assertFalse(forgedStateResp.ok());
        verify(oauth2Service, never()).getAccessToken(anyString());

        when(oauth2Service.buildAuthorizationUrl(
                "https://mp.example.com/api/oauth/callback/wechat_mp",
                WxConsts.OAuth2Scope.SNSAPI_BASE,
                "mp-state-1"))
                .thenReturn("https://open.weixin.qq.com/connect/oauth2/authorize?state=mp-state-1");
        strategy.authorize("mp-state-1");

        WxOAuth2AccessToken token = new WxOAuth2AccessToken();
        token.setOpenId("openid_abcdef123456");
        token.setAccessToken("acc_token");
        token.setRefreshToken("ref_token");
        token.setExpiresIn(7200);
        token.setScope("snsapi_base");
        when(oauth2Service.getAccessToken("valid_code")).thenReturn(token);

        AuthResponse<AuthUser> successResp = strategy.login(
                AuthCallback.builder().code("valid_code").state("mp-state-1").build());
        assertTrue(successResp.ok());
        assertNotNull(successResp.getData());
        assertEquals("openid_abcdef123456", successResp.getData().getUuid());
        assertEquals("wechat_mp", successResp.getData().getSource());
        assertEquals("wx_ef123456", successResp.getData().getUsername());

        AuthResponse<AuthUser> replayResp = strategy.login(
                AuthCallback.builder().code("valid_code").state("mp-state-1").build());
        assertFalse(replayResp.ok());
        verify(oauth2Service, times(1)).getAccessToken("valid_code");
    }
}

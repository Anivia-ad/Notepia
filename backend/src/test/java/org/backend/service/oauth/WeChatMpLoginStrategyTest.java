package org.backend.service.oauth;

import me.chanjar.weixin.common.api.WxConsts;
import me.chanjar.weixin.common.bean.oauth2.WxOAuth2AccessToken;
import me.chanjar.weixin.common.service.WxOAuth2Service;
import me.chanjar.weixin.mp.api.WxMpService;
import me.zhyd.oauth.model.AuthCallback;
import me.zhyd.oauth.model.AuthResponse;
import me.zhyd.oauth.model.AuthUser;
import org.backend.properties.WeChatMpProperties;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WeChatMpLoginStrategyTest {

    @Test
    @DisplayName("provider 为 wechat_mp 且仅在配置 appId 后启用")
    void providerAndEnabledState() {
        WxMpService wxMpService = mock(WxMpService.class);
        WeChatMpProperties properties = new WeChatMpProperties();

        WeChatMpLoginStrategy strategy = new WeChatMpLoginStrategy(wxMpService, properties);
        assertEquals("wechat_mp", strategy.provider());
        assertFalse(strategy.isEnabled());

        properties.setAppId("wx1234567890");
        assertTrue(strategy.isEnabled());
    }

    @Test
    @DisplayName("authorize 生成的回调地址指向 /api/oauth/callback/wechat_mp")
    void authorizeBuildsWeChatMpCallbackUrl() {
        WxMpService wxMpService = mock(WxMpService.class);
        WxOAuth2Service oauth2Service = mock(WxOAuth2Service.class);
        when(wxMpService.getOAuth2Service()).thenReturn(oauth2Service);

        WeChatMpProperties properties = new WeChatMpProperties();
        properties.setBackendUrl("https://mp.example.com/");
        String expectedRedirectUri = "https://mp.example.com/api/oauth/callback/wechat_mp";
        when(oauth2Service.buildAuthorizationUrl(expectedRedirectUri, WxConsts.OAuth2Scope.SNSAPI_BASE, "s1"))
                .thenReturn("https://open.weixin.qq.com/connect/oauth2/authorize?state=s1");

        WeChatMpLoginStrategy strategy = new WeChatMpLoginStrategy(wxMpService, properties);
        String url = strategy.authorize("s1");

        assertTrue(url.contains("state=s1"));
        verify(oauth2Service).buildAuthorizationUrl(expectedRedirectUri, WxConsts.OAuth2Scope.SNSAPI_BASE, "s1");
    }

    @Test
    @DisplayName("login 缺少 code 返回失败，换取 openId 成功后返回 source=wechat_mp 的 AuthUser")
    void loginHandlesMissingCodeAndSuccess() throws Exception {
        WxMpService wxMpService = mock(WxMpService.class);
        WxOAuth2Service oauth2Service = mock(WxOAuth2Service.class);
        when(wxMpService.getOAuth2Service()).thenReturn(oauth2Service);

        WeChatMpProperties properties = new WeChatMpProperties();
        WeChatMpLoginStrategy strategy = new WeChatMpLoginStrategy(wxMpService, properties);

        AuthResponse<AuthUser> missingCodeResp = strategy.login(AuthCallback.builder().code(" ").build());
        assertFalse(missingCodeResp.ok());

        WxOAuth2AccessToken token = new WxOAuth2AccessToken();
        token.setOpenId("openid_abcdef123456");
        token.setAccessToken("acc_token");
        token.setRefreshToken("ref_token");
        token.setExpiresIn(7200);
        token.setScope("snsapi_base");
        when(oauth2Service.getAccessToken("valid_code")).thenReturn(token);

        AuthResponse<AuthUser> successResp = strategy.login(AuthCallback.builder().code("valid_code").build());
        assertTrue(successResp.ok());
        assertNotNull(successResp.getData());
        assertEquals("openid_abcdef123456", successResp.getData().getUuid());
        assertEquals("wechat_mp", successResp.getData().getSource());
        assertEquals("wx_ef123456", successResp.getData().getUsername());
    }
}

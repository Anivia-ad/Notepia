package org.backend.service.oauth;

import cn.hutool.core.util.StrUtil;
import me.chanjar.weixin.common.api.WxConsts;
import me.chanjar.weixin.common.bean.oauth2.WxOAuth2AccessToken;
import me.chanjar.weixin.common.error.WxErrorException;
import me.chanjar.weixin.mp.api.WxMpService;
import me.zhyd.oauth.enums.AuthResponseStatus;
import me.zhyd.oauth.model.AuthCallback;
import me.zhyd.oauth.model.AuthResponse;
import me.zhyd.oauth.model.AuthToken;
import me.zhyd.oauth.model.AuthUser;
import org.backend.properties.WeChatMpProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * 微信公众号（MP）网页授权（OAuth2）登录策略实现。
 * 接入系统的多平台 OAuth 策略体系，复用 OAuthLoginService 进行账号绑定与 ticket 签发。
 */
@Component
public class WeChatMpLoginStrategy implements OAuthLoginStrategy {

    private static final Logger log = LoggerFactory.getLogger(WeChatMpLoginStrategy.class);
    public static final String PROVIDER = "wechat_mp";

    private final WxMpService wxMpService;
    private final WeChatMpProperties weChatMpProperties;

    @Autowired
    public WeChatMpLoginStrategy(WxMpService wxMpService, WeChatMpProperties weChatMpProperties) {
        this.wxMpService = wxMpService;
        this.weChatMpProperties = weChatMpProperties;
    }

    @Override
    public String provider() {
        return PROVIDER;
    }

    @Override
    public boolean isEnabled() {
        return weChatMpProperties != null && StrUtil.isNotBlank(weChatMpProperties.getAppId());
    }

    @Override
    public String authorize(String state) {
        // 回调指向 OAuthController 的标准回调地址：/api/oauth/callback/wechat_mp
        String redirectUri = trimTrailingSlash(weChatMpProperties.getBackendUrl()) + "/api/oauth/callback/" + PROVIDER;
        String authUrl = wxMpService.getOAuth2Service()
                .buildAuthorizationUrl(redirectUri, WxConsts.OAuth2Scope.SNSAPI_BASE, state);
        log.info("生成微信公众号网页 OAuth 授权地址: redirectUri={}", redirectUri);
        return authUrl;
    }

    @Override
    public AuthResponse<AuthUser> login(AuthCallback callback) {
        String code = callback != null ? callback.getCode() : null;
        log.info("开始处理微信公众号网页 OAuth 授权回调");

        if (StrUtil.isBlank(code)) {
            return AuthResponse.<AuthUser>builder()
                    .code(AuthResponseStatus.ILLEGAL_REQUEST.getCode())
                    .msg("缺少微信公众号网页授权 code")
                    .build();
        }

        try {
            // 通过 code 换取公众号用户的 openid 和 access_token
            WxOAuth2AccessToken token = wxMpService.getOAuth2Service().getAccessToken(code);
            String openId = token.getOpenId();
            log.info("微信公众号网页 OAuth 授权成功获取 openId: {}", openId);

            AuthToken authToken = AuthToken.builder()
                    .accessToken(token.getAccessToken())
                    .refreshToken(token.getRefreshToken())
                    .expireIn(token.getExpiresIn())
                    .openId(openId)
                    .scope(token.getScope())
                    .build();

            // 构造统一 AuthUser 实体，uuid 即为公众号 openid
            AuthUser user = AuthUser.builder()
                    .uuid(openId)
                    .username("wx_" + (openId.length() > 8 ? openId.substring(openId.length() - 8) : openId))
                    .nickname("微信用户")
                    .source(PROVIDER)
                    .token(authToken)
                    .build();

            return AuthResponse.<AuthUser>builder()
                    .code(AuthResponseStatus.SUCCESS.getCode())
                    .data(user)
                    .build();
        } catch (WxErrorException e) {
            log.error("微信公众号网页 OAuth code 换取 openId 失败: errCode={}, errMsg={}",
                    e.getError().getErrorCode(), e.getError().getErrorMsg(), e);
            return AuthResponse.<AuthUser>builder()
                    .code(e.getError().getErrorCode())
                    .msg(e.getError().getErrorMsg())
                    .build();
        }
    }

    private String trimTrailingSlash(String url) {
        if (url != null && url.endsWith("/")) {
            return url.substring(0, url.length() - 1);
        }
        return url == null ? "" : url;
    }
}

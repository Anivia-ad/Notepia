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
import org.springframework.data.redis.core.StringRedisTemplate;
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
    private final RedisAuthStateCache authStateCache;

    @Autowired
    public WeChatMpLoginStrategy(WxMpService wxMpService,
                                 WeChatMpProperties weChatMpProperties,
                                 StringRedisTemplate stringRedisTemplate) {
        this.wxMpService = wxMpService;
        this.weChatMpProperties = weChatMpProperties;
        this.authStateCache = new RedisAuthStateCache(stringRedisTemplate, PROVIDER);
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
        if (StrUtil.isNotBlank(state)) {
            authStateCache.cache(state, state);
        }
        String redirectUri = trimTrailingSlash(weChatMpProperties.getBackendUrl()) + "/api/oauth/callback/" + PROVIDER;
        String authUrl = wxMpService.getOAuth2Service()
                .buildAuthorizationUrl(redirectUri, WxConsts.OAuth2Scope.SNSAPI_BASE, state);
        log.info("生成微信公众号网页 OAuth 授权地址: redirectUri={}", redirectUri);
        return authUrl;
    }

    @Override
    public AuthResponse<AuthUser> login(AuthCallback callback) {
        String code = callback != null ? callback.getCode() : null;
        String state = callback != null ? callback.getState() : null;
        log.info("开始处理微信公众号网页 OAuth 授权回调");

        if (StrUtil.isBlank(code)) {
            return failureResponse(AuthResponseStatus.ILLEGAL_REQUEST.getCode(), "缺少微信公众号网页授权 code");
        }
        if (!authStateCache.containsKey(state)) {
            return failureResponse(AuthResponseStatus.ILLEGAL_REQUEST.getCode(), "Illegal state [" + state + "]");
        }

        try {
            WxOAuth2AccessToken token = wxMpService.getOAuth2Service().getAccessToken(code);
            return buildSuccessResponse(token);
        } catch (WxErrorException e) {
            log.error("微信公众号网页 OAuth code 换取 openId 失败: errCode={}, errMsg={}",
                    e.getError().getErrorCode(), e.getError().getErrorMsg(), e);
            return failureResponse(e.getError().getErrorCode(), e.getError().getErrorMsg());
        }
    }

    private AuthResponse<AuthUser> buildSuccessResponse(WxOAuth2AccessToken token) {
        String openId = token.getOpenId();
        log.info("微信公众号网页 OAuth 授权成功获取 openId: {}", openId);

        AuthToken authToken = AuthToken.builder()
                .accessToken(token.getAccessToken())
                .refreshToken(token.getRefreshToken())
                .expireIn(token.getExpiresIn())
                .openId(openId)
                .scope(token.getScope())
                .build();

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
    }

    private AuthResponse<AuthUser> failureResponse(int code, String message) {
        return AuthResponse.<AuthUser>builder()
                .code(code)
                .msg(message)
                .build();
    }

    private String trimTrailingSlash(String url) {
        if (url != null && url.endsWith("/")) {
            return url.substring(0, url.length() - 1);
        }
        return url == null ? "" : url;
    }
}

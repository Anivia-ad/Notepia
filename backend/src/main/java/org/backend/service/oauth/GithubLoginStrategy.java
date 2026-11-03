package org.backend.service.oauth;

import cn.hutool.core.util.StrUtil;
import me.zhyd.oauth.config.AuthConfig;
import me.zhyd.oauth.model.AuthCallback;
import me.zhyd.oauth.model.AuthResponse;
import me.zhyd.oauth.model.AuthUser;
import me.zhyd.oauth.request.AuthGithubRequest;
import org.backend.properties.OAuthProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriComponentsBuilder;

@Component
public class GithubLoginStrategy implements OAuthLoginStrategy {

    public static final String PROVIDER = "github";

    /** 退出本站后再次点击 GitHub 登录时强制进入账号选择页，避免被 GitHub 会话静默跳回。 */
    private static final String PROMPT_SELECT_ACCOUNT = "select_account";

    private final AuthGithubRequest request;

    @Autowired
    public GithubLoginStrategy(OAuthProperties oauthProperties, StringRedisTemplate stringRedisTemplate) {
        OAuthProperties.Github github = oauthProperties == null ? null : oauthProperties.getGithub();
        if (github != null && StrUtil.isAllNotBlank(github.getClientId(), github.getClientSecret(), github.getRedirectUri())) {
            this.request = new AuthGithubRequest(AuthConfig.builder()
                    .clientId(github.getClientId())
                    .clientSecret(github.getClientSecret())
                    .redirectUri(github.getRedirectUri())
                    .build(), new RedisAuthStateCache(stringRedisTemplate, PROVIDER));
        } else {
            this.request = null;
        }
    }

    public GithubLoginStrategy(AuthGithubRequest request) {
        this.request = request;
    }

    @Override
    public String provider() {
        return PROVIDER;
    }

    @Override
    public boolean isEnabled() {
        return request != null;
    }
    @Override
    public String authorize(String state) {
        return UriComponentsBuilder
                .fromUriString(request.authorize(state))
                .queryParam("prompt", PROMPT_SELECT_ACCOUNT)
                .build(true)
                .toUriString();
    }

    @Override
    public AuthResponse<AuthUser> login(AuthCallback callback) {
        return request.login(callback);
    }
}

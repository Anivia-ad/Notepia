package org.backend.service.oauth;

import static org.backend.constant.MessageConstant.OAUTH_LOGIN_FAILED_PREFIX;

import cn.hutool.core.util.StrUtil;
import me.zhyd.oauth.model.AuthCallback;
import me.zhyd.oauth.model.AuthResponse;
import me.zhyd.oauth.model.AuthUser;
import org.backend.exception.BusinessException;

/**
 * 第三方平台登录策略：只封装平台授权地址生成与回调认证的差异。
 * 本地账号映射、JWT 签发与 ticket 交换由 {@link org.backend.service.OAuthLoginService} 统一负责。
 * 实现会作为共享 Bean 被并发调用，不能保存当前请求的 callback、state 或用户身份。
 */
public interface OAuthLoginStrategy {

    /**
     * 显式声明平台标识（如 "github"、"google"），不依赖类名或 Bean 名推断。
     */
    String provider();

    /**
     * 当前平台客户端凭证与回调地址是否配置完整并启用。
     */
    default boolean isEnabled() {
        return true;
    }

    String authorize(String state);

    AuthResponse<AuthUser> login(AuthCallback callback);

    default AuthUser executeLogin(AuthCallback callback) {
        AuthResponse<AuthUser> response = login(callback);
        if (response == null || !response.ok() || response.getData() == null) {
            String msg = response != null && StrUtil.isNotBlank(response.getMsg())
                    ? response.getMsg()
                    : "平台认证未通过";
            throw new BusinessException(OAUTH_LOGIN_FAILED_PREFIX + msg);
        }
        return response.getData();
    }
}

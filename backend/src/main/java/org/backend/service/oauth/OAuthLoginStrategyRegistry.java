package org.backend.service.oauth;

import static org.backend.constant.MessageConstant.OAUTH_PROVIDER_UNSUPPORTED;

import org.backend.exception.BusinessException;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * 按 provider 查找已启用的登录策略。只负责平台选择，策略执行由 {@link OAuthLoginStrategy} 完成。
 */
public final class OAuthLoginStrategyRegistry {

    private final Map<String, OAuthLoginStrategy> strategies;

    private OAuthLoginStrategyRegistry(Map<String, OAuthLoginStrategy> strategies) {
        this.strategies = Map.copyOf(strategies);
    }

    public static Builder builder() {
        return new Builder();
    }

    public OAuthLoginStrategy getStrategy(String provider) {
        OAuthLoginStrategy strategy = (provider == null || provider.isBlank())
                ? null
                : strategies.get(normalizeProvider(provider));
        if (strategy == null) {
            throw new BusinessException(OAUTH_PROVIDER_UNSUPPORTED);
        }
        return strategy;
    }

    public Set<String> enabledProviders() {
        return strategies.keySet();
    }

    public static final class Builder {

        private final Map<String, OAuthLoginStrategy> strategies = new LinkedHashMap<>();

        private Builder() {
        }

        public Builder register(OAuthLoginStrategy strategy) {
            if (strategy == null) {
                throw new IllegalArgumentException("OAuth 登录策略不能为空");
            }
            return register(strategy.provider(), strategy);
        }

        public Builder register(String provider, OAuthLoginStrategy strategy) {
            if (provider == null || provider.isBlank()) {
                throw new IllegalArgumentException("OAuth provider 标识不能为空");
            }
            String normalized = normalizeProvider(provider);
            if (strategy == null) {
                throw new IllegalArgumentException("OAuth provider " + normalized + " 的登录策略不能为空");
            }
            if (strategies.putIfAbsent(normalized, strategy) != null) {
                throw new IllegalStateException("重复注册的 OAuth provider：" + normalized);
            }
            return this;
        }

        public OAuthLoginStrategyRegistry build() {
            return new OAuthLoginStrategyRegistry(strategies);
        }
    }

    private static String normalizeProvider(String provider) {
        return provider.trim().toLowerCase(Locale.ROOT);
    }
}

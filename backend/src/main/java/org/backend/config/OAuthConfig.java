package org.backend.config;

import lombok.extern.slf4j.Slf4j;
import org.backend.service.oauth.OAuthLoginStrategy;
import org.backend.service.oauth.OAuthLoginStrategyRegistry;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

/**
 * 自动收集容器中所有 {@link OAuthLoginStrategy} 实现并按 {@link OAuthLoginStrategy#provider()} 注册。
 * 后续新增平台只需新增实现类并声明为 Spring Bean，无需修改本配置类。
 */
@Slf4j
@Configuration
public class OAuthConfig {

    @Bean
    public OAuthLoginStrategyRegistry oauthLoginStrategyRegistry(List<OAuthLoginStrategy> strategies) {
        OAuthLoginStrategyRegistry.Builder builder = OAuthLoginStrategyRegistry.builder();
        if (strategies != null) {
            for (OAuthLoginStrategy strategy : strategies) {
                if (strategy != null && strategy.isEnabled()) {
                    builder.register(strategy);
                }
            }
        }
        OAuthLoginStrategyRegistry registry = builder.build();
        log.info("已启用的第三方登录平台：{}", registry.enabledProviders());
        return registry;
    }
}

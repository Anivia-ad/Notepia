package org.backend.config;

import me.zhyd.oauth.cache.AuthStateCache;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;
import org.springframework.data.redis.core.StringRedisTemplate;

import java.time.Duration;
import java.util.concurrent.TimeUnit;

@Configuration
public class OAuthConfig {

    private static final String OAUTH_STATE_KEY_PREFIX = "oauth:state:";
    private static final Duration OAUTH_STATE_TTL = Duration.ofMinutes(10);

    @Bean
    @Lazy
    public AuthStateCache authStateCache(StringRedisTemplate stringRedisTemplate) {
        return new AuthStateCache() {
            @Override
            public void cache(String key, String value) {
                cache(key, value, OAUTH_STATE_TTL.toMillis());
            }

            @Override
            public void cache(String key, String value, long timeout) {
                stringRedisTemplate.opsForValue().set(redisKey(key), value, timeout, TimeUnit.MILLISECONDS);
            }

            @Override
            public String get(String key) {
                return stringRedisTemplate.opsForValue().get(redisKey(key));
            }

            @Override
            public boolean containsKey(String key) {
                String value = stringRedisTemplate.opsForValue().getAndDelete(redisKey(key));
                return key.equals(value);
            }

            private String redisKey(String state) {
                return OAUTH_STATE_KEY_PREFIX + state;
            }
        };
    }
}
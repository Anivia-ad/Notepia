package org.backend.service.oauth;

import me.zhyd.oauth.cache.AuthStateCache;
import org.springframework.data.redis.core.StringRedisTemplate;

import java.time.Duration;
import java.util.concurrent.TimeUnit;

/**
 * 按平台隔离命名空间的 JustAuth state 缓存：key 为 {@code oauth:state:<provider>:<state>}，
 * 回调只能消费本平台发起时写入的 state，且通过 getAndDelete 原子消费，只能使用一次。
 */
public class RedisAuthStateCache implements AuthStateCache {

    private static final String KEY_PREFIX = "oauth:state:";
    private static final Duration STATE_TTL = Duration.ofMinutes(10);

    private final StringRedisTemplate stringRedisTemplate;
    private final String providerKeyPrefix;

    public RedisAuthStateCache(StringRedisTemplate stringRedisTemplate, String provider) {
        this.stringRedisTemplate = stringRedisTemplate;
        this.providerKeyPrefix = KEY_PREFIX + provider + ":";
    }

    @Override
    public void cache(String key, String value) {
        cache(key, value, STATE_TTL.toMillis());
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
        if (key == null || key.isBlank()) {
            return false;
        }
        String value = stringRedisTemplate.opsForValue().getAndDelete(redisKey(key));
        return key.equals(value);
    }

    private String redisKey(String state) {
        return providerKeyPrefix + state;
    }
}

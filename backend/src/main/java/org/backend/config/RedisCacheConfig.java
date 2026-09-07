package org.backend.config;

import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.cache.RedisCacheConfiguration;
import org.springframework.data.redis.cache.RedisCacheManager;
import org.springframework.data.redis.cache.RedisCacheWriter;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.serializer.RedisSerializationContext;
import org.springframework.data.redis.serializer.RedisSerializer;
import org.springframework.data.redis.serializer.StringRedisSerializer;

import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Redis 和 Spring Cache 配置类
 */
@Configuration
@EnableCaching
public class RedisCacheConfig {


    /**
     * 配置 RedisTemplate，用于直接操作 Redis
     */
    @Bean
    public RedisTemplate<String, Object> redisTemplate(RedisConnectionFactory connectionFactory) {
        RedisTemplate<String, Object> template = new RedisTemplate<>();
        template.setConnectionFactory(connectionFactory);

        // 使用 StringRedisSerializer 来序列化和反序列化 redis 的 key
        StringRedisSerializer stringSerializer = new StringRedisSerializer();

        // key 采用 String 的序列化方式
        template.setKeySerializer(stringSerializer);
        // hash 的 key 也采用 String 的序列化方式
        template.setHashKeySerializer(stringSerializer);

        // value 和 hash value 使用官方推荐的 JSON 序列化器
        RedisSerializer<Object> jsonSerializer = RedisSerializer.json();
        template.setValueSerializer(jsonSerializer);
        template.setHashValueSerializer(jsonSerializer);

        template.afterPropertiesSet();

        return template;
    }


    /**
     * 配置 CacheManager，设置缓存过期时间等参数
     */
    @Bean
    public CacheManager cacheManager(RedisConnectionFactory connectionFactory) {


        RedisSerializer<Object> jsonSerializer = RedisSerializer.json();

        RedisCacheConfiguration defaultConfig = RedisCacheConfiguration.defaultCacheConfig()
                .entryTtl(Duration.ofMinutes(5))  // 默认缓存过期时间 5分钟
                .serializeKeysWith(RedisSerializationContext.SerializationPair.fromSerializer(new StringRedisSerializer()))
                .serializeValuesWith(RedisSerializationContext.SerializationPair.fromSerializer(jsonSerializer))
                .disableCachingNullValues();  // 不缓存 null 值
        Map<String, RedisCacheConfiguration> cacheConfigs = new HashMap<>();

        cacheConfigs.put("course", defaultConfig.entryTtl(randomTtl(30, 300)));
        cacheConfigs.put("adminStats", defaultConfig.entryTtl(randomTtl(3, 60)));
        cacheConfigs.put("note:list", defaultConfig.entryTtl(randomTtl(5, 120)));
        cacheConfigs.put("note:search", defaultConfig.entryTtl(randomTtl(5, 120)));
        cacheConfigs.put("note:comments", defaultConfig.entryTtl(randomTtl(3, 60)));
        cacheConfigs.put("user:stats", defaultConfig.entryTtl(randomTtl(5, 120)));
        cacheConfigs.put("user:notes", defaultConfig.entryTtl(randomTtl(5, 120)));
        cacheConfigs.put("user:collections", defaultConfig.entryTtl(randomTtl(10, 180)));
        cacheConfigs.put("admin:comment:list", defaultConfig.entryTtl(randomTtl(3, 60)));
        cacheConfigs.put("admin:comment:noteTitles", defaultConfig.entryTtl(randomTtl(10, 180)));
        return RedisCacheManager.builder(connectionFactory)
                .cacheDefaults(defaultConfig)
                .withInitialCacheConfigurations(cacheConfigs)
                .build();
    }

    /**
     * 随机 TTL 工具方法
     *
     * @param baseMinutes
     * @param randomSeconds
     * @return
     */
    private RedisCacheWriter.TtlFunction randomTtl(long baseMinutes, long randomSeconds) {
        return (key, value) -> {
            long jitter = ThreadLocalRandom.current().nextLong(randomSeconds + 1);
            return Duration.ofMinutes(baseMinutes).plusSeconds(jitter);
        };
    }
}

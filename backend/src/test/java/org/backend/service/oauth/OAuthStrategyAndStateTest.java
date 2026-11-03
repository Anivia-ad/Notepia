package org.backend.service.oauth;

import static org.backend.constant.MessageConstant.OAUTH_LOGIN_FAILED_PREFIX;
import static org.backend.constant.MessageConstant.OAUTH_PROVIDER_UNSUPPORTED;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;

import me.zhyd.oauth.config.AuthConfig;
import me.zhyd.oauth.model.AuthCallback;
import me.zhyd.oauth.model.AuthResponse;
import me.zhyd.oauth.model.AuthUser;
import me.zhyd.oauth.request.AuthGithubRequest;
import org.backend.exception.BusinessException;
import org.junit.jupiter.api.Test;
import org.backend.config.OAuthConfig;
import org.backend.properties.OAuthProperties;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

class OAuthStrategyAndStateTest {

    @Test
    void githubAuthorizeAppendsSelectAccountAndCachesProviderNamespacedState() {
        Map<String, String> redisStore = new ConcurrentHashMap<>();
        StringRedisTemplate redisTemplate = stubRedisTemplate(redisStore);

        AuthGithubRequest request = new AuthGithubRequest(AuthConfig.builder()
                .clientId("cid")
                .clientSecret("csecret")
                .redirectUri("http://localhost:8080/api/oauth/callback/github")
                .build(), new RedisAuthStateCache(redisTemplate, GithubLoginStrategy.PROVIDER));

        OAuthLoginStrategy strategy = new GithubLoginStrategy(request);
        String url = strategy.authorize("state-123");

        assertTrue(url.contains("state=state-123"));
        assertTrue(url.contains("prompt=select_account"));
        assertEquals("state-123", redisStore.get("oauth:state:github:state-123"));
    }

    @Test
    void stateCacheIsolatesProvidersConsumesOnceAndValidatesTtlAndNullState() {
        Map<String, String> redisStore = new ConcurrentHashMap<>();
        StringRedisTemplate redisTemplate = stubRedisTemplate(redisStore);
        ValueOperations<String, String> ops = redisTemplate.opsForValue();

        RedisAuthStateCache githubCache = new RedisAuthStateCache(redisTemplate, "github");
        RedisAuthStateCache googleCache = new RedisAuthStateCache(redisTemplate, "google");

        githubCache.cache("shared-state", "shared-state");
        verify(ops).set(eq("oauth:state:github:shared-state"), eq("shared-state"), eq(600000L), eq(TimeUnit.MILLISECONDS));

        assertFalse(githubCache.containsKey(null));
        assertFalse(githubCache.containsKey(""));
        assertFalse(githubCache.containsKey("   "));

        // 跨平台回调不能消费其他平台写入的 state，且不会误删原平台 state
        assertFalse(googleCache.containsKey("shared-state"));
        assertTrue(githubCache.containsKey("shared-state"));
        // 同一平台二次消费被拒绝
        assertFalse(githubCache.containsKey("shared-state"));
    }

    @Test
    void githubLoginRejectsCrossProviderOrExpiredStateBeforeNetworkCall() {
        Map<String, String> redisStore = new ConcurrentHashMap<>();
        StringRedisTemplate redisTemplate = stubRedisTemplate(redisStore);

        new RedisAuthStateCache(redisTemplate, "google").cache("google-state", "google-state");

        AuthGithubRequest githubRequest = new AuthGithubRequest(AuthConfig.builder()
                .clientId("cid")
                .clientSecret("csecret")
                .redirectUri("http://localhost:8080/api/oauth/callback/github")
                .build(), new RedisAuthStateCache(redisTemplate, GithubLoginStrategy.PROVIDER));

        OAuthLoginStrategy githubStrategy = new GithubLoginStrategy(githubRequest);
        AuthCallback callback = AuthCallback.builder().code("code-1").state("google-state").build();

        BusinessException ex = assertThrows(BusinessException.class, () -> githubStrategy.executeLogin(callback));
        assertTrue(ex.getMessage().startsWith(OAUTH_LOGIN_FAILED_PREFIX));
    }

    @Test
    void registryRejectsDuplicateAndUnknownProviders() {
        OAuthLoginStrategy noop = new OAuthLoginStrategy() {
            @Override
            public String provider() {
                return "github";
            }

            @Override
            public String authorize(String state) {
                return state;
            }

            @Override
            public AuthResponse<AuthUser> login(AuthCallback callback) {
                return AuthResponse.<AuthUser>builder().code(2000).build();
            }
        };

        OAuthLoginStrategyRegistry.Builder builder = OAuthLoginStrategyRegistry.builder()
                .register("github", noop);
        assertThrows(IllegalStateException.class, () -> builder.register("github", noop));

        OAuthLoginStrategyRegistry registry = builder.build();
        assertSame(noop, registry.getStrategy("github"));
        assertSame(noop, registry.getStrategy(" GitHub "));
        BusinessException ex = assertThrows(BusinessException.class, () -> registry.getStrategy("unknown"));
        assertEquals(OAUTH_PROVIDER_UNSUPPORTED, ex.getMessage());
    }

    @Test
    void oauthConfigAutoCollectsEnabledStrategiesAndSkipsDisabledOnes() {
        Map<String, String> redisStore = new ConcurrentHashMap<>();
        StringRedisTemplate redisTemplate = stubRedisTemplate(redisStore);
        OAuthConfig config = new OAuthConfig();

        OAuthProperties emptyProps = new OAuthProperties();
        emptyProps.setGithub(null);
        GithubLoginStrategy disabledGithub = new GithubLoginStrategy(emptyProps, redisTemplate);
        OAuthLoginStrategyRegistry emptyRegistry = config.oauthLoginStrategyRegistry(List.of(disabledGithub));
        assertTrue(emptyRegistry.enabledProviders().isEmpty());

        OAuthProperties validProps = new OAuthProperties();
        validProps.getGithub().setClientId("cid");
        validProps.getGithub().setClientSecret("csecret");
        validProps.getGithub().setRedirectUri("http://localhost:8080/api/oauth/callback/github");
        GithubLoginStrategy enabledGithub = new GithubLoginStrategy(validProps, redisTemplate);
        OAuthLoginStrategy googleStrategy = strategyReturning("google");
        OAuthLoginStrategyRegistry configuredRegistry = config.oauthLoginStrategyRegistry(List.of(enabledGithub, googleStrategy));
        assertTrue(configuredRegistry.enabledProviders().contains("github"));
        assertTrue(configuredRegistry.enabledProviders().contains("google"));
    }

    @Test
    void executeLoginHandlesNullStrategyResponseAndBlankErrorMessage() {
        OAuthLoginStrategy nullResponseStrategy = new OAuthLoginStrategy() {
            @Override
            public String provider() {
                return "github";
            }

            @Override
            public String authorize(String state) {
                return state;
            }

            @Override
            public AuthResponse<AuthUser> login(AuthCallback callback) {
                return null;
            }
        };

        BusinessException ex = assertThrows(BusinessException.class,
                () -> nullResponseStrategy.executeLogin(new AuthCallback()));
        assertEquals(OAUTH_LOGIN_FAILED_PREFIX + "平台认证未通过", ex.getMessage());
    }

    @Test
    void concurrentRegistryLookupsDoNotCrossContaminateStrategies() throws Exception {
        OAuthLoginStrategy github = strategyReturning("github");
        OAuthLoginStrategy google = strategyReturning("google");
        OAuthLoginStrategyRegistry registry = OAuthLoginStrategyRegistry.builder()
                .register("github", github)
                .register("google", google)
                .build();

        ExecutorService pool = Executors.newFixedThreadPool(8);
        try {
            List<Callable<Void>> tasks = new ArrayList<>();
            for (int i = 0; i < 64; i++) {
                final String provider = (i % 2 == 0) ? "github" : "google";
                final String state = "s-" + i;
                tasks.add(() -> {
                    OAuthLoginStrategy strat = registry.getStrategy(provider);
                    assertEquals(provider + ":" + state, strat.authorize(state));
                    AuthUser user = strat.executeLogin(AuthCallback.builder().state(state).build());
                    assertEquals(provider + ":" + state, user.getUuid());
                    return null;
                });
            }
            for (Future<Void> future : pool.invokeAll(tasks)) {
                future.get(5, TimeUnit.SECONDS);
            }
        } finally {
            pool.shutdownNow();
        }
    }

    private static OAuthLoginStrategy strategyReturning(String provider) {
        return new OAuthLoginStrategy() {
            @Override
            public String provider() {
                return provider;
            }

            @Override
            public String authorize(String state) {
                return provider + ":" + state;
            }

            @Override
            public AuthResponse<AuthUser> login(AuthCallback callback) {
                AuthUser user = AuthUser.builder().uuid(provider + ":" + callback.getState()).build();
                return AuthResponse.<AuthUser>builder().code(2000).data(user).build();
            }
        };
    }

    @SuppressWarnings("unchecked")
    private static StringRedisTemplate stubRedisTemplate(Map<String, String> store) {
        StringRedisTemplate template = mock(StringRedisTemplate.class);
        ValueOperations<String, String> ops = mock(ValueOperations.class);
        when(template.opsForValue()).thenReturn(ops);

        doAnswer(inv -> {
            store.put(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(ops).set(anyString(), anyString(), anyLong(), any(TimeUnit.class));

        when(ops.get(anyString())).thenAnswer(inv -> store.get(inv.getArgument(0)));
        when(ops.getAndDelete(anyString())).thenAnswer(inv -> store.remove(inv.getArgument(0)));
        return template;
    }
}

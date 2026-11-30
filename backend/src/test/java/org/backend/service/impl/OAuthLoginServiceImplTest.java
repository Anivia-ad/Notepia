package org.backend.service.impl;

import static org.backend.constant.MessageConstant.OAUTH_TICKET_EXPIRED;
import static org.backend.constant.MessageConstant.LOGIN_TICKET_REQUIRED;
import static org.backend.constant.MessageConstant.OAUTH_PROVIDER_REQUIRED;
import static org.backend.constant.MessageConstant.OAUTH_USER_ID_EMPTY;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import me.zhyd.oauth.model.AuthUser;
import org.backend.entity.User;
import org.backend.entity.UserOauthAccount;
import org.backend.exception.BusinessException;
import org.backend.mapper.UserMapper;
import org.backend.mapper.UserOauthAccountMapper;
import org.backend.utils.JwtUtils;
import org.backend.vo.LoginResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

class OAuthLoginServiceImplTest {

    private final UserOauthAccountMapper oauthAccountMapper = mock(UserOauthAccountMapper.class);
    private final UserMapper userMapper = mock(UserMapper.class);
    private final PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
    private final JwtUtils jwtUtils = mock(JwtUtils.class);
    private final Map<String, String> redisStore = new ConcurrentHashMap<>();
    private OAuthLoginServiceImpl service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);
        ValueOperations<String, String> ops = mock(ValueOperations.class);
        when(redisTemplate.opsForValue()).thenReturn(ops);
        doAnswer(inv -> {
            redisStore.put(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(ops).set(anyString(), anyString(), any(Duration.class));
        when(ops.getAndDelete(anyString())).thenAnswer(inv -> redisStore.remove(inv.getArgument(0)));

        when(passwordEncoder.encode(anyString())).thenReturn("encoded-random");
        when(jwtUtils.generateUserToken(anyMap())).thenReturn("user-jwt");

        service = new OAuthLoginServiceImpl(oauthAccountMapper, userMapper, passwordEncoder, jwtUtils, redisTemplate);
    }

    @Test
    void firstLoginCreatesStudentUserAndBinding() {
        doAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(101);
            return null;
        }).when(userMapper).insert(any(User.class));

        AuthUser identity = AuthUser.builder()
                .uuid("gh-100")
                .username("alice")
                .nickname("Alice")
                .email("alice@example.com")
                .avatar("https://avatars.example/a.png")
                .build();

        LoginResponse res = service.login("github", identity);

        assertEquals(101, res.getUserId());
        assertEquals(0, res.getRole());
        assertEquals("alice", res.getUsername());
        assertEquals("alice@example.com", res.getEmail());

        ArgumentCaptor<UserOauthAccount> bindingCaptor = ArgumentCaptor.forClass(UserOauthAccount.class);
        verify(oauthAccountMapper).insert(bindingCaptor.capture());
        assertEquals("github", bindingCaptor.getValue().getProvider());
        assertEquals("gh-100", bindingCaptor.getValue().getProviderUserId());
        assertEquals(101, bindingCaptor.getValue().getUserId());
    }

    @Test
    void repeatLoginOnSameProviderReusesLocalAccountAndSyncsProfile() {
        UserOauthAccount existingBinding = UserOauthAccount.builder()
                .userId(55)
                .provider("github")
                .providerUserId("gh-55")
                .build();
        when(oauthAccountMapper.findByProviderAndProviderUserId("github", "gh-55")).thenReturn(existingBinding);

        User existingUser = User.builder()
                .id(55)
                .username("oldname")
                .email("u55@example.com")
                .nickname("Old")
                .avatar("/images/default-avatar.png")
                .role(0)
                .build();
        when(userMapper.getUserById(55)).thenReturn(existingUser);

        AuthUser identity = AuthUser.builder()
                .uuid("gh-55")
                .username("newname")
                .nickname("New Nick")
                .avatar("https://avatars.example/new.png")
                .build();

        LoginResponse res = service.login("github", identity);

        assertEquals(55, res.getUserId());
        assertEquals("newname", res.getUsername());
        verify(userMapper, never()).insert(any());
        verify(oauthAccountMapper, never()).insert(any());
        verify(userMapper).updateOAuthProfile(existingUser);
    }

    @Test
    void sameProviderUserIdAndSameEmailAcrossProvidersNeverCrossBindsOrAutoMerges() {
        AtomicInteger idSeq = new AtomicInteger(200);
        doAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(idSeq.incrementAndGet());
            return null;
        }).when(userMapper).insert(any(User.class));

        // 模拟 github 已绑定 uuid="same-id"，且邮箱 shared@example.com 已被本地用户占用
        UserOauthAccount githubBinding = UserOauthAccount.builder()
                .userId(12)
                .provider("github")
                .providerUserId("same-id")
                .build();
        when(oauthAccountMapper.findByProviderAndProviderUserId("github", "same-id")).thenReturn(githubBinding);
        when(oauthAccountMapper.findByProviderAndProviderUserId("google", "same-id")).thenReturn(null);
        when(userMapper.countByEmail("shared@example.com")).thenReturn(1);
        // 同名已被占用，验证冲突后缀包含 provider
        when(userMapper.findByUsername("bob")).thenReturn(User.builder().id(12).username("bob").build());

        AuthUser googleIdentity = AuthUser.builder()
                .uuid("same-id")
                .username("bob")
                .email("shared@example.com")
                .build();

        LoginResponse res = service.login("google", googleIdentity);

        assertNotEquals(12, res.getUserId());
        assertNull(res.getEmail());
        assertTrue(res.getUsername().startsWith("bob_"));
        verify(userMapper, never()).getUserByEmail(anyString());

        ArgumentCaptor<UserOauthAccount> bindingCaptor = ArgumentCaptor.forClass(UserOauthAccount.class);
        verify(oauthAccountMapper).insert(bindingCaptor.capture());
        assertEquals("google", bindingCaptor.getValue().getProvider());
        assertEquals("same-id", bindingCaptor.getValue().getProviderUserId());
        assertEquals(res.getUserId(), bindingCaptor.getValue().getUserId());
    }

    @Test
    void loginTicketCanOnlyBeExchangedOnce() {
        LoginResponse original = new LoginResponse("jwt-token", 7, "alice", "a@example.com", 0, "/a.png");
        String ticket = service.createLoginTicket(original);

        LoginResponse exchanged = service.exchangeLoginTicket(ticket);
        assertEquals("jwt-token", exchanged.getToken());
        assertEquals(7, exchanged.getUserId());

        BusinessException ex = assertThrows(BusinessException.class, () -> service.exchangeLoginTicket(ticket));
        assertEquals(OAUTH_TICKET_EXPIRED, ex.getMessage());
    }

    @Test
    void loginValidatesBlankProviderAndNullOrEmptyIdentity() {
        AuthUser validUser = AuthUser.builder().uuid("gh-1").build();
        BusinessException providerEx = assertThrows(BusinessException.class, () -> service.login("  ", validUser));
        assertEquals(OAUTH_PROVIDER_REQUIRED, providerEx.getMessage());

        BusinessException nullIdentityEx = assertThrows(BusinessException.class, () -> service.login("github", null));
        assertEquals(OAUTH_USER_ID_EMPTY, nullIdentityEx.getMessage());

        AuthUser blankUuidUser = AuthUser.builder().uuid(" ").build();
        BusinessException emptyUuidEx = assertThrows(BusinessException.class, () -> service.login("github", blankUuidUser));
        assertEquals(OAUTH_USER_ID_EMPTY, emptyUuidEx.getMessage());
    }

    @Test
    void exchangeLoginTicketRejectsBlankTicket() {
        BusinessException ex = assertThrows(BusinessException.class, () -> service.exchangeLoginTicket("   "));
        assertEquals(LOGIN_TICKET_REQUIRED, ex.getMessage());
    }

    @Test
    void wechatMiniappFirstLoginCreatesStudentWithIsNewUserTrue() {
        doAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(301);
            return 1;
        }).when(userMapper).insert(any(User.class));

        AuthUser identity = AuthUser.builder()
                .uuid("miniapp-openid-12345678")
                .username("wxma_12345678")
                .nickname("微信用户")
                .source("wechat_miniapp")
                .build();

        LoginResponse res = service.login("wechat_miniapp", identity);

        assertEquals(301, res.getUserId());
        assertEquals(0, res.getRole());
        assertEquals(Boolean.TRUE, res.getIsNewUser());
        assertEquals("wxma_12345678", res.getUsername());
        assertEquals("微信用户", res.getNickname());
        assertEquals("/images/default-avatar.png", res.getAvatar());
        assertNull(res.getEmail());
        verify(userMapper, never()).countByEmail(anyString());

        ArgumentCaptor<UserOauthAccount> bindingCaptor = ArgumentCaptor.forClass(UserOauthAccount.class);
        verify(oauthAccountMapper).insert(bindingCaptor.capture());
        assertEquals("wechat_miniapp", bindingCaptor.getValue().getProvider());
        assertEquals("miniapp-openid-12345678", bindingCaptor.getValue().getProviderUserId());
    }

    @Test
    void wechatMiniappRepeatLoginReturnsIsNewUserFalseAndPreservesCustomProfile() {
        UserOauthAccount existingBinding = UserOauthAccount.builder()
                .id(12)
                .userId(301)
                .provider("wechat_miniapp")
                .providerUserId("miniapp-openid-12345678")
                .providerUsername("wxma_12345678")
                .build();
        when(oauthAccountMapper.findByProviderAndProviderUserId("wechat_miniapp", "miniapp-openid-12345678"))
                .thenReturn(existingBinding);

        User existingUser = User.builder()
                .id(301)
                .username("linxi_custom")
                .email("linxi@campus.edu")
                .nickname("林溪 · 计科")
                .avatar("/api/files/avatars/u301_custom.png")
                .role(0)
                .build();
        when(userMapper.getUserById(301)).thenReturn(existingUser);

        AuthUser identity = AuthUser.builder()
                .uuid("miniapp-openid-12345678")
                .username("wxma_12345678")
                .nickname("微信用户")
                .source("wechat_miniapp")
                .build();

        LoginResponse res = service.login("wechat_miniapp", identity);

        assertEquals(301, res.getUserId());
        assertFalse(Boolean.TRUE.equals(res.getIsNewUser()));
        assertEquals(Boolean.FALSE, res.getIsNewUser());
        assertEquals("linxi_custom", res.getUsername());
        assertEquals("林溪 · 计科", res.getNickname());
        assertEquals("/api/files/avatars/u301_custom.png", res.getAvatar());
        verify(userMapper, never()).insert(any());
        verify(userMapper, never()).updateOAuthProfile(any());
    }

    @Test
    void wechatMpFirstLoginCreatesStudentWithNullEmailAndIsNewUserTrue() {
        doAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(401);
            return 1;
        }).when(userMapper).insert(any(User.class));

        AuthUser identity = AuthUser.builder()
                .uuid("mp-openid-abcdef12")
                .username("wx_abcdef12")
                .nickname("微信用户")
                .source("wechat_mp")
                .build();

        LoginResponse res = service.login("wechat_mp", identity);

        assertEquals(401, res.getUserId());
        assertEquals(0, res.getRole());
        assertEquals(Boolean.TRUE, res.getIsNewUser());
        assertEquals("wx_abcdef12", res.getUsername());
        assertEquals("微信用户", res.getNickname());
        assertEquals("/images/default-avatar.png", res.getAvatar());
        assertNull(res.getEmail());
        verify(userMapper, never()).countByEmail(anyString());
    }

    @Test
    void wechatMpRepeatLoginPreservesCustomProfile() {
        UserOauthAccount existingBinding = UserOauthAccount.builder()
                .id(22)
                .userId(401)
                .provider("wechat_mp")
                .providerUserId("mp-openid-abcdef12")
                .providerUsername("wx_abcdef12")
                .build();
        when(oauthAccountMapper.findByProviderAndProviderUserId("wechat_mp", "mp-openid-abcdef12"))
                .thenReturn(existingBinding);

        User existingUser = User.builder()
                .id(401)
                .username("campus_writer")
                .email("writer@campus.edu")
                .nickname("青禾 · 软件工程")
                .avatar("/api/files/avatars/u401_custom.png")
                .role(0)
                .build();
        when(userMapper.getUserById(401)).thenReturn(existingUser);

        AuthUser identity = AuthUser.builder()
                .uuid("mp-openid-abcdef12")
                .username("wx_abcdef12")
                .nickname("微信用户")
                .source("wechat_mp")
                .build();

        LoginResponse res = service.login("wechat_mp", identity);

        assertEquals(401, res.getUserId());
        assertEquals(Boolean.FALSE, res.getIsNewUser());
        assertEquals("campus_writer", res.getUsername());
        assertEquals("青禾 · 软件工程", res.getNickname());
        assertEquals("/api/files/avatars/u401_custom.png", res.getAvatar());
        verify(userMapper, never()).insert(any());
        verify(userMapper, never()).updateOAuthProfile(any());
    }

    @Test
    void saveAndConsumeStateRedirectConsumesOnceIsolatesProvidersAndSanitizes() {
        service.saveStateRedirect("wechat_mp", "state-1", "/notes/12?aiTab=chat");
        service.saveStateRedirect("github", "state-2", "https://evil.example/steal");

        assertEquals("/courses", service.consumeStateRedirect("github", "state-1"));
        assertEquals("/notes/12?aiTab=chat", service.consumeStateRedirect("wechat_mp", "state-1"));
        assertEquals("/courses", service.consumeStateRedirect("wechat_mp", "state-1"));
        assertEquals("/courses", service.consumeStateRedirect("github", "state-2"));
        assertEquals("/courses", service.consumeStateRedirect("wechat_mp", " "));
    }
}

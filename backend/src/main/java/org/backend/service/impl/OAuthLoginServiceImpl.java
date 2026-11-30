package org.backend.service.impl;

import cn.hutool.core.lang.UUID;
import cn.hutool.core.util.RandomUtil;
import cn.hutool.core.util.StrUtil;
import cn.hutool.crypto.SecureUtil;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import me.zhyd.oauth.model.AuthUser;
import org.backend.entity.User;
import org.backend.entity.UserOauthAccount;
import org.backend.exception.BusinessException;
import org.backend.mapper.UserMapper;
import org.backend.mapper.UserOauthAccountMapper;
import org.backend.service.OAuthLoginService;
import org.backend.service.oauth.OAuthRedirectValidator;
import org.backend.utils.JwtUtils;
import org.backend.vo.LoginResponse;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Locale;

import static org.backend.constant.MessageConstant.*;

@Service
public class OAuthLoginServiceImpl implements OAuthLoginService {

    private static final String DEFAULT_AVATAR = "/images/default-avatar.png";
    private static final int USERNAME_MAX_LENGTH = 50;
    public static final String OAUTH_LOGIN_TICKET_PREFIX = "oauth:login-ticket:";
    public static final Duration OAUTH_LOGIN_TICKET_TTL = Duration.ofMinutes(2);
    public static final String OAUTH_STATE_REDIRECT_PREFIX = "oauth:redirect:";
    public static final Duration OAUTH_STATE_REDIRECT_TTL = Duration.ofMinutes(10);

    private final UserOauthAccountMapper oauthAccountMapper;
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtils jwtUtils;
    private final StringRedisTemplate stringRedisTemplate;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public OAuthLoginServiceImpl(UserOauthAccountMapper oauthAccountMapper, UserMapper userMapper, PasswordEncoder passwordEncoder, JwtUtils jwtUtils, StringRedisTemplate stringRedisTemplate) {
        this.oauthAccountMapper = oauthAccountMapper;
        this.userMapper = userMapper;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtils = jwtUtils;
        this.stringRedisTemplate = stringRedisTemplate;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public LoginResponse login(String provider, AuthUser identity) {
        validateLoginParameters(provider, identity);
        String normalizedProvider = provider.trim().toLowerCase(Locale.ROOT);
        String providerUserId = identity.getUuid().trim();

        UserOauthAccount account = oauthAccountMapper.findByProviderAndProviderUserId(normalizedProvider, providerUserId);
        if (account != null) {
            return loginExistingUser(account, normalizedProvider, identity, providerUserId);
        }
        return registerAndLoginNewUser(normalizedProvider, identity, providerUserId);
    }

    private void validateLoginParameters(String provider, AuthUser identity) {
        if (StrUtil.isBlank(provider)) {
            throw new BusinessException(OAUTH_PROVIDER_REQUIRED);
        }
        if (identity == null || StrUtil.isBlank(identity.getUuid())) {
            throw new BusinessException(OAUTH_USER_ID_EMPTY);
        }
    }

    private LoginResponse loginExistingUser(UserOauthAccount account, String normalizedProvider, AuthUser identity, String providerUserId) {
        User user = userMapper.getUserById(account.getUserId());
        if (user == null) {
            throw new BusinessException(OAUTH_BOUND_USER_NOT_FOUND);
        }
        if (!shouldPreserveLocalProfile(normalizedProvider)) {
            syncProfile(user, normalizedProvider, identity, providerUserId);
        }
        syncOauthAccount(account, identity);
        return buildLoginResponse(user, false);
    }

    private boolean shouldPreserveLocalProfile(String normalizedProvider) {
        return "wechat_miniapp".equals(normalizedProvider) || "wechat_mp".equals(normalizedProvider);
    }

    private LoginResponse registerAndLoginNewUser(String normalizedProvider, AuthUser identity, String providerUserId) {
        LocalDateTime now = LocalDateTime.now();
        String username = resolveUsername(normalizedProvider, identity, providerUserId, null);
        String resolvedEmail = resolveEmail(identity.getEmail());
        User user = User.builder()
                .username(username)
                .email(resolvedEmail)
                .password(passwordEncoder.encode(UUID.randomUUID().toString()))
                .avatar(StrUtil.blankToDefault(identity.getAvatar(), DEFAULT_AVATAR))
                .nickname(resolveDisplayName(identity))
                .role(0)
                .createTime(now)
                .updateTime(now)
                .build();
        try {
            userMapper.insert(user);

            UserOauthAccount newAccount = UserOauthAccount.builder()
                    .userId(user.getId())
                    .provider(normalizedProvider)
                    .providerUserId(providerUserId)
                    .providerUsername(identity.getUsername())
                    .email(StrUtil.trimToNull(identity.getEmail()))
                    .emailVerified(false)
                    .avatar(identity.getAvatar())
                    .createTime(now)
                    .updateTime(now)
                    .build();

            oauthAccountMapper.insert(newAccount);
            return buildLoginResponse(user, true);
        } catch (DuplicateKeyException e) {
            return resolveConcurrentRegistrationConflict(normalizedProvider, providerUserId, e);
        }
    }

    private LoginResponse resolveConcurrentRegistrationConflict(String normalizedProvider, String providerUserId, DuplicateKeyException originalException) {
        UserOauthAccount existingAccount = oauthAccountMapper.findByProviderAndProviderUserId(normalizedProvider, providerUserId);
        if (existingAccount != null) {
            User existingUser = userMapper.getUserById(existingAccount.getUserId());
            if (existingUser != null) {
                return buildLoginResponse(existingUser, false);
            }
        }
        throw originalException;
    }

    @Override
    public String createLoginTicket(LoginResponse loginResponse) {
        String ticket = UUID.randomUUID(true).toString();
        String key = OAUTH_LOGIN_TICKET_PREFIX + ticket;
        try {
            String payload = objectMapper.writeValueAsString(loginResponse);
            stringRedisTemplate.opsForValue().set(key, payload, OAUTH_LOGIN_TICKET_TTL);
            return ticket;
        } catch (JsonProcessingException e) {
            throw new BusinessException(OAUTH_LOGIN_SERIALIZE_FAILED, e);
        }
    }

    @Override
    public LoginResponse exchangeLoginTicket(String ticket) {
        if (StrUtil.isBlank(ticket)) {
            throw new BusinessException(LOGIN_TICKET_REQUIRED);
        }
        String key = OAUTH_LOGIN_TICKET_PREFIX + ticket;
        String payload = stringRedisTemplate.opsForValue().getAndDelete(key);

        if (StrUtil.isBlank(payload)) {
            throw new BusinessException(OAUTH_TICKET_EXPIRED);
        }

        try {
            return objectMapper.readValue(payload, LoginResponse.class);
        } catch (JsonProcessingException e) {
            throw new BusinessException(OAUTH_LOGIN_PARSE_FAILED, e);
        }
    }

    @Override
    public void saveStateRedirect(String provider, String state, String redirect) {
        if (StrUtil.isBlank(provider) || StrUtil.isBlank(state)) {
            return;
        }
        String safeRedirect = OAuthRedirectValidator.sanitize(redirect);
        stringRedisTemplate.opsForValue().set(stateRedirectKey(provider, state), safeRedirect, OAUTH_STATE_REDIRECT_TTL);
    }

    @Override
    public String consumeStateRedirect(String provider, String state) {
        if (StrUtil.isBlank(provider) || StrUtil.isBlank(state)) {
            return OAuthRedirectValidator.DEFAULT_REDIRECT;
        }
        String stored = stringRedisTemplate.opsForValue().getAndDelete(stateRedirectKey(provider, state));
        return OAuthRedirectValidator.sanitize(stored);
    }

    private String stateRedirectKey(String provider, String state) {
        return OAUTH_STATE_REDIRECT_PREFIX + provider.trim().toLowerCase(Locale.ROOT) + ":" + state.trim();
    }

    private String generateUsername(String provider, String providerUserId) {
        String suffix = "_" + providerHash(provider, providerUserId, 12);
        int maxProviderLength = Math.max(1, USERNAME_MAX_LENGTH - suffix.length());
        return StrUtil.sub(provider, 0, maxProviderLength) + suffix;
    }

    private void syncProfile(User user, String provider, AuthUser identity, String providerUserId) {
        String username = resolveUsername(provider, identity, providerUserId, user.getId());
        String avatar = StrUtil.blankToDefault(identity.getAvatar(), DEFAULT_AVATAR);
        String nickname = resolveDisplayName(identity);

        if (StrUtil.equals(user.getUsername(), username)
                && StrUtil.equals(user.getAvatar(), avatar)
                && StrUtil.equals(user.getNickname(), nickname)) {
            return;
        }

        user.setUsername(username);
        user.setAvatar(avatar);
        user.setNickname(nickname);
        user.setUpdateTime(LocalDateTime.now());

        userMapper.updateOAuthProfile(user);
    }

    private void syncOauthAccount(UserOauthAccount account, AuthUser identity) {
        if (StrUtil.equals(account.getProviderUsername(), identity.getUsername())
                && StrUtil.equals(account.getEmail(), identity.getEmail())
                && StrUtil.equals(account.getAvatar(), identity.getAvatar())) {
            return;
        }
        account.setProviderUsername(identity.getUsername());
        account.setEmail(identity.getEmail());
        account.setAvatar(identity.getAvatar());
        account.setUpdateTime(LocalDateTime.now());
        oauthAccountMapper.update(account);
    }

    private String resolveUsername(String provider, AuthUser identity, String providerUserId, Integer currentUserId) {
        String preferredUsername = normalizeUsername(identity.getUsername());
        if (StrUtil.isBlank(preferredUsername)) {
            preferredUsername = generateUsername(provider, providerUserId);
        }

        if (isUsernameAvailable(preferredUsername, currentUserId)) {
            return preferredUsername;
        }

        String suffix = "_" + providerHash(provider, providerUserId, 8);
        int baseMaxLength = USERNAME_MAX_LENGTH - suffix.length();
        String candidate = StrUtil.sub(preferredUsername, 0, baseMaxLength) + suffix;
        if (isUsernameAvailable(candidate, currentUserId)) {
            return candidate;
        }

        String fallbackUsername = generateUsername(provider, providerUserId);
        if (isUsernameAvailable(fallbackUsername, currentUserId)) {
            return fallbackUsername;
        }

        for (int i = 0; i < 5; i++) {
            String randomSuffix = "_" + RandomUtil.randomString(6);
            int maxPrefixLength = USERNAME_MAX_LENGTH - randomSuffix.length();
            String randomCandidate = StrUtil.sub(preferredUsername, 0, maxPrefixLength) + randomSuffix;
            if (isUsernameAvailable(randomCandidate, currentUserId)) {
                return randomCandidate;
            }
        }

        throw new BusinessException(OAUTH_USERNAME_USED);
    }

    private boolean isUsernameAvailable(String username, Integer currentUserId) {
        User existingUser = userMapper.findByUsername(username);
        return existingUser == null || existingUser.getId().equals(currentUserId);
    }

    private String normalizeUsername(String username) {
        if (StrUtil.isBlank(username)) {
            return "";
        }
        return StrUtil.sub(username.trim(), 0, USERNAME_MAX_LENGTH);
    }

    /**
     * 仅在第三方返回有效邮箱且未被现有账号占用时写入；否则留空（NULL），不生成假邮箱，也不自动合并。
     */
    private String resolveEmail(String providerEmail) {
        String trimmedEmail = StrUtil.trimToNull(providerEmail);
        if (trimmedEmail == null) {
            return null;
        }
        if (userMapper.countByEmail(trimmedEmail) == 0) {
            return trimmedEmail;
        }
        return null;
    }

    /**
     * provider 纳入哈希输入，保证不同平台相同用户 ID 生成的用户名与占位邮箱互不冲突。
     */
    private String providerHash(String provider, String providerUserId, int length) {
        return SecureUtil.sha256(provider + ":" + providerUserId).substring(0, length);
    }

    private String resolveDisplayName(AuthUser identity) {
        if (StrUtil.isNotBlank(identity.getNickname())) {
            return identity.getNickname();
        }
        if (StrUtil.isNotBlank(identity.getUsername())) {
            return identity.getUsername();
        }
        return OAUTH_DEFAULT_NICKNAME;
    }

    private LoginResponse buildLoginResponse(User user, Boolean isNewUser) {
        HashMap<String, Object> claims = new HashMap<>();
        claims.put("userId", user.getId());
        claims.put("role", user.getRole());

        return new LoginResponse(
                jwtUtils.generateUserToken(claims),
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getRole(),
                user.getAvatar(),
                user.getNickname(),
                isNewUser
        );
    }
}

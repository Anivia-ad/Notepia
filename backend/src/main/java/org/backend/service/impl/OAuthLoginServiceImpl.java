package org.backend.service.impl;

import cn.hutool.core.lang.UUID;
import cn.hutool.core.util.StrUtil;
import cn.hutool.crypto.SecureUtil;
import me.zhyd.oauth.model.AuthUser;
import org.backend.entity.User;
import org.backend.entity.UserOauthAccount;
import org.backend.exception.BusinessException;
import org.backend.mapper.UserMapper;
import org.backend.mapper.UserOauthAccountMapper;
import org.backend.service.OAuthLoginService;
import org.backend.utils.JwtUtils;
import org.backend.vo.LoginResponse;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.HashMap;

@Service
public class OAuthLoginServiceImpl implements OAuthLoginService {

    private static final String PROVIDER_GITHUB = "github";
    private static final String DEFAULT_AVATAR = "/images/default-avatar.png";
    private static final int USERNAME_MAX_LENGTH = 50;
    public static final String OAUTH_LOGIN_TICKET_PREFIX = "oauth:login-ticket:";
    public static final Duration OAUTH_LOGIN_TICKET_TTL = Duration.ofMinutes(2);

    private final UserOauthAccountMapper oauthAccountMapper;
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtils jwtUtils;
    private final StringRedisTemplate stringRedisTemplate;
    private final ObjectMapper objectMapper;

    public OAuthLoginServiceImpl(UserOauthAccountMapper oauthAccountMapper, UserMapper userMapper, PasswordEncoder passwordEncoder, JwtUtils jwtUtils, StringRedisTemplate stringRedisTemplate, ObjectMapper objectMapper) {
        this.oauthAccountMapper = oauthAccountMapper;
        this.userMapper = userMapper;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtils = jwtUtils;
        this.stringRedisTemplate = stringRedisTemplate;
        this.objectMapper = objectMapper;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public LoginResponse loginWithGithub(AuthUser authUser) {
        String providerUserId = authUser.getUuid();
        if (StrUtil.isBlank(providerUserId)) {
            throw new BusinessException("Github用户唯一标识为空");
        }

        UserOauthAccount account = oauthAccountMapper.findByProviderAndProviderUserId(PROVIDER_GITHUB, providerUserId);

        if (account != null) {
            User user = userMapper.getUserById(account.getUserId());

            if (user == null) {
                throw new BusinessException("第三方账号绑定的本地用户不存在");
            }
            syncGithubProfile(user, authUser, providerUserId);
            return buildLoginResponse(user);
        }

        LocalDateTime now = LocalDateTime.now();
        String username = resolveGithubUsername(authUser, providerUserId, null);
        User user = User.builder()
                .username(username)
                .email(resolveEmail(authUser.getEmail(), providerUserId))
                .password(passwordEncoder.encode(UUID.randomUUID().toString()))
                .avatar(StrUtil.blankToDefault(authUser.getAvatar(), DEFAULT_AVATAR))
                .nickname(resolveDisplayName(authUser))
                .role(0)
                .createTime(now)
                .updateTime(now)
                .build();
        userMapper.insert(user);

        UserOauthAccount newAccount = UserOauthAccount.builder()
                .userId(user.getId())
                .provider(PROVIDER_GITHUB)
                .providerUserId(providerUserId)
                .providerUsername(authUser.getUsername())
                .email(authUser.getEmail())
                .emailVerified(false)
                .avatar(authUser.getAvatar())
                .createTime(now)
                .updateTime(now)
                .build();

        oauthAccountMapper.insert(newAccount);

        return buildLoginResponse(user);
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
            throw new BusinessException("GitHub登录结果序列化失败", e);
        }
    }

    @Override
    public LoginResponse exchangeLoginTicket(String ticket) {
        if (StrUtil.isBlank(ticket)){
            throw new BusinessException("Github登录凭证不能为空");
        }
        String key = OAUTH_LOGIN_TICKET_PREFIX + ticket;
        String payload = stringRedisTemplate.opsForValue().getAndDelete(key);

        if (StrUtil.isBlank(payload)){
            throw new BusinessException("Github登录凭证已失效，请重新登录");
        }

        try {
            return objectMapper.readValue(payload, LoginResponse.class);
        } catch (JsonProcessingException e) {
            throw new BusinessException("Github登录结果解析失败，请重新登录", e);
        }
    }

    private String generateUsername(String providerUserId) {
        String hash = SecureUtil.sha256(PROVIDER_GITHUB + ":" + providerUserId).substring(0, 12);
        return "github_" + hash;
    }

    private void syncGithubProfile(User user, AuthUser authUser, String providerUserId) {
        String username = resolveGithubUsername(authUser, providerUserId, user.getId());
        String avatar = StrUtil.blankToDefault(authUser.getAvatar(), DEFAULT_AVATAR);
        String nickname = resolveDisplayName(authUser);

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

    private String resolveGithubUsername(AuthUser authUser, String providerUserId, Integer currentUserId) {
        String preferredUsername = normalizeUsername(authUser.getUsername());
        if (StrUtil.isBlank(preferredUsername)) {
            preferredUsername = generateUsername(providerUserId);
        }

        if (isUsernameAvailable(preferredUsername, currentUserId)) {
            return preferredUsername;
        }

        String hash = SecureUtil.sha256(PROVIDER_GITHUB + ":" + providerUserId).substring(0, 8);
        String suffix = "_" + hash;
        int baseMaxLength = USERNAME_MAX_LENGTH - suffix.length();
        String candidate = StrUtil.sub(preferredUsername, 0, baseMaxLength) + suffix;
        if (isUsernameAvailable(candidate, currentUserId)) {
            return candidate;
        }

        String fallbackUsername = generateUsername(providerUserId);
        if (isUsernameAvailable(fallbackUsername, currentUserId)) {
            return fallbackUsername;
        }

        throw new BusinessException("GitHub用户名已被占用");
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

    private String resolveEmail(String githubEmail, String providerUserId) {
        if (StrUtil.isNotBlank(githubEmail) && userMapper.countByEmail(githubEmail) == 0) {
            return githubEmail;
        }

        String hash = SecureUtil.sha256(PROVIDER_GITHUB + ":" + providerUserId).substring(0, 16);
        return "github_" + hash + "@oauth.local";
    }

    private String resolveDisplayName(AuthUser authUser) {
        if (StrUtil.isNotBlank(authUser.getNickname())) {
            return authUser.getNickname();
        }
        if (StrUtil.isNotBlank(authUser.getUsername())) {
            return authUser.getUsername();
        }
        return "GitHub 用户";
    }

    private LoginResponse buildLoginResponse(User user) {
        HashMap<String, Object> claims = new HashMap<>();
        claims.put("userId", user.getId());
        claims.put("role", user.getRole());

        return new LoginResponse(
                jwtUtils.generateUserToken(claims),
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getRole(),
                user.getAvatar()
        );
    }
}

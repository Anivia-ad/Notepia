package org.backend.service.impl;

/**
 * 用户业务服务实现，处理登录校验与令牌生成。
 */

import cn.hutool.core.util.ObjectUtil;
import cn.hutool.core.util.StrUtil;
import org.backend.dto.*;
import org.backend.entity.User;
import org.backend.enums.VerificationPurpose;
import org.backend.exception.BusinessException;
import org.backend.mapper.NoteMapper;
import org.backend.mapper.UserMapper;
import org.backend.service.EmailVerificationService;
import org.backend.service.UserService;
import org.backend.utils.JwtUtils;
import org.backend.vo.LoginResponse;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.UserProfileVO;
import org.backend.vo.UserStatsVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Set;

@Service
public class UserServiceImpl implements UserService {
    private static final String DEFAULT_AVATAR = "/images/default-avatar.png";
    private static final String USER_PROFILE_CACHE_KEY_PREFIX = "user:profile:";
    private static final String USER_STATS_CACHE_KEY_PREFIX = "user:stats:";
    private static final String ADMIN_STATS_CACHE_KEY = "admin:stats";
    private static final String NOTE_LIST_CACHE_KEY_PREFIX = "note:list:";
    private static final String NOTE_DETAIL_CACHE_KEY_PREFIX = "note:detail:";
    private static final String NOTE_COMMENTS_CACHE_KEY_PREFIX = "note:comments:";
    private static final String ADMIN_COMMENT_NOTE_TITLES_CACHE_KEY = "admin:comment:noteTitles";

    @Autowired
    private UserMapper userMapper;

    @Autowired
    private NoteMapper noteMapper;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtils jwtUtils;

    @Autowired
    private EmailVerificationService emailVerificationService;

    @Autowired
    private RedisTemplate<String, Object> redisTemplate;

    /**
     * 用户登录
     *
     * @param request
     * @return LoginResponse
     */
    @Override
    public LoginResponse login(LoginRequest request) {
        User user = userMapper.findByUsername(request.getUsername());

        if (ObjectUtil.isNull(user)) {
            throw new BusinessException("用户名或密码错误");
        }

        boolean matches = passwordEncoder.matches(
                request.getPassword(),
                user.getPassword()
        );

        if (!matches) {
            throw new BusinessException("用户名或密码错误");
        }

        return buildLoginResponse(user);

    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public LoginResponse register(RegisterRequest request) {
        Integer usernameCount = userMapper.countByUsername(request.getUsername());
        Integer emailCount = userMapper.countByEmail(request.getEmail());

        if (ObjectUtil.isNotNull(usernameCount) && usernameCount > 0) {
            throw new BusinessException("用户名已存在");
        }

        if (ObjectUtil.isNotNull(emailCount) && emailCount > 0) {
            throw new BusinessException("邮箱已存在");
        }

        boolean isCodeValid = emailVerificationService.checkCode(
                VerificationPurpose.REGISTER,
                null,
                request.getEmail(),
                request.getVerificationCode()
        );
        if (!isCodeValid) {
            throw new BusinessException("验证码错误或已过期");
        }

        LocalDateTime now = LocalDateTime.now();

        User user = User.builder()
                .username(request.getUsername())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword()))
                .avatar(DEFAULT_AVATAR)
                .role(0)
                .createTime(now)
                .updateTime(now)
                .build();

        userMapper.insert(user);
        emailVerificationService.consumeCode(
                VerificationPurpose.REGISTER,
                null,
                request.getEmail(),
                request.getVerificationCode()
        );
        cleanAdminStatsCache();

        return buildLoginResponse(user);
    }

    /**
     * 获取当前登录用户的个人信息
     *
     * @param userId
     * @return UserProfileVO
     */
    @Override
    public UserProfileVO getUserProfile(Integer userId) {
        final User user = userMapper.getUserById(userId);
        if (ObjectUtil.isNull(user)) {
            throw new BusinessException("用户不存在");
        }

        return new UserProfileVO(
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getAvatar(),
                user.getNickname(),
                user.getBio(),
                user.getRole()
        );
    }

    @Override
    public UserStatsVO getUserStats(Integer userId) {
        UserStatsVO statsVO = userMapper.getUserStatsById(userId);
        return statsVO;
    }

    /**
     * 获取当前登录用户的笔记列表
     *
     * @param userId   当前登录用户 ID
     * @param courseId 课程 ID，可为空
     * @return List<NoteListItemVO>
     */
    @Override
    public List<NoteListItemVO> getUserNotes(Integer userId, Integer courseId) {
        List<NoteListItemVO> notes = noteMapper.getNotesByUserId(userId, courseId);
        return notes;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void updateUser(Integer userId, UpdateUserRequest request) {
        User user = userMapper.getUserById(userId);
        if (ObjectUtil.isNull(user)) {
            throw new BusinessException("用户不存在");
        }

        boolean hasEmailChange = StrUtil.isNotBlank(request.getEmail());
        boolean hasPasswordChange = StrUtil.isNotBlank(request.getNewPassword());

        if (hasEmailChange && hasPasswordChange) {
            throw new BusinessException("请分开修改邮箱和密码");
        }

        if (hasEmailChange) {
            throw new BusinessException("请使用独立的邮箱修改接口");
        }

        // 更新昵称
        if (ObjectUtil.isNotNull(request.getNickname())) {
            user.setNickname(request.getNickname());
        }

        // 更新个人简介
        if (ObjectUtil.isNotNull(request.getBio())) {
            user.setBio(request.getBio());
        }

        // 更新密码（如果提供新密码）
        if (hasPasswordChange) {
            if (StrUtil.isBlank(request.getOldPassword())) {
                throw new BusinessException("修改密码需要输入旧密码");
            }

            if (StrUtil.isBlank(request.getVerificationCode())) {
                throw new BusinessException("修改密码需要输入验证码");
            }

            boolean matches = passwordEncoder.matches(request.getOldPassword(), user.getPassword());
            if (!matches) {
                throw new BusinessException("旧密码错误");
            }

            boolean isCodeValid = emailVerificationService.checkCode(
                    VerificationPurpose.PASSWORD_CHANGE,
                    user.getId(),
                    user.getEmail(),
                    request.getVerificationCode()
            );
            if (!isCodeValid) {
                throw new BusinessException("验证码错误或已过期");
            }

            user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        }

        user.setUpdateTime(LocalDateTime.now());

        int affectedRows = userMapper.update(user);
        if (affectedRows == 0) {
            throw new BusinessException("更新用户信息失败");
        }

        if (hasPasswordChange) {
            emailVerificationService.consumeCode(
                    VerificationPurpose.PASSWORD_CHANGE,
                    user.getId(),
                    user.getEmail(),
                    request.getVerificationCode()
            );
        }

        cleanUserProfileCache(userId);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void changeEmail(Integer userId, ChangeEmailRequest request) {
        User user = userMapper.getUserById(userId);
        if (ObjectUtil.isNull(user)) {
            throw new BusinessException("用户不存在");
        }

        validateNewEmailAvailable(request.getNewEmail(), user.getEmail());

        boolean isCodeValid = emailVerificationService.checkCode(
                VerificationPurpose.EMAIL_CHANGE,
                userId,
                request.getNewEmail(),
                request.getVerificationCode()
        );
        if (!isCodeValid) {
            throw new BusinessException("验证码错误或已过期");
        }

        user.setEmail(request.getNewEmail());
        user.setUpdateTime(LocalDateTime.now());

        int affectedRows = userMapper.update(user);
        if (affectedRows == 0) {
            throw new BusinessException("修改邮箱失败");
        }

        emailVerificationService.consumeCode(
                VerificationPurpose.EMAIL_CHANGE,
                userId,
                request.getNewEmail(),
                request.getVerificationCode()
        );

        cleanUserProfileCache(userId);
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void resetPassword(ResetPasswordRequest request) {
        // 1. 查询用户是否存在
        User user = userMapper.getUserByEmail(request.getEmail());
        if (ObjectUtil.isNull(user)) {
            throw new BusinessException("该邮箱未注册");
        }

        // 2. 校验邮箱验证码，但仅在密码更新成功后才消费
        boolean isCodeValid = emailVerificationService.checkCode(
                VerificationPurpose.PASSWORD_RESET,
                null,
                user.getEmail(),
                request.getVerificationCode()
        );
        if (!isCodeValid) {
            throw new BusinessException("验证码错误或已过期");
        }

        // 3. 更新密码
        String encodedPassword = passwordEncoder.encode(request.getNewPassword());
        user.setPassword(encodedPassword);
        user.setUpdateTime(LocalDateTime.now());

        int affectedRows = userMapper.update(user);
        if (affectedRows == 0) {
            throw new BusinessException("密码重置失败");
        }

        emailVerificationService.consumeCode(
                VerificationPurpose.PASSWORD_RESET,
                null,
                user.getEmail(),
                request.getVerificationCode()
        );
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void deleteAccount(Integer userId, String password) {
        // 1. 查询用户是否存在
        User user = userMapper.getUserById(userId);
        if (ObjectUtil.isNull(user)) {
            throw new BusinessException("用户不存在");
        }

        // 2. 验证密码
        boolean matches = passwordEncoder.matches(password, user.getPassword());
        if (!matches) {
            throw new BusinessException("密码错误");
        }

        List<Integer> noteIds = noteMapper.selectIdsByUserId(userId);

        // 3. 删除用户（由于外键约束，需要先删除关联数据）
        // note 表有外键指向 user，且 comment 表有外键指向 note（带级联删除）
        // 所以先删除用户的笔记，comment 会级联删除
        noteMapper.deleteByUserId(userId);

        // 4. 删除用户
        int affectedRows = userMapper.deleteUser(userId);
        if (affectedRows == 0) {
            throw new BusinessException("注销账号失败");
        }

        cleanUserProfileCache(userId);
        cleanUserStatsCache(userId);
        cleanNoteListCache();
        cleanAdminCommentNoteTitlesCache();
        cleanNoteCachesByIds(noteIds);
        cleanAdminStatsCache();
    }

    private LoginResponse buildLoginResponse(User user) {
        HashMap<String, Object> claims = new HashMap<>();
        claims.put("userId", user.getId());
        claims.put("role", user.getRole());

        String token = jwtUtils.generateUserToken(claims);

        return new LoginResponse(
                token,
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getRole(),
                user.getAvatar()
        );

    }

    private void validateNewEmailAvailable(String newEmail, String currentEmail) {
        if (StrUtil.isBlank(newEmail)) {
            throw new BusinessException("邮箱不能为空");
        }

        if (StrUtil.equals(newEmail, currentEmail)) {
            throw new BusinessException("新邮箱不能与当前邮箱相同");
        }

        Integer emailCount = userMapper.countByEmail(newEmail);
        if (ObjectUtil.isNotNull(emailCount) && emailCount > 0) {
            throw new BusinessException("新邮箱已被使用");
        }
    }

    private void cleanUserProfileCache(Integer userId) {
        redisTemplate.delete(USER_PROFILE_CACHE_KEY_PREFIX + userId);
    }

    private void cleanUserStatsCache(Integer userId) {
        redisTemplate.delete(USER_STATS_CACHE_KEY_PREFIX + userId);
    }

    private void cleanAdminStatsCache() {
        redisTemplate.delete(ADMIN_STATS_CACHE_KEY);
    }

    private void cleanNoteListCache() {
        Set<String> keys = redisTemplate.keys(NOTE_LIST_CACHE_KEY_PREFIX + "*");
        if (keys == null || keys.isEmpty()) {
            return;
        }
        redisTemplate.delete(keys);
    }

    private void cleanAdminCommentNoteTitlesCache() {
        redisTemplate.delete(ADMIN_COMMENT_NOTE_TITLES_CACHE_KEY);
    }

    private void cleanNoteCachesByIds(List<Integer> noteIds) {
        if (noteIds == null || noteIds.isEmpty()) {
            return;
        }

        for (Integer noteId : noteIds) {
            redisTemplate.delete(NOTE_DETAIL_CACHE_KEY_PREFIX + noteId);
            redisTemplate.delete(NOTE_COMMENTS_CACHE_KEY_PREFIX + noteId);
        }
    }
}

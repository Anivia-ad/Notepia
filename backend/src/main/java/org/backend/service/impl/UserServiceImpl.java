package org.backend.service.impl;

import static org.backend.constant.MessageConstant.*;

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
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.annotation.Caching;
import org.springframework.context.annotation.Lazy;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;

@Service
public class UserServiceImpl implements UserService {
    private static final String DEFAULT_AVATAR = "/images/default-avatar.png";

    @Autowired
    private UserMapper userMapper;

    @Autowired
    private NoteMapper noteMapper;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtils jwtUtils;

    @Autowired
    @Lazy
    private EmailVerificationService emailVerificationService;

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
            throw new BusinessException(USERNAME_OR_PASSWORD_ERROR);
        }

        boolean matches = passwordEncoder.matches(
                request.getPassword(),
                user.getPassword()
        );

        if (!matches) {
            throw new BusinessException(USERNAME_OR_PASSWORD_ERROR);
        }

        return buildLoginResponse(user);

    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    @CacheEvict(cacheNames = "adminStats", allEntries = true)
    public LoginResponse register(RegisterRequest request) {
        Integer usernameCount = userMapper.countByUsername(request.getUsername());
        Integer emailCount = userMapper.countByEmail(request.getEmail());

        if (ObjectUtil.isNotNull(usernameCount) && usernameCount > 0) {
            throw new BusinessException(USERNAME_EXISTS);
        }

        if (ObjectUtil.isNotNull(emailCount) && emailCount > 0) {
            throw new BusinessException(EMAIL_EXISTS);
        }

        boolean isCodeValid = emailVerificationService.checkCode(
                VerificationPurpose.REGISTER,
                null,
                request.getEmail(),
                request.getVerificationCode()
        );
        if (!isCodeValid) {
            throw new BusinessException(VERIFICATION_CODE_ERROR);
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
            throw new BusinessException(USER_NOT_FOUND);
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
    @Cacheable(cacheNames = "user:stats", key = "'userId:' + #userId")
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
    @Cacheable(cacheNames = "user:notes", key = "'userId:' + #userId + ':courseId:' + (#courseId == null ? 'all' : #courseId)")
    public List<NoteListItemVO> getUserNotes(Integer userId, Integer courseId) {
        List<NoteListItemVO> notes = noteMapper.getNotesByUserId(userId, courseId);
        return notes;
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    @Caching(evict = {
            @CacheEvict(cacheNames = "note:list", allEntries = true, condition = "#request.nickname != null"),
            @CacheEvict(cacheNames = "note:search", allEntries = true, condition = "#request.nickname != null"),
            @CacheEvict(cacheNames = "note:comments", allEntries = true, condition = "#request.nickname != null"),
            @CacheEvict(cacheNames = "user:notes", allEntries = true, condition = "#request.nickname != null")
    })
    public void updateUser(Integer userId, UpdateUserRequest request) {
        User user = userMapper.getUserById(userId);
        if (ObjectUtil.isNull(user)) {
            throw new BusinessException(USER_NOT_FOUND);
        }

        boolean hasEmailChange = StrUtil.isNotBlank(request.getEmail());
        boolean hasPasswordChange = StrUtil.isNotBlank(request.getNewPassword());

        if (hasEmailChange && hasPasswordChange) {
            throw new BusinessException(PROFILE_EMAIL_PASSWORD_SEPARATE);
        }

        if (hasEmailChange) {
            throw new BusinessException(USE_EMAIL_CHANGE_API);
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
            if (StrUtil.isBlank(user.getEmail())) {
                throw new BusinessException(EMAIL_NOT_BOUND);
            }

            if (StrUtil.isBlank(request.getOldPassword())) {
                throw new BusinessException(OLD_PASSWORD_REQUIRED);
            }

            if (StrUtil.isBlank(request.getVerificationCode())) {
                throw new BusinessException(PASSWORD_CHANGE_CODE_REQUIRED);
            }

            boolean matches = passwordEncoder.matches(request.getOldPassword(), user.getPassword());
            if (!matches) {
                throw new BusinessException(OLD_PASSWORD_ERROR);
            }

            boolean isCodeValid = emailVerificationService.checkCode(
                    VerificationPurpose.PASSWORD_CHANGE,
                    user.getId(),
                    user.getEmail(),
                    request.getVerificationCode()
            );
            if (!isCodeValid) {
                throw new BusinessException(VERIFICATION_CODE_ERROR);
            }

            user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        }

        user.setUpdateTime(LocalDateTime.now());

        int affectedRows = userMapper.update(user);
        if (affectedRows == 0) {
            throw new BusinessException(USER_UPDATE_FAILED);
        }

        if (hasPasswordChange) {
            emailVerificationService.consumeCode(
                    VerificationPurpose.PASSWORD_CHANGE,
                    user.getId(),
                    user.getEmail(),
                    request.getVerificationCode()
            );
        }
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void changeEmail(Integer userId, ChangeEmailRequest request) {
        User user = userMapper.getUserById(userId);
        if (ObjectUtil.isNull(user)) {
            throw new BusinessException(USER_NOT_FOUND);
        }

        validateNewEmailAvailable(request.getNewEmail(), user.getEmail());

        boolean isCodeValid = emailVerificationService.checkCode(
                VerificationPurpose.EMAIL_CHANGE,
                userId,
                request.getNewEmail(),
                request.getVerificationCode()
        );
        if (!isCodeValid) {
            throw new BusinessException(VERIFICATION_CODE_ERROR);
        }

        user.setEmail(request.getNewEmail());
        user.setUpdateTime(LocalDateTime.now());

        int affectedRows = userMapper.update(user);
        if (affectedRows == 0) {
            throw new BusinessException(EMAIL_CHANGE_FAILED);
        }

        emailVerificationService.consumeCode(
                VerificationPurpose.EMAIL_CHANGE,
                userId,
                request.getNewEmail(),
                request.getVerificationCode()
        );
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public void resetPassword(ResetPasswordRequest request) {
        // 1. 查询用户是否存在
        User user = userMapper.getUserByEmail(request.getEmail());
        if (ObjectUtil.isNull(user)) {
            throw new BusinessException(EMAIL_NOT_REGISTERED);
        }

        // 2. 校验邮箱验证码，但仅在密码更新成功后才消费
        boolean isCodeValid = emailVerificationService.checkCode(
                VerificationPurpose.PASSWORD_RESET,
                null,
                user.getEmail(),
                request.getVerificationCode()
        );
        if (!isCodeValid) {
            throw new BusinessException(VERIFICATION_CODE_ERROR);
        }

        // 3. 更新密码
        String encodedPassword = passwordEncoder.encode(request.getNewPassword());
        user.setPassword(encodedPassword);
        user.setUpdateTime(LocalDateTime.now());

        int affectedRows = userMapper.update(user);
        if (affectedRows == 0) {
            throw new BusinessException(PASSWORD_RESET_FAILED);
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
    @Caching(evict = {
            @CacheEvict(cacheNames = "course", allEntries = true),
            @CacheEvict(cacheNames = "adminStats", allEntries = true),
            @CacheEvict(cacheNames = "note:list", allEntries = true),
            @CacheEvict(cacheNames = "note:search", allEntries = true),
            @CacheEvict(cacheNames = "note:comments", allEntries = true),
            @CacheEvict(cacheNames = "user:stats", allEntries = true),
            @CacheEvict(cacheNames = "user:notes", allEntries = true),
            @CacheEvict(cacheNames = "user:collections", allEntries = true),
            @CacheEvict(cacheNames = "admin:comment:list", allEntries = true),
            @CacheEvict(cacheNames = "admin:comment:noteTitles", allEntries = true)
    })
    public void deleteAccount(Integer userId, String password) {
        // 1. 查询用户是否存在
        User user = userMapper.getUserById(userId);
        if (ObjectUtil.isNull(user)) {
            throw new BusinessException(USER_NOT_FOUND);
        }

        // 2. 验证密码
        boolean matches = passwordEncoder.matches(password, user.getPassword());
        if (!matches) {
            throw new BusinessException(PASSWORD_ERROR);
        }

        // 3. 删除用户（由于外键约束，需要先删除关联数据）
        // note 表有外键指向 user，且 comment 表有外键指向 note（带级联删除）
        // 所以先删除用户的笔记，comment 会级联删除
        noteMapper.deleteByUserId(userId);

        // 4. 删除用户
        int affectedRows = userMapper.deleteUser(userId);
        if (affectedRows == 0) {
            throw new BusinessException(ACCOUNT_DELETE_FAILED);
        }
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
                user.getAvatar(),
                user.getNickname()
        );

    }

    private void validateNewEmailAvailable(String newEmail, String currentEmail) {
        if (StrUtil.isBlank(newEmail)) {
            throw new BusinessException(EMAIL_REQUIRED);
        }

        if (StrUtil.equals(newEmail, currentEmail)) {
            throw new BusinessException(NEW_EMAIL_SAME_AS_CURRENT);
        }

        Integer emailCount = userMapper.countByEmail(newEmail);
        if (ObjectUtil.isNotNull(emailCount) && emailCount > 0) {
            throw new BusinessException(NEW_EMAIL_USED);
        }
    }
}

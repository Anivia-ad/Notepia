package org.backend.controller;

/**
 * 用户相关接口控制器，提供当前登录用户信息查询。
 */

import jakarta.validation.Valid;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.*;
import org.backend.entity.Result;
import org.backend.service.UserService;
import org.backend.utils.UserContextHolder;
import org.backend.vo.LoginResponse;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.UserProfileVO;
import org.backend.vo.UserStatsVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.concurrent.TimeUnit;

@Slf4j
@RestController
@RequestMapping("/api/user")
public class UserController {

    private static final String USER_PROFILE_CACHE_KEY_PREFIX = "user:profile:";
    private static final String USER_STATS_CACHE_KEY_PREFIX = "user:stats:";
    private static final long USER_PROFILE_CACHE_TTL_MINUTES = 10L;
    private static final long USER_STATS_CACHE_TTL_MINUTES = 5L;

    @Autowired
    private UserService userService;

    @Autowired
    private RedisTemplate<String, Object> redisTemplate;

    @PostMapping("/register")
    public Result register(@Valid @RequestBody RegisterRequest request) {
        LoginResponse loginResponse = userService.register(request);
        return Result.success(loginResponse);
    }

    /**
     * 获取当前登录用户的个人信息
     */
    @GetMapping("/profile")
    public Result<UserProfileVO> getUserProfile() {
        Integer userId = UserContextHolder.getUserId();
        String cacheKey = buildUserProfileCacheKey(userId);
        UserProfileVO cache = (UserProfileVO) redisTemplate.opsForValue().get(cacheKey);
        if (cache != null) {
            log.info("命中用户资料缓存，KEY={}", cacheKey);
            return Result.success(cache);
        }

        UserProfileVO profile = userService.getUserProfile(userId);
        redisTemplate.opsForValue().set(cacheKey, profile, USER_PROFILE_CACHE_TTL_MINUTES, TimeUnit.MINUTES);
        return Result.success(profile);
    }

    /**
     * 获取当前登录用户的统计数据
     */
    @GetMapping("/stats")
    public Result<UserStatsVO> getUserStats() {
        Integer userId = UserContextHolder.getUserId();
        String cacheKey = buildUserStatsCacheKey(userId);
        UserStatsVO cache = (UserStatsVO) redisTemplate.opsForValue().get(cacheKey);
        if (cache != null) {
            log.info("命中用户统计缓存，KEY={}", cacheKey);
            return Result.success(cache);
        }

        UserStatsVO stats = userService.getUserStats(userId);
        redisTemplate.opsForValue().set(cacheKey, stats, USER_STATS_CACHE_TTL_MINUTES, TimeUnit.MINUTES);
        return Result.success(stats);
    }

    /**
     * 获取当前登录用户的笔记列表，可按课程筛选
     */
    @GetMapping("/notes")
    public Result<List<NoteListItemVO>> getUserNotes(@RequestParam(required = false) Integer courseId) {
        Integer userId = UserContextHolder.getUserId();
        List<NoteListItemVO> notes = userService.getUserNotes(userId, courseId);
        return Result.success(notes);
    }

    /**
     * 更新当前登录用户的个人信息
     */
    @PutMapping("/profile")
    public Result updateUserProfile(@Valid @RequestBody UpdateUserRequest request) {
        Integer userId = UserContextHolder.getUserId();
        userService.updateUser(userId, request);
        return Result.success();
    }

    /**
     * 修改当前登录用户邮箱
     */
    @PutMapping("/email")
    public Result changeEmail(@Valid @RequestBody ChangeEmailRequest request) {
        Integer userId = UserContextHolder.getUserId();
        userService.changeEmail(userId, request);
        return Result.success();
    }

    /**
     * 重置密码（通过邮箱验证码）
     */
    @PutMapping("/reset-password")
    public Result resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        log.info("重置密码：email={}", request.getEmail());
        userService.resetPassword(request);
        return Result.success();
    }

    /**
     * 注销账号
     */
    @DeleteMapping("/account")
    public Result deleteAccount(@Valid @RequestBody DeleteAccountRequest request) {
        Integer userId = UserContextHolder.getUserId();

        log.info("用户申请注销账号：userId={}", userId);
        userService.deleteAccount(userId, request.getPassword());
        return Result.success();
    }

    private String buildUserProfileCacheKey(Integer userId) {
        return USER_PROFILE_CACHE_KEY_PREFIX + userId;
    }

    private String buildUserStatsCacheKey(Integer userId) {
        return USER_STATS_CACHE_KEY_PREFIX + userId;
    }
}

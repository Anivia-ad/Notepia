package org.backend.controller;

import static org.backend.constant.MessageConstant.*;

/**
 * 用户相关接口控制器，提供当前登录用户信息查询。
 */

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import lombok.extern.slf4j.Slf4j;
import org.backend.dto.*;
import org.backend.entity.Result;
import org.backend.service.AvatarStorageService;
import org.backend.service.UserService;
import org.backend.utils.UserContextHolder;
import org.backend.vo.AvatarUploadVO;
import org.backend.vo.LoginResponse;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.UserProfileVO;
import org.backend.vo.UserStatsVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@Slf4j
@Validated
@RestController
@RequestMapping("/api/user")
public class UserController {

    @Autowired
    private UserService userService;

    @Autowired
    private AvatarStorageService avatarStorageService;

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
        UserProfileVO profile = userService.getUserProfile(userId);
        return Result.success(profile);
    }

    /**
     * 获取当前登录用户的统计数据
     */
    @GetMapping("/stats")
    public Result<UserStatsVO> getUserStats() {
        Integer userId = UserContextHolder.getUserId();
        UserStatsVO stats = userService.getUserStats(userId);
        return Result.success(stats);
    }

    /**
     * 获取当前登录用户的笔记列表，可按课程筛选
     */
    @GetMapping("/notes")
    public Result<List<NoteListItemVO>> getUserNotes(@RequestParam(required = false)
                                                     @Positive(message = COURSE_ID_INVALID)
                                                     Integer courseId) {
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
     * 上传并更新当前登录用户头像
     */
    @PostMapping(value = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Result<AvatarUploadVO> uploadAvatar(@RequestParam("file") MultipartFile file) {
        Integer userId = UserContextHolder.getUserId();
        return Result.success(avatarStorageService.uploadAvatar(userId, file));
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
}

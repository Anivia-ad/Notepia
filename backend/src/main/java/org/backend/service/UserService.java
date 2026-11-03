package org.backend.service;

/**
 * 用户业务服务接口，定义登录等用户相关操作。
 */

import jakarta.validation.Valid;
import org.backend.dto.ChangeEmailRequest;
import org.backend.dto.LoginRequest;
import org.backend.dto.RegisterRequest;
import org.backend.dto.ResetPasswordRequest;
import org.backend.dto.UpdateUserRequest;
import org.backend.vo.LoginResponse;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.UserProfileVO;
import org.backend.vo.UserStatsVO;

import java.util.List;

public interface UserService {
    LoginResponse login(@Valid LoginRequest request);

    LoginResponse register(@Valid RegisterRequest request);

    UserProfileVO getUserProfile(Integer userId);

    UserStatsVO getUserStats(Integer userId);

    List<NoteListItemVO> getUserNotes(Integer userId, Integer courseId);

    void updateUser(Integer userId, UpdateUserRequest request);

    void changeEmail(Integer userId, @Valid ChangeEmailRequest request);

    void resetPassword(@Valid ResetPasswordRequest request);

    void deleteAccount(Integer userId, String password);
}

package org.backend.service.impl;

/**
 * 用户业务服务实现，处理登录校验与令牌生成。
 */

import org.backend.dto.LoginRequest;
import org.backend.dto.RegisterRequest;
import org.backend.entity.User;
import org.backend.exception.BusinessException;
import org.backend.mapper.NoteMapper;
import org.backend.mapper.UserMapper;
import org.backend.service.UserService;
import org.backend.utils.JwtUtils;
import org.backend.vo.LoginResponse;
import org.backend.vo.NoteListItemVO;
import org.backend.vo.UserProfileVO;
import org.backend.vo.UserStatsVO;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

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


    /**
     * 用户登录
     *
     * @param request
     * @return LoginResponse
     */
    @Override
    public LoginResponse login(LoginRequest request) {
        User user = userMapper.findByUsername(request.getUsername());

        if (user == null) {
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
    public LoginResponse register(RegisterRequest request) {
        Integer usernameCount = userMapper.countByUsername(request.getUsername());
        Integer emailCount = userMapper.countByEmail(request.getEmail());

        if (usernameCount != null && usernameCount > 0) {
            throw new BusinessException("用户名已存在");
        }

        if (emailCount != null && emailCount > 0) {
            throw new BusinessException("邮箱已存在");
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
        if (user == null) {
            throw new BusinessException("用户不存在");
        }

        return new UserProfileVO(
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getAvatar(),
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
     * @param userId
     * @return List<NoteListItemVO>
     */
    @Override
    public List<NoteListItemVO> getUserNotes(Integer userId) {
        List<NoteListItemVO> notes = noteMapper.getNotesByUserId(userId);
        return notes;
    }

    private LoginResponse buildLoginResponse(User user) {
        HashMap<String, Object> claims = new HashMap<>();
        claims.put("userId", user.getId());
        claims.put("role", user.getRole());

        String token = jwtUtils.generateJWT(claims);

        return new LoginResponse(
                token,
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getRole(),
                user.getAvatar()
        );

    }
}

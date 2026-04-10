package org.backend.service.impl;

/**
 * 用户业务服务实现，处理登录校验与令牌生成。
 */

import org.backend.dto.LoginRequest;
import org.backend.vo.LoginResponse;
import org.backend.entity.User;
import org.backend.mapper.UserMapper;
import org.backend.service.UserService;
import org.backend.utils.JwtUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.HashMap;

@Service
public class UserServiceImpl implements UserService {

    @Autowired
    private UserMapper userMapper;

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
            return null;
        }

        boolean matches = passwordEncoder.matches(
                request.getPassword(),
                user.getPassword()
        );

        if (!matches) {
            return null;
        }

        HashMap<String, Object> claims = new HashMap<>();
        claims.put("userId", user.getId());
        claims.put("role", user.getRole());

        String token = jwtUtils.generateJWT(claims);

        return new LoginResponse(
                token,
                user.getId(),
                user.getUsername(),
                user.getRole(),
                user.getAvatar()
        );
    }
}

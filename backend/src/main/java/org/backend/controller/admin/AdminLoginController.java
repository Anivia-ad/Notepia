package org.backend.controller.admin;

import jakarta.validation.Valid;
import org.backend.dto.LoginRequest;
import org.backend.entity.Result;
import org.backend.entity.User;
import org.backend.exception.BusinessException;
import org.backend.mapper.UserMapper;
import org.backend.utils.JwtUtils;
import org.backend.vo.LoginResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;

import static org.backend.constant.MessageConstant.ADMIN_ACCESS_FORBIDDEN;
import static org.backend.constant.MessageConstant.USERNAME_OR_PASSWORD_ERROR;

@RestController
@RequestMapping("/api/admin")
public class AdminLoginController {
    private static final int ADMIN_ROLE = 1;

    @Autowired
    private UserMapper userMapper;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtils jwtUtils;

    @PostMapping("/login")
    public Result<LoginResponse> login(@Valid @RequestBody LoginRequest request) {
        User user = userMapper.findByUsername(request.getUsername());

        if (user == null || !passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            throw new BusinessException(USERNAME_OR_PASSWORD_ERROR);
        }

        if (user.getRole() == null || user.getRole() != ADMIN_ROLE) {
            throw new BusinessException(ADMIN_ACCESS_FORBIDDEN);
        }

        HashMap<String, Object> claims = new HashMap<>();
        claims.put("userId", user.getId());
        claims.put("role", user.getRole());

        String token = jwtUtils.generateAdminToken(claims);

        LoginResponse response = new LoginResponse(
                token,
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getRole(),
                user.getAvatar()
        );

        return Result.success(response);
    }
}

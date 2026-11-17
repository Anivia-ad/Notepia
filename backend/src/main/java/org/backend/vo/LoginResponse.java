package org.backend.vo;

/**
 * 登录成功响应对象，返回令牌与用户基础信息。
 */

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class LoginResponse {
    private String token;
    private Integer userId;
    private String username;
    private String email;
    private Integer role;
    private String avatar;
    private String nickname;

    public LoginResponse(
            String token,
            Integer userId,
            String username,
            String email,
            Integer role,
            String avatar) {
        this(token, userId, username, email, role, avatar, null);
    }
}

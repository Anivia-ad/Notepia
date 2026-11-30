package org.backend.vo;

import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * 登录成功响应对象，返回令牌与用户基础信息。
 */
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

    /**
     * 是否为第三方首次自动建号（普通登录/注册为 null，序列化时省略）。
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    private Boolean isNewUser;

    public LoginResponse(
            String token,
            Integer userId,
            String username,
            String email,
            Integer role,
            String avatar) {
        this(token, userId, username, email, role, avatar, null, null);
    }

    public LoginResponse(
            String token,
            Integer userId,
            String username,
            String email,
            Integer role,
            String avatar,
            String nickname) {
        this(token, userId, username, email, role, avatar, nickname, null);
    }
}
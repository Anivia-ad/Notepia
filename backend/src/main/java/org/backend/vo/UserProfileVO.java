package org.backend.vo;


import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@AllArgsConstructor
@NoArgsConstructor
public class UserProfileVO {
    private Long userId;           // 用户ID
    private String username;       // 用户名（登录账号）
    private String signature;      // 个人签名
    private String avatar;         // 头像URL
    private Integer followers;     // 粉丝数
    private Integer following;     // 关注数
}

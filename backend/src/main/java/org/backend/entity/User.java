package org.backend.entity;

/**
 * 用户实体，映射系统用户基础资料与角色信息。
 */

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class User {
    private Integer id;
    private String username;
    private String email;
    private String password;
    private String avatar;
    private Integer role;
    private String signature;      // 个人签名
    private Integer followers;     // 粉丝数
    private Integer following;     // 关注数
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}

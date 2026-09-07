package org.backend.entity;

/**
 * 用户实体，映射系统用户基础资料与角色信息。
 */

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class User {
    private Integer id;
    private String username;
    private String email;
    private String password;
    private String avatar;
    private String nickname;
    private String bio;
    private Integer role;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}

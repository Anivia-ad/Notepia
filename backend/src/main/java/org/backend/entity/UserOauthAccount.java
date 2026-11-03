package org.backend.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserOauthAccount {
    private Integer id;
    private Integer userId;
    private String provider;
    private String providerUserId;
    private String providerUsername;
    private String email;
    private Boolean emailVerified;
    private String avatar;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}

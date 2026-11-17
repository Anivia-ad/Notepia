package org.backend.entity;

/**
 * 当前登录用户信息模型，供请求上下文在处理链路中传递。
 */

import lombok.Data;

@Data
public class CurrentUser {
    private Integer userId;
    private Integer role;

    public CurrentUser() {
    }

    public CurrentUser(Integer userId, Integer role) {
        this.userId = userId;
        this.role = role;
    }

    public Integer getUserId() {
        return userId;
    }

    public void setUserId(Integer userId) {
        this.userId = userId;
    }

    public Integer getRole() {
        return role;
    }

    public void setRole(Integer role) {
        this.role = role;
    }
}

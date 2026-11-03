package org.backend.entity;

/**
 * 当前登录用户信息模型，供请求上下文在处理链路中传递。
 */

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class CurrentUser {
    private Integer userId;
    private Integer role;
}

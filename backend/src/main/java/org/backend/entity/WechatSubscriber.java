package org.backend.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/**
 * 微信公众号订阅状态实体，与第三方账号绑定表 user_oauth_account 解耦。
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class WechatSubscriber {

    public static final int SUBSCRIBED = 1;
    public static final int UNSUBSCRIBED = 0;

    private Long id;
    private String openid;
    private Integer subscribed;
    private LocalDateTime subscribeTime;
    private LocalDateTime unsubscribeTime;
    private String lastScene;
    private LocalDateTime createTime;
    private LocalDateTime updateTime;
}

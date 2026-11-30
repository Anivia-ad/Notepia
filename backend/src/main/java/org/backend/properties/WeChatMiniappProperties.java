package org.backend.properties;

import cn.hutool.core.util.StrUtil;
import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * 微信小程序（Miniapp）独立配置属性，与公众号（mp）配置严格隔离。
 */
@Data
@Component
@ConfigurationProperties(prefix = "notepia.wechat.miniapp")
public class WeChatMiniappProperties {
    /**
     * 小程序 AppID
     */
    private String appId = "";

    /**
     * 小程序 AppSecret（仅后端环境变量或本地未提交配置注入，严禁进入前端）
     */
    private String appSecret = "";

    /**
     * 微信 code2Session 接口地址（可配置以便单元测试替换为本地 mock 地址）
     */
    private String code2sessionUrl = "";

    public boolean isConfigured() {
        return StrUtil.isNotBlank(appId) && StrUtil.isNotBlank(appSecret);
    }
}

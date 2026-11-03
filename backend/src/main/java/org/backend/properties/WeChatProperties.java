package org.backend.properties;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * 微信公众号基础与进阶配置属性
 * 为后续模板消息、客服消息、菜单管理和网页授权统一提供凭证管理
 */
@Data
@Component
@ConfigurationProperties(prefix = "notepia.wechat")
public class WeChatProperties {

    /**
     * 公众号 AppID
     */
    private String appId = "";

    /**
     * 公众号 AppSecret
     */
    private String secret = "";

    /**
     * 接口配置信息 Token
     */
    private String token = "wechatToken123";

    /**
     * 消息加解密密钥 EncodingAESKey (安全模式)
     */
    private String aesKey = "";

    public String getAppId() {
        return appId;
    }

    public void setAppId(String appId) {
        this.appId = appId;
    }

    public String getSecret() {
        return secret;
    }

    public void setSecret(String secret) {
        this.secret = secret;
    }

    public String getToken() {
        return token;
    }

    public void setToken(String token) {
        this.token = token;
    }

    public String getAesKey() {
        return aesKey;
    }

    public void setAesKey(String aesKey) {
        this.aesKey = aesKey;
    }
}

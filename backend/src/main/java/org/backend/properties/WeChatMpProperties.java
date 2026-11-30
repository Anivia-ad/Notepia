package org.backend.properties;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * 微信公众号（MP）独立配置属性，与小程序（miniapp）配置严格隔离。
 * 为公众号接入验签、模板消息、客服消息、菜单管理和网页授权提供凭证管理。
 */
@Data
@Component
@ConfigurationProperties(prefix = "notepia.wechat.mp")
public class WeChatMpProperties {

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
    private String token = "";

    /**
     * 消息加解密密钥 EncodingAESKey (安全模式)
     */
    private String aesKey = "";

    /**
     * 前端访问根路径，用于 view 类型菜单跳转拼接，如 http://localhost:5173 或内网穿透域名
     */
    private String frontendUrl = "http://localhost:5173";

    /**
     * 后端访问根路径，用于网页授权回调与重定向，如 http://3e0b37ca.r33.cpolar.top 或 http://localhost:8080
     */
    private String backendUrl = "http://localhost:8080";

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

    public String getFrontendUrl() {
        return frontendUrl;
    }

    public void setFrontendUrl(String frontendUrl) {
        this.frontendUrl = frontendUrl;
    }

    public String getBackendUrl() {
        return backendUrl;
    }

    public void setBackendUrl(String backendUrl) {
        this.backendUrl = backendUrl;
    }

    public String resolvedFrontendUrl() {
        return trimTrailingSlash(frontendUrl);
    }

    public String resolvedBackendUrl() {
        return trimTrailingSlash(backendUrl);
    }

    private static String trimTrailingSlash(String url) {
        if (url != null && url.endsWith("/")) {
            return url.substring(0, url.length() - 1);
        }
        return url == null ? "" : url;
    }
}

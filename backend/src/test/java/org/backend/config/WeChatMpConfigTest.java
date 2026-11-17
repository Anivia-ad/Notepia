package org.backend.config;

import me.chanjar.weixin.mp.api.WxMpService;
import org.backend.properties.WeChatProperties;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class WeChatMpConfigTest {

    @Test
    @DisplayName("WxMpService 初始化并绑定配置凭证")
    void testWxMpServiceInit() {
        WeChatProperties properties = new WeChatProperties();
        properties.setAppId("test_app_id");
        properties.setSecret("test_secret");
        properties.setToken("my_token");
        properties.setAesKey("aes_key_123");

        WeChatMpConfig config = new WeChatMpConfig();
        WxMpService service = config.wxMpService(properties);

        assertNotNull(service);
        assertEquals("test_app_id", service.getWxMpConfigStorage().getAppId());
        assertEquals("test_secret", service.getWxMpConfigStorage().getSecret());
        assertEquals("my_token", service.getWxMpConfigStorage().getToken());
        assertEquals("aes_key_123", service.getWxMpConfigStorage().getAesKey());
    }
}

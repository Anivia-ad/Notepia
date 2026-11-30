package org.backend.config;

import me.chanjar.weixin.mp.api.WxMpService;
import org.backend.properties.WeChatMpProperties;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class WeChatMpConfigTest {

    @Test
    @DisplayName("WxMpService 初始化并绑定公众号独立配置凭证")
    void testWxMpServiceInit() {
        WeChatMpProperties properties = new WeChatMpProperties();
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

    @Test
    @DisplayName("WeChatMpProperties 仅绑定 notepia.wechat.mp 前缀，不误读顶层或 miniapp 配置")
    void testWeChatMpPropertiesPrefixIsolation() {
        MapConfigurationPropertySource source = new MapConfigurationPropertySource(Map.of(
                "notepia.wechat.app-id", "legacy_root_app_id",
                "notepia.wechat.secret", "legacy_root_secret",
                "notepia.wechat.miniapp.app-id", "miniapp_app_id",
                "notepia.wechat.miniapp.app-secret", "miniapp_secret",
                "notepia.wechat.mp.app-id", "mp_app_id",
                "notepia.wechat.mp.secret", "mp_secret",
                "notepia.wechat.mp.token", "mp_token"
        ));

        WeChatMpProperties bound = new Binder(source)
                .bindOrCreate("notepia.wechat.mp", WeChatMpProperties.class);

        assertEquals("mp_app_id", bound.getAppId());
        assertEquals("mp_secret", bound.getSecret());
        assertEquals("mp_token", bound.getToken());

        MapConfigurationPropertySource withoutMpSource = new MapConfigurationPropertySource(Map.of(
                "notepia.wechat.app-id", "legacy_root_app_id",
                "notepia.wechat.miniapp.app-id", "miniapp_app_id"
        ));
        WeChatMpProperties emptyWhenOnlyOtherPrefixes = new Binder(withoutMpSource)
                .bindOrCreate("notepia.wechat.mp", WeChatMpProperties.class);

        assertEquals("", emptyWhenOnlyOtherPrefixes.getAppId());
        assertEquals("", emptyWhenOnlyOtherPrefixes.getSecret());
    }
}

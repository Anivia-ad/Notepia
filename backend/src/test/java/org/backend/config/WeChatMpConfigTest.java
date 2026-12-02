package org.backend.config;

import me.chanjar.weixin.common.api.WxConsts;
import me.chanjar.weixin.mp.api.WxMpMessageRouter;
import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutTextMessage;
import org.backend.constant.WeChatMenuConstant;
import org.backend.mapper.WechatSubscriberMapper;
import org.backend.properties.WeChatMpProperties;
import org.backend.service.NoteService;
import org.backend.service.wechat.MenuClickHandler;
import org.backend.service.wechat.SubscribeHandler;
import org.backend.service.wechat.TextMessageHandler;
import org.backend.service.wechat.UnsubscribeHandler;
import org.backend.service.wechat.WeChatQrSceneSubscriberHook;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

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

    @Test
    @DisplayName("messageRouter 同步路由 CLICK/SUBSCRIBE/UNSUBSCRIBE/TEXT 且不被默认内存去重误拦同秒事件")
    void testMessageRouterRoutesAllBasicTypesSynchronously() {
        WeChatMpConfig config = new WeChatMpConfig();
        WxMpService wxMpService = mock(WxMpService.class);
        WechatSubscriberMapper subscriberMapper = mock(WechatSubscriberMapper.class);
        NoteService noteService = mock(NoteService.class);
        WeChatMpProperties mpProperties = new WeChatMpProperties();

        WxMpMessageRouter router = config.messageRouter(
                wxMpService,
                new MenuClickHandler(),
                new SubscribeHandler(subscriberMapper, (WeChatQrSceneSubscriberHook) null),
                new UnsubscribeHandler(subscriberMapper),
                new TextMessageHandler(noteService, mpProperties)
        );

        WxMpXmlMessage subscribeMsg = new WxMpXmlMessage();
        subscribeMsg.setMsgType(WxConsts.XmlMsgType.EVENT);
        subscribeMsg.setEvent(WxConsts.EventType.SUBSCRIBE);
        subscribeMsg.setFromUser("u_same_sec");
        subscribeMsg.setToUser("gh_official");
        subscribeMsg.setCreateTime(1700000500L);
        WxMpXmlOutTextMessage subOut = assertInstanceOf(WxMpXmlOutTextMessage.class, router.route(subscribeMsg));
        assertTrue(subOut.getContent().contains("NotePia"));

        WxMpXmlMessage unsubscribeMsg = new WxMpXmlMessage();
        unsubscribeMsg.setMsgType(WxConsts.XmlMsgType.EVENT);
        unsubscribeMsg.setEvent(WxConsts.EventType.UNSUBSCRIBE);
        unsubscribeMsg.setFromUser("u_same_sec");
        unsubscribeMsg.setToUser("gh_official");
        unsubscribeMsg.setCreateTime(1700000500L);
        assertNull(router.route(unsubscribeMsg));
        verify(subscriberMapper).upsertUnsubscribe(any(), any(), any());

        WxMpXmlMessage clickMsg = new WxMpXmlMessage();
        clickMsg.setMsgType(WxConsts.XmlMsgType.EVENT);
        clickMsg.setEvent(WxConsts.EventType.CLICK);
        clickMsg.setEventKey(WeChatMenuConstant.MENU_ABOUT);
        clickMsg.setFromUser("u_click");
        clickMsg.setToUser("gh_official");
        WxMpXmlOutTextMessage clickOut = assertInstanceOf(WxMpXmlOutTextMessage.class, router.route(clickMsg));
        assertTrue(clickOut.getContent().contains("NotePia"));

        WxMpXmlMessage textMsg = new WxMpXmlMessage();
        textMsg.setMsgType(WxConsts.XmlMsgType.TEXT);
        textMsg.setContent("帮助");
        textMsg.setFromUser("u_text");
        textMsg.setToUser("gh_official");
        WxMpXmlOutTextMessage textOut = assertInstanceOf(WxMpXmlOutTextMessage.class, router.route(textMsg));
        assertTrue(textOut.getContent().contains("使用指南"));
    }
}

package org.backend.service.wechat;

import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutTextMessage;
import org.backend.entity.WechatSubscriber;
import org.backend.mapper.WechatSubscriberMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SubscribeHandlerTest {

    private final WechatSubscriberMapper subscriberMapper = mock(WechatSubscriberMapper.class);
    private final WxMpService wxMpService = mock(WxMpService.class);

    @Test
    @DisplayName("普通关注事件写入 subscribed=1 且返回包含菜单与关键词指引的被动文本")
    void handlePlainSubscribePersistsStateAndReturnsWelcomeText() {
        SubscribeHandler handler = new SubscribeHandler(subscriberMapper, (WeChatQrSceneSubscriberHook) null);

        WxMpXmlMessage message = buildSubscribeMessage("openid_plain", "gh_notepia", null);
        WxMpXmlOutMessage out = handler.handle(message, Map.of(), wxMpService, null);

        WxMpXmlOutTextMessage textOut = assertInstanceOf(WxMpXmlOutTextMessage.class, out);
        assertEquals("gh_notepia", textOut.getFromUserName());
        assertEquals("openid_plain", textOut.getToUserName());
        assertTrue(textOut.getContent().contains("NotePia"));
        assertTrue(textOut.getContent().contains("发现笔记"));
        assertTrue(textOut.getContent().contains("帮助"));
        assertTrue(textOut.getContent().contains("搜"));
        assertTrue(textOut.getContent().contains("扫码登录 / 关于"));
        assertFalse(textOut.getContent().contains("关于反馈"));

        ArgumentCaptor<WechatSubscriber> captor = ArgumentCaptor.forClass(WechatSubscriber.class);
        verify(subscriberMapper).upsertSubscribe(captor.capture());
        WechatSubscriber saved = captor.getValue();
        assertEquals("openid_plain", saved.getOpenid());
        assertEquals(WechatSubscriber.SUBSCRIBED, saved.getSubscribed());
        assertNotNull(saved.getSubscribeTime());
        assertNotNull(saved.getCreateTime());
        assertNotNull(saved.getUpdateTime());
        assertNull(saved.getLastScene());
    }

    @Test
    @DisplayName("带参关注记录 qrscene_demo 并在无扩展实现时返回默认欢迎语")
    void handleQrSceneSubscribeWithoutHookSavesRawSceneAndReturnsDefaultWelcome() {
        SubscribeHandler handler = new SubscribeHandler(subscriberMapper, (WeChatQrSceneSubscriberHook) null);

        WxMpXmlMessage message = buildSubscribeMessage("openid_qr", "gh_notepia", "qrscene_demo");
        WxMpXmlOutMessage out = handler.handle(message, Map.of(), wxMpService, null);

        WxMpXmlOutTextMessage textOut = assertInstanceOf(WxMpXmlOutTextMessage.class, out);
        assertTrue(textOut.getContent().contains("NotePia"));

        ArgumentCaptor<WechatSubscriber> captor = ArgumentCaptor.forClass(WechatSubscriber.class);
        verify(subscriberMapper).upsertSubscribe(captor.capture());
        assertEquals("qrscene_demo", captor.getValue().getLastScene());
        assertEquals(WechatSubscriber.SUBSCRIBED, captor.getValue().getSubscribed());
    }

    @Test
    @DisplayName("带参关注存在扩展点实现时剥离 qrscene_ 前缀透传并支持自定义回复")
    void handleQrSceneSubscribeDelegatesToHookWithStrippedScene() {
        WeChatQrSceneSubscriberHook hook = mock(WeChatQrSceneSubscriberHook.class);
        when(hook.onQrSceneSubscribe(any(), any(), any())).thenReturn("扫码绑定已受理，请返回网页端继续操作。");
        SubscribeHandler handler = new SubscribeHandler(subscriberMapper, hook);

        WxMpXmlMessage message = buildSubscribeMessage("openid_qr_hook", "gh_notepia", "qrscene_login_123");
        WxMpXmlOutMessage out = handler.handle(message, Map.of(), wxMpService, null);

        WxMpXmlOutTextMessage textOut = assertInstanceOf(WxMpXmlOutTextMessage.class, out);
        assertEquals("扫码绑定已受理，请返回网页端继续操作。", textOut.getContent());
        verify(hook).onQrSceneSubscribe("openid_qr_hook", "login_123", message);
    }

    @Test
    @DisplayName("扩展点返回空白或抛出异常、或写库失败时仍安全返回默认欢迎语且不泄露堆栈")
    void handleSubscribeFallsBackSafelyWhenHookOrDatabaseFails() {
        WeChatQrSceneSubscriberHook hook = mock(WeChatQrSceneSubscriberHook.class);
        when(hook.onQrSceneSubscribe(any(), any(), any())).thenThrow(new IllegalStateException("internal boom"));
        doThrow(new RuntimeException("db connection lost")).when(subscriberMapper).upsertSubscribe(any());
        SubscribeHandler handler = new SubscribeHandler(subscriberMapper, hook);

        WxMpXmlMessage message = buildSubscribeMessage("openid_err", "gh_notepia", "qrscene_bind_99");
        WxMpXmlOutMessage out = handler.handle(message, Map.of(), wxMpService, null);

        WxMpXmlOutTextMessage textOut = assertInstanceOf(WxMpXmlOutTextMessage.class, out);
        assertTrue(textOut.getContent().contains("欢迎关注 NotePia"));
        assertTrue(!textOut.getContent().contains("internal boom"));
        assertTrue(!textOut.getContent().contains("db connection lost"));
    }

    @Test
    @DisplayName("FromUserName 为空时不写库且仍返回引导文本")
    void handleBlankFromUserSkipsPersistence() {
        SubscribeHandler handler = new SubscribeHandler(subscriberMapper, (WeChatQrSceneSubscriberHook) null);

        WxMpXmlMessage message = buildSubscribeMessage("   ", "gh_notepia", null);
        WxMpXmlOutMessage out = handler.handle(message, Map.of(), wxMpService, null);

        WxMpXmlOutTextMessage textOut = assertInstanceOf(WxMpXmlOutTextMessage.class, out);
        assertTrue(textOut.getContent().contains("NotePia"));
        verify(subscriberMapper, never()).upsertSubscribe(any());
    }

    private static WxMpXmlMessage buildSubscribeMessage(String fromUser, String toUser, String eventKey) {
        WxMpXmlMessage message = new WxMpXmlMessage();
        message.setMsgType("event");
        message.setEvent("subscribe");
        message.setFromUser(fromUser);
        message.setToUser(toUser);
        message.setEventKey(eventKey);
        message.setCreateTime(1700000000L);
        return message;
    }
}

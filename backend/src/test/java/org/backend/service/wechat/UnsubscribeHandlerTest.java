package org.backend.service.wechat;

import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutMessage;
import org.backend.mapper.UserOauthAccountMapper;
import org.backend.mapper.WechatSubscriberMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

class UnsubscribeHandlerTest {

    private final WechatSubscriberMapper subscriberMapper = mock(WechatSubscriberMapper.class);
    private final WxMpService wxMpService = mock(WxMpService.class);

    @Test
    @DisplayName("取关事件仅更新 wechat_subscriber 订阅状态为 0，返回 null 且不依赖绑定表 Mapper")
    void handleUnsubscribeUpdatesSubscriberOnlyAndPreservesOauthBinding() {
        UnsubscribeHandler handler = new UnsubscribeHandler(subscriberMapper);

        WxMpXmlMessage message = new WxMpXmlMessage();
        message.setMsgType("event");
        message.setEvent("unsubscribe");
        message.setFromUser("openid_unsub");
        message.setToUser("gh_notepia");
        message.setCreateTime(1700000100L);

        WxMpXmlOutMessage out = handler.handle(message, Map.of(), wxMpService, null);

        assertNull(out);
        verify(subscriberMapper).upsertUnsubscribe(eq("openid_unsub"), any(LocalDateTime.class), any(LocalDateTime.class));

        // 架构约束校验：UnsubscribeHandler 不持有或依赖 UserOauthAccountMapper，确保绝不误删 user_oauth_account
        for (Field field : UnsubscribeHandler.class.getDeclaredFields()) {
            assertFalse(UserOauthAccountMapper.class.isAssignableFrom(field.getType()));
        }
        for (Constructor<?> constructor : UnsubscribeHandler.class.getDeclaredConstructors()) {
            assertFalse(Arrays.asList(constructor.getParameterTypes()).contains(UserOauthAccountMapper.class));
        }
    }

    @Test
    @DisplayName("FromUserName 为空时不写库；写库异常时兜底返回 null 不抛异常")
    void handleBlankUserOrMapperErrorReturnsNullSafely() {
        UnsubscribeHandler handler = new UnsubscribeHandler(subscriberMapper);

        WxMpXmlMessage blankMessage = new WxMpXmlMessage();
        blankMessage.setFromUser(" ");
        assertNull(handler.handle(blankMessage, Map.of(), wxMpService, null));
        verify(subscriberMapper, never()).upsertUnsubscribe(any(), any(), any());

        doThrow(new RuntimeException("db timeout"))
                .when(subscriberMapper)
                .upsertUnsubscribe(any(), any(), any());
        WxMpXmlMessage validMessage = new WxMpXmlMessage();
        validMessage.setFromUser("openid_err");
        assertNull(handler.handle(validMessage, Map.of(), wxMpService, null));
    }
}

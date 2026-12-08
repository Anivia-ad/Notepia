package org.backend.service.wechat;

import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutTextMessage;
import org.backend.constant.WeChatMenuConstant;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

class MenuClickHandlerTest {

    private final MenuClickHandler handler = new MenuClickHandler();
    private final WxMpService wxMpService = mock(WxMpService.class);

    @Test
    @DisplayName("保留的扫码登录与关于 CLICK 事件返回对应文本回复并交换收发双方")
    void activeMenuKeysReturnExpectedReplies() {
        WxMpXmlOutTextMessage qrReply = invokeClick(WeChatMenuConstant.MENU_QR_LOGIN);
        assertEquals("gh_official", qrReply.getFromUserName());
        assertEquals("user_openid", qrReply.getToUserName());
        assertTrue(qrReply.getContent().contains("二维码"));

        WxMpXmlOutTextMessage aboutReply = invokeClick(WeChatMenuConstant.MENU_ABOUT);
        assertEquals("gh_official", aboutReply.getFromUserName());
        assertEquals("user_openid", aboutReply.getToUserName());
        assertEquals("卢嘉亮\n郑泽森\n陈炜明", aboutReply.getContent());
    }

    @Test
    @DisplayName("已裁减的占位 AI key 与未知 key 统一返回建设中兜底提示")
    void prunedAndUnknownMenuKeysReturnFallbackMessage() {
        assertEquals("功能建设中，敬请期待！", invokeClick("MENU_TODAY_SELECTION").getContent());
        assertEquals("功能建设中，敬请期待！", invokeClick("MENU_AI_QUIZ").getContent());
        assertEquals("功能建设中，敬请期待！", invokeClick("MENU_AI_SUMMARY").getContent());
        assertEquals("功能建设中，敬请期待！", invokeClick("MENU_UNKNOWN").getContent());
    }

    private WxMpXmlOutTextMessage invokeClick(String eventKey) {
        WxMpXmlMessage message = new WxMpXmlMessage();
        message.setFromUser("user_openid");
        message.setToUser("gh_official");
        message.setEventKey(eventKey);

        WxMpXmlOutMessage out = handler.handle(message, Map.of(), wxMpService, null);
        return assertInstanceOf(WxMpXmlOutTextMessage.class, out);
    }
}

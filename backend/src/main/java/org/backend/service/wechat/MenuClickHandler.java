package org.backend.service.wechat;

import me.chanjar.weixin.common.session.WxSessionManager;
import me.chanjar.weixin.mp.api.WxMpMessageHandler;
import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutMessage;
import org.backend.constant.WeChatMenuConstant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
public class MenuClickHandler implements WxMpMessageHandler {
    private static final Logger log = LoggerFactory.getLogger(MenuClickHandler.class);

    @Override
    public WxMpXmlOutMessage handle(WxMpXmlMessage wxMessage,
                                    Map<String, Object> context,
                                    WxMpService wxMpService,
                                    WxSessionManager sessionManager) {
        String eventKey = wxMessage.getEventKey();
        log.info("收到微信菜单 CLICK 事件: fromUser={}, eventKey={}", wxMessage.getFromUser(),
                eventKey);

        String replyText;
        if (WeChatMenuConstant.MENU_TODAY_SELECTION.equals(eventKey)) {
            replyText = "今日精选笔记正在整理中，请点击【热门精选】浏览社区优质内容！";
        } else if (WeChatMenuConstant.MENU_AI_QUIZ.equals(eventKey)) {
            replyText = "随堂测验正在连接 AI 出题引擎，近期上线，敬请期待！";
        } else if (WeChatMenuConstant.MENU_AI_SUMMARY.equals(eventKey)) {
            replyText = "速读摘要指南：回复“总结+笔记ID”（例如：总结1024）即可获取 AI 核心要点提炼。";
        } else if (WeChatMenuConstant.MENU_QR_LOGIN.equals(eventKey)) {
            replyText = "如需在网页端登录，请在电脑端打开登录弹窗，并使用微信扫描屏幕上的二维码。";
        } else if (WeChatMenuConstant.MENU_ABOUT.equals(eventKey)) {
            replyText = "NotePia 校园笔记分享与 AI 助学平台\n当前版本：v1.0.0-demo\n感谢你的关注与支持！";
        } else {
            replyText = "功能建设中，敬请期待！";
        }

        return WxMpXmlOutMessage.TEXT()
                .content(replyText)
                .fromUser(wxMessage.getToUser())
                .toUser(wxMessage.getFromUser())
                .build();
    }
}

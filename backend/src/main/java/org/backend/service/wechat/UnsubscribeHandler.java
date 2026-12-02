package org.backend.service.wechat;

import me.chanjar.weixin.common.session.WxSessionManager;
import me.chanjar.weixin.mp.api.WxMpMessageHandler;
import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutMessage;
import org.backend.mapper.WechatSubscriberMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * 微信公众号取关（UNSUBSCRIBE）事件处理器。
 * 仅更新 wechat_subscriber.subscribed 为 0 并记录取关时间，严禁删除 user_oauth_account 绑定记录。
 */
@Component
public class UnsubscribeHandler implements WxMpMessageHandler {

    private static final Logger log = LoggerFactory.getLogger(UnsubscribeHandler.class);

    private final WechatSubscriberMapper wechatSubscriberMapper;

    public UnsubscribeHandler(WechatSubscriberMapper wechatSubscriberMapper) {
        this.wechatSubscriberMapper = wechatSubscriberMapper;
    }

    @Override
    public WxMpXmlOutMessage handle(WxMpXmlMessage wxMessage,
                                    Map<String, Object> context,
                                    WxMpService wxMpService,
                                    WxSessionManager sessionManager) {
        String openid = trimToNull(wxMessage.getFromUser());
        if (openid == null) {
            log.warn("收到微信取关事件但 FromUserName 为空，跳过订阅状态更新");
            return null;
        }

        LocalDateTime now = LocalDateTime.now();
        try {
            wechatSubscriberMapper.upsertUnsubscribe(openid, now, now);
            log.info("公众号取关状态已更新为未订阅（保留既有账号绑定关系）: openid={}", openid);
        } catch (Exception e) {
            log.error("公众号取关状态更新异常: openid={}", openid, e);
        }
        return null;
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}

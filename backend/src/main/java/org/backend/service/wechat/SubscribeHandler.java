package org.backend.service.wechat;

import me.chanjar.weixin.common.session.WxSessionManager;
import me.chanjar.weixin.mp.api.WxMpMessageHandler;
import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutMessage;
import org.backend.entity.WechatSubscriber;
import org.backend.mapper.WechatSubscriberMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Map;

/**
 * 微信公众号关注（SUBSCRIBE）事件处理器。
 * 负责维护 wechat_subscriber 订阅状态、识别 qrscene_* 并透传扩展点，5 秒内返回引导文本 XML。
 */
@Component
public class SubscribeHandler implements WxMpMessageHandler {

    private static final Logger log = LoggerFactory.getLogger(SubscribeHandler.class);
    public static final String QRSCENE_PREFIX = "qrscene_";
    private static final int MAX_SCENE_LENGTH = 128;

    private static final String DEFAULT_WELCOME_TEXT = """
            欢迎关注 NotePia 校园笔记分享与 AI 助学平台！

            你可以通过底部菜单快速使用：
            - 「发现笔记」：热门精选 / 课程分类 / Markdown 创作
            - 「AI 助学」：对话研讨 / 思维导图
            - 「我的服务」：快捷登录 / 我的笔记 / 扫码登录 / 关于反馈

            也可以直接向我发送指令：
            - 回复「帮助」查看全部功能与操作说明
            - 回复「搜 关键词」（如：搜 Spring）快速获取社区公开笔记""";

    private final WechatSubscriberMapper wechatSubscriberMapper;
    private final WeChatQrSceneSubscriberHook qrSceneSubscriberHook;

    @Autowired
    public SubscribeHandler(WechatSubscriberMapper wechatSubscriberMapper,
                            ObjectProvider<WeChatQrSceneSubscriberHook> qrSceneSubscriberHookProvider) {
        this(wechatSubscriberMapper,
                qrSceneSubscriberHookProvider == null ? null : qrSceneSubscriberHookProvider.getIfAvailable());
    }

    public SubscribeHandler(WechatSubscriberMapper wechatSubscriberMapper,
                            WeChatQrSceneSubscriberHook qrSceneSubscriberHook) {
        this.wechatSubscriberMapper = wechatSubscriberMapper;
        this.qrSceneSubscriberHook = qrSceneSubscriberHook;
    }

    @Override
    public WxMpXmlOutMessage handle(WxMpXmlMessage wxMessage,
                                    Map<String, Object> context,
                                    WxMpService wxMpService,
                                    WxSessionManager sessionManager) {
        String openid = trimToNull(wxMessage.getFromUser());
        String rawScene = normalizeScene(wxMessage.getEventKey());
        LocalDateTime now = LocalDateTime.now();

        persistSubscription(openid, rawScene, now);

        String replyText = resolveWelcomeReply(openid, rawScene, wxMessage);
        return WxMpXmlOutMessage.TEXT()
                .content(replyText)
                .fromUser(wxMessage.getToUser())
                .toUser(wxMessage.getFromUser())
                .build();
    }

    private void persistSubscription(String openid, String rawScene, LocalDateTime now) {
        if (openid == null) {
            log.warn("收到微信关注事件但 FromUserName 为空，跳过订阅状态落库");
            return;
        }
        try {
            WechatSubscriber subscriber = WechatSubscriber.builder()
                    .openid(openid)
                    .subscribed(WechatSubscriber.SUBSCRIBED)
                    .subscribeTime(now)
                    .lastScene(rawScene)
                    .createTime(now)
                    .updateTime(now)
                    .build();
            wechatSubscriberMapper.upsertSubscribe(subscriber);
            log.info("公众号关注状态已更新: openid={}, hasQrScene={}", openid,
                    rawScene != null && rawScene.startsWith(QRSCENE_PREFIX));
        } catch (Exception e) {
            log.error("公众号关注状态写库异常: openid={}", openid, e);
        }
    }

    private String resolveWelcomeReply(String openid, String rawScene, WxMpXmlMessage wxMessage) {
        if (rawScene == null || !rawScene.startsWith(QRSCENE_PREFIX)) {
            return DEFAULT_WELCOME_TEXT;
        }
        String scene = rawScene.substring(QRSCENE_PREFIX.length()).trim();
        log.info("检测到带参关注场景值: openid={}, scene={}", openid, scene);
        if (scene.isEmpty() || qrSceneSubscriberHook == null) {
            return DEFAULT_WELCOME_TEXT;
        }
        try {
            String customReply = qrSceneSubscriberHook.onQrSceneSubscribe(openid, scene, wxMessage);
            if (customReply != null && !customReply.isBlank()) {
                return customReply;
            }
        } catch (Exception e) {
            log.error("处理 qrscene 扩展点异常，已降级默认欢迎语: openid={}, scene={}", openid, scene, e);
        }
        return DEFAULT_WELCOME_TEXT;
    }

    private static String normalizeScene(String eventKey) {
        String trimmed = trimToNull(eventKey);
        if (trimmed == null) {
            return null;
        }
        return trimmed.length() > MAX_SCENE_LENGTH ? trimmed.substring(0, MAX_SCENE_LENGTH) : trimmed;
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}

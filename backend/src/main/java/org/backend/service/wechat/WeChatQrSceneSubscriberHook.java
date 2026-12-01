package org.backend.service.wechat;

import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;

/**
 * 公众号带参二维码关注（qrscene_*）扩展点接口。
 *
 * <p>Story 11.3 仅定义扩展契约并在 {@link SubscribeHandler} 中剥离 {@code qrscene_} 前缀后透传调用；
 * Story 11.4 落地扫码登录或账号绑定处理器实现该接口后即可自动接管带参关注场景。</p>
 */
@FunctionalInterface
public interface WeChatQrSceneSubscriberHook {

    /**
     * 处理剥离 {@code qrscene_} 前缀后的关注场景值。
     *
     * @param openid    关注用户的公众号 OpenID
     * @param scene     剥离 {@code qrscene_} 前缀后的场景值
     * @param wxMessage 原始微信关注 XML 消息
     * @return 自定义被动文本回复内容；返回 {@code null} 或空白字符串时回退默认欢迎语
     */
    String onQrSceneSubscribe(String openid, String scene, WxMpXmlMessage wxMessage);
}

package org.backend.service.impl;

import me.chanjar.weixin.mp.api.WxMpService;
import org.backend.service.WeChatService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * 微信公众号服务实现
 * 基于 WxJava WxMpService 统一实现接入验签，并为后续模板消息、客服消息、菜单及网页授权预留扩展
 */
@Service
public class WeChatServiceImpl implements WeChatService {

    private static final Logger log = LoggerFactory.getLogger(WeChatServiceImpl.class);

    private final WxMpService wxMpService;

    public WeChatServiceImpl(WxMpService wxMpService) {
        this.wxMpService = wxMpService;
    }

    @Override
    public String verifyPortal(String signature, String timestamp, String nonce, String echostr) {
        boolean valid = wxMpService.checkSignature(timestamp, nonce, signature);
        if (valid) {
            log.info("微信接入验签成功: timestamp={}, nonce={}", timestamp, nonce);
            return echostr;
        }
        log.warn("微信接入验签失败: signature={}, timestamp={}, nonce={}", signature, timestamp, nonce);
        return null;
    }
}

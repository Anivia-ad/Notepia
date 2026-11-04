package org.backend.service.impl;

import me.chanjar.weixin.mp.api.WxMpMessageRouter;
import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutMessage;
import org.backend.service.WeChatService;
import me.chanjar.weixin.common.bean.WxJsapiSignature;
import me.chanjar.weixin.common.error.WxErrorException;
import org.backend.exception.BusinessException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * 微信公众号服务实现
 * 基于 WxJava WxMpService 统一实现接入验签与消息路由
 */
@Service
public class WeChatServiceImpl implements WeChatService {

    private static final Logger log = LoggerFactory.getLogger(WeChatServiceImpl.class);

    private final WxMpService wxMpService;
    private final WxMpMessageRouter messageRouter;

    public WeChatServiceImpl(WxMpService wxMpService) {
        this(wxMpService, null);
    }

    @Autowired
    public WeChatServiceImpl(WxMpService wxMpService, WxMpMessageRouter messageRouter) {
        this.wxMpService = wxMpService;
        this.messageRouter = messageRouter;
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

    @Override
    public String routeMessage(String requestBody, String signature, String timestamp,
                               String nonce, String encType, String msgSignature) {
        if (!wxMpService.checkSignature(timestamp, nonce, signature)) {
            log.warn("非法微信请求签名: signature={}, timestamp={}, nonce={}", signature, timestamp, nonce);
            return "Invalid signature";
        }

        if (messageRouter == null) {
            log.warn("WxMpMessageRouter 未配置，跳过消息路由处理");
            return "success";
        }

        try {
            boolean isAes = "aes".equalsIgnoreCase(encType);
            WxMpXmlMessage inMessage;
            if (isAes) {
                inMessage = WxMpXmlMessage.fromEncryptedXml(requestBody,
                        wxMpService.getWxMpConfigStorage(), timestamp, nonce, msgSignature);
            } else {
                inMessage = WxMpXmlMessage.fromXml(requestBody);
            }

            WxMpXmlOutMessage outMessage = messageRouter.route(inMessage);
            if (outMessage == null) {
                return "success";
            }

            return isAes ? outMessage.toEncryptedXml(wxMpService.getWxMpConfigStorage()) : outMessage.toXml();
        } catch (Exception e) {
            log.error("微信消息路由处理异常", e);
            return "success";
        }
    }

    @Override
    public WxJsapiSignature createJsapiSignature(String url) {
        try {
            log.info("生成微信 JSSDK 签名: url={}", url);
            return wxMpService.createJsapiSignature(url);
        } catch (WxErrorException e) {
            log.error("生成微信 JSSDK 签名失败: url={}, errCode={}, errMsg={}",
                    url, e.getError().getErrorCode(), e.getError().getErrorMsg(), e);
            throw new BusinessException("生成 JSSDK 签名失败: " + e.getError().getErrorMsg());
        }
    }
}

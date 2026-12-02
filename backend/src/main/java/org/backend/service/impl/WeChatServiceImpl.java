package org.backend.service.impl;

import me.chanjar.weixin.common.bean.WxJsapiSignature;
import me.chanjar.weixin.common.error.WxErrorException;
import me.chanjar.weixin.mp.api.WxMpMessageRouter;
import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutMessage;
import org.backend.exception.BusinessException;
import org.backend.service.WeChatService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Locale;

/**
 * 微信公众号服务实现
 * 基于 WxJava WxMpService 统一实现接入验签、Redis 短期幂等防重与消息路由
 */
@Service
public class WeChatServiceImpl implements WeChatService {

    private static final Logger log = LoggerFactory.getLogger(WeChatServiceImpl.class);
    static final String MESSAGE_DEDUP_KEY_PREFIX = "wechat:mp:msg:dedup:";
    static final Duration MESSAGE_DEDUP_TTL = Duration.ofSeconds(60);

    private final WxMpService wxMpService;
    private final WxMpMessageRouter messageRouter;
    private final StringRedisTemplate stringRedisTemplate;

    public WeChatServiceImpl(WxMpService wxMpService) {
        this(wxMpService, null, null);
    }

    public WeChatServiceImpl(WxMpService wxMpService, WxMpMessageRouter messageRouter) {
        this(wxMpService, messageRouter, null);
    }

    @Autowired
    public WeChatServiceImpl(WxMpService wxMpService,
                             WxMpMessageRouter messageRouter,
                             @Autowired(required = false) StringRedisTemplate stringRedisTemplate) {
        this.wxMpService = wxMpService;
        this.messageRouter = messageRouter;
        this.stringRedisTemplate = stringRedisTemplate;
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

            if (inMessage == null) {
                return "success";
            }

            if (!tryAcquireDedupLock(inMessage)) {
                return "success";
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

    private boolean tryAcquireDedupLock(WxMpXmlMessage inMessage) {
        if (stringRedisTemplate == null) {
            return true;
        }
        String dedupKey = buildDedupKey(inMessage);
        if (dedupKey == null) {
            return true;
        }
        try {
            Boolean acquired = stringRedisTemplate.opsForValue().setIfAbsent(dedupKey, "1", MESSAGE_DEDUP_TTL);
            if (Boolean.FALSE.equals(acquired)) {
                log.info("拦截重复微信推送报文: dedupKey={}", dedupKey);
                return false;
            }
            return true;
        } catch (Exception e) {
            log.warn("微信消息幂等去重 Redis 访问异常，已降级放行: dedupKey={}", dedupKey, e);
            return true;
        }
    }

    static String buildDedupKey(WxMpXmlMessage inMessage) {
        if (inMessage == null) {
            return null;
        }
        if (inMessage.getMsgId() != null) {
            return MESSAGE_DEDUP_KEY_PREFIX + "msg:" + inMessage.getMsgId();
        }
        String fromUser = trimToNull(inMessage.getFromUser());
        Long createTime = inMessage.getCreateTime();
        if (fromUser == null || createTime == null) {
            return null;
        }
        String event = trimToNull(inMessage.getEvent());
        String msgType = trimToNull(inMessage.getMsgType());
        String discriminator = (event != null ? event : (msgType != null ? msgType : "unknown"))
                .toLowerCase(Locale.ROOT);
        return MESSAGE_DEDUP_KEY_PREFIX + "event:" + fromUser + ":" + createTime + ":" + discriminator;
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}

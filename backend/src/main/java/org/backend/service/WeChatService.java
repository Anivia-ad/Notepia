package org.backend.service;

public interface WeChatService {

    /**
     * 微信服务器接入验签
     *
     * @param signature 微信加密签名
     * @param timestamp 时间戳
     * @param nonce     随机数
     * @param echostr   随机字符串
     * @return 验签通过返回 echostr，验签不通过返回 null
     */
    String verifyPortal(String signature, String timestamp, String nonce, String echostr);
}

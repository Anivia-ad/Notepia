package org.backend.service;

import me.chanjar.weixin.common.bean.WxJsapiSignature;

public interface WeChatService {

    /**
     * 微信接入认证 GET 验签
     */
    String verifyPortal(String signature, String timestamp, String nonce, String echostr);

    /**
     * 微信消息与事件推送 POST 路由处理
     *
     * @param requestBody  微信推送的 XML 报文
     * @param signature    微信加密签名
     * @param timestamp    时间戳
     * @param nonce        随机数
     * @param encType      加密类型（安全模式下为 aes，明文模式为 null）
     * @param msgSignature 消息体签名（安全模式必需）
     * @return 响应给微信服务器的 XML 报文，若无即时回复返回 success 或空串
     */
    String routeMessage(String requestBody, String signature, String timestamp,
                        String nonce, String encType, String msgSignature);

    /**
     * 生成微信 JSSDK 页面权限验证配置签名
     *
     * @param url 当前网页的完整 URL（不包含 # 及其后面部分）
     * @return 包含 appId, timestamp, nonceStr, signature 的签名对象
     */
    WxJsapiSignature createJsapiSignature(String url);
}

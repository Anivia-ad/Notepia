package org.backend.controller;

import org.backend.service.WeChatService;
import me.chanjar.weixin.common.bean.WxJsapiSignature;
import org.backend.entity.Result;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 微信公众号服务器接口接入与事件回调控制器
 */
@RestController
public class WeChatController {

    private static final Logger log = LoggerFactory.getLogger(WeChatController.class);

    private final WeChatService weChatService;

    public WeChatController(WeChatService weChatService) {
        this.weChatService = weChatService;
    }

    /**
     * 接收微信服务器发送的接入校验 GET 请求
     * 同时支持 /wechat 与 /api/wechat
     */
    @GetMapping(value = {"/wechat", "/api/wechat"}, produces = MediaType.TEXT_PLAIN_VALUE)
    public ResponseEntity<String> verify(
            @RequestParam(name = "signature", required = false) String signature,
            @RequestParam(name = "timestamp", required = false) String timestamp,
            @RequestParam(name = "nonce", required = false) String nonce,
            @RequestParam(name = "echostr", required = false) String echostr) {

        if (signature == null || timestamp == null || nonce == null || echostr == null) {
            log.warn("微信接入请求缺少必要参数: signature={}, timestamp={}, nonce={}, echostr={}",
                    signature, timestamp, nonce, echostr);
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body("Missing required parameters");
        }

        String verifiedEchostr = weChatService.verifyPortal(signature, timestamp, nonce, echostr);
        if (verifiedEchostr != null) {
            return ResponseEntity.ok(verifiedEchostr);
        }

        return ResponseEntity.status(HttpStatus.FORBIDDEN).body("Invalid signature");
    }

    /**
     * 接收微信服务器推送的消息与事件 POST 请求
     * 同时支持 /wechat 与 /api/wechat
     */
    @PostMapping(value = {"/wechat", "/api/wechat"}, produces = {MediaType.APPLICATION_XML_VALUE, MediaType.TEXT_PLAIN_VALUE})
    public ResponseEntity<String> handleMessage(
            @RequestBody String requestBody,
            @RequestParam(name = "signature", required = false) String signature,
            @RequestParam(name = "timestamp", required = false) String timestamp,
            @RequestParam(name = "nonce", required = false) String nonce,
            @RequestParam(name = "encrypt_type", required = false) String encType,
            @RequestParam(name = "msg_signature", required = false) String msgSignature) {

        String response = weChatService.routeMessage(requestBody, signature, timestamp, nonce, encType, msgSignature);
        return ResponseEntity.ok(response != null ? response : "success");
    }

    /**
     * 获取微信 JSSDK 注入配置（签名参数）
     */
    @GetMapping("/api/wechat/jssdk/config")
    public Result<WxJsapiSignature> getJsSdkConfig(@RequestParam("url") String url) {
        WxJsapiSignature signature = weChatService.createJsapiSignature(url);
        return Result.success(signature);
    }
}

package org.backend.config;

import me.chanjar.weixin.common.api.WxConsts;
import me.chanjar.weixin.mp.api.WxMpMessageRouter;
import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.api.impl.WxMpServiceImpl;
import me.chanjar.weixin.mp.config.impl.WxMpDefaultConfigImpl;
import org.backend.properties.WeChatMpProperties;
import org.backend.service.wechat.MenuClickHandler;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 微信公众号 WxJava 核心服务 Bean 配置
 * 统一管理 WxMpService 单例，为接入认证及后续的模板消息、客服消息、菜单管理、网页授权提供基础能力支撑
 */
@Configuration
public class WeChatMpConfig {

    private static final Logger log = LoggerFactory.getLogger(WeChatMpConfig.class);

    @Bean
    public WxMpService wxMpService(WeChatMpProperties properties) {
        WxMpDefaultConfigImpl config = new WxMpDefaultConfigImpl();
        config.setAppId(properties.getAppId());
        config.setSecret(properties.getSecret());
        config.setToken(properties.getToken());
        config.setAesKey(properties.getAesKey());

        WxMpService service = new WxMpServiceImpl();
        service.setWxMpConfigStorage(config);

        log.info("WxJava WxMpService 初始化完成, Token 配置状态: {}", properties.getToken() != null && !properties.getToken().isBlank());
        return service;
    }

    @Bean
    public WxMpMessageRouter messageRouter(WxMpService wxMpService, MenuClickHandler
            menuClickHandler) {
        WxMpMessageRouter router = new WxMpMessageRouter(wxMpService);
        router.rule()
                .async(false)
                .msgType(WxConsts.XmlMsgType.EVENT)
                .event(WxConsts.EventType.CLICK)
                .handler(menuClickHandler)
                .end();
        return router;
    }
}

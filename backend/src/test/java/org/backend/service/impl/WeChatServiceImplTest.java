package org.backend.service.impl;

import me.chanjar.weixin.mp.api.WxMpMessageRouter;
import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;
import org.backend.config.WeChatMpConfig;
import org.backend.dto.NoteSearchQueryParam;
import org.backend.entity.WechatSubscriber;
import org.backend.mapper.WechatSubscriberMapper;
import org.backend.properties.WeChatMpProperties;
import org.backend.service.NoteService;
import org.backend.service.wechat.MenuClickHandler;
import org.backend.service.wechat.SubscribeHandler;
import org.backend.service.wechat.TextMessageHandler;
import org.backend.service.wechat.UnsubscribeHandler;
import org.backend.service.wechat.WeChatQrSceneSubscriberHook;
import org.backend.vo.NoteSearchItemVO;
import org.backend.vo.PageResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class WeChatServiceImplTest {

    private WxMpService wxMpService;
    private WechatSubscriberMapper subscriberMapper;
    private NoteService noteService;
    private StringRedisTemplate redisTemplate;
    private ValueOperations<String, String> valueOps;
    private Map<String, String> dedupStore;
    private WxMpMessageRouter messageRouter;
    private WeChatServiceImpl weChatService;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        wxMpService = mock(WxMpService.class);
        when(wxMpService.checkSignature("100", "200", "sig_ok")).thenReturn(true);
        when(wxMpService.checkSignature("100", "200", "sig_bad")).thenReturn(false);

        subscriberMapper = mock(WechatSubscriberMapper.class);
        noteService = mock(NoteService.class);
        WeChatMpProperties mpProperties = new WeChatMpProperties();
        mpProperties.setFrontendUrl("https://notepia.example.com");

        messageRouter = new WeChatMpConfig().messageRouter(
                wxMpService,
                new MenuClickHandler(),
                new SubscribeHandler(subscriberMapper, (WeChatQrSceneSubscriberHook) null),
                new UnsubscribeHandler(subscriberMapper),
                new TextMessageHandler(noteService, mpProperties)
        );

        dedupStore = new ConcurrentHashMap<>();
        redisTemplate = mock(StringRedisTemplate.class);
        valueOps = mock(ValueOperations.class);
        when(redisTemplate.opsForValue()).thenReturn(valueOps);
        when(valueOps.setIfAbsent(anyString(), anyString(), any(Duration.class)))
                .thenAnswer(inv -> dedupStore.putIfAbsent(inv.getArgument(0), inv.getArgument(1)) == null);

        weChatService = new WeChatServiceImpl(wxMpService, messageRouter, redisTemplate);
    }

    @Test
    @DisplayName("验签有效时返回 echostr，验签无效时返回 null")
    void testVerifyPortal() {
        WeChatServiceImpl service = new WeChatServiceImpl(wxMpService);

        assertEquals("echostr_val", service.verifyPortal("sig_ok", "100", "200", "echostr_val"));
        assertNull(service.verifyPortal("sig_bad", "100", "200", "echostr_val"));
    }

    @Test
    @DisplayName("routeMessage 验签失败直接返回 Invalid signature 且不触发 Redis 或路由")
    void routeMessageRejectsInvalidSignature() {
        String xml = textXml("openid_1", "gh_1", "帮助", 1700000000L, 9001L);

        String response = weChatService.routeMessage(xml, "sig_bad", "100", "200", null, null);

        assertEquals("Invalid signature", response);
        verifyNoInteractions(redisTemplate, subscriberMapper, noteService);
    }

    @Test
    @DisplayName("普通文本消息按 MsgId 在 Redis 短期幂等去重，重放返回 success 不重复路由")
    void routeMessageDeduplicatesTextMessageByMsgId() {
        when(noteService.search(any(NoteSearchQueryParam.class))).thenReturn(new PageResult<>(
                1L,
                List.of(new NoteSearchItemVO(7, "Spring Boot 核心笔记", "正文", 1, "Java", 2, "u", "U", 10, LocalDateTime.now()))
        ));
        String xml = textXml("openid_1", "gh_1", "搜 Spring", 1700000001L, 888888L);

        String first = weChatService.routeMessage(xml, "sig_ok", "100", "200", null, null);
        String second = weChatService.routeMessage(xml, "sig_ok", "100", "200", null, null);

        assertTrue(first.contains("<MsgType><![CDATA[text]]></MsgType>"));
        assertTrue(first.contains("https://notepia.example.com/notes/7"));
        assertEquals("success", second);
        verify(noteService, times(1)).search(any(NoteSearchQueryParam.class));
        assertTrue(dedupStore.containsKey("wechat:mp:msg:dedup:msg:888888"));
    }

    @Test
    @DisplayName("事件消息按 FromUserName+CreateTime+Event 幂等去重，且同秒不同事件互不拦截")
    void routeMessageDeduplicatesEventsAndDistinguishesDifferentEventTypesInSameSecond() {
        String subscribeXml = eventXml("openid_evt", "gh_1", "subscribe", "qrscene_demo", 1700000200L);
        String unsubscribeXml = eventXml("openid_evt", "gh_1", "unsubscribe", null, 1700000200L);

        String subFirst = weChatService.routeMessage(subscribeXml, "sig_ok", "100", "200", null, null);
        String subReplay = weChatService.routeMessage(subscribeXml, "sig_ok", "100", "200", null, null);
        String unsubFirst = weChatService.routeMessage(unsubscribeXml, "sig_ok", "100", "200", null, null);
        String unsubReplay = weChatService.routeMessage(unsubscribeXml, "sig_ok", "100", "200", null, null);

        assertTrue(subFirst.contains("欢迎关注 NotePia"));
        assertEquals("success", subReplay);
        assertEquals("success", unsubFirst);
        assertEquals("success", unsubReplay);

        verify(subscriberMapper, times(1)).upsertSubscribe(any(WechatSubscriber.class));
        verify(subscriberMapper, times(1)).upsertUnsubscribe(any(), any(), any());
        assertTrue(dedupStore.containsKey("wechat:mp:msg:dedup:event:openid_evt:1700000200:subscribe"));
        assertTrue(dedupStore.containsKey("wechat:mp:msg:dedup:event:openid_evt:1700000200:unsubscribe"));
    }

    @Test
    @DisplayName("Redis 去重异常时降级放行；畸形 XML 或路由异常兜底返回 success 且不泄露堆栈")
    void routeMessageDegradesSafelyOnRedisOrRouterErrors() {
        when(valueOps.setIfAbsent(anyString(), anyString(), any(Duration.class)))
                .thenThrow(new RuntimeException("redis unavailable"));

        String helpXml = textXml("openid_help", "gh_1", "帮助", 1700000300L, 77777L);
        String helpReply = weChatService.routeMessage(helpXml, "sig_ok", "100", "200", null, null);
        assertTrue(helpReply.contains("NotePia 公众号使用指南"));

        String brokenXmlReply = weChatService.routeMessage("<broken", "sig_ok", "100", "200", null, null);
        assertEquals("success", brokenXmlReply);

        WxMpMessageRouter failingRouter = mock(WxMpMessageRouter.class);
        when(failingRouter.route(any(WxMpXmlMessage.class))).thenThrow(new IllegalStateException("secret stack detail"));
        WeChatServiceImpl failingService = new WeChatServiceImpl(wxMpService, failingRouter, null);
        String routerFailReply = failingService.routeMessage(helpXml, "sig_ok", "100", "200", null, null);
        assertEquals("success", routerFailReply);
        assertFalse(routerFailReply.contains("secret stack detail"));
    }

    private static String textXml(String fromUser, String toUser, String content, long createTime, long msgId) {
        return """
                <xml>
                  <ToUserName><![CDATA[%s]]></ToUserName>
                  <FromUserName><![CDATA[%s]]></FromUserName>
                  <CreateTime>%d</CreateTime>
                  <MsgType><![CDATA[text]]></MsgType>
                  <Content><![CDATA[%s]]></Content>
                  <MsgId>%d</MsgId>
                </xml>
                """.formatted(toUser, fromUser, createTime, content, msgId);
    }

    private static String eventXml(String fromUser, String toUser, String event, String eventKey, long createTime) {
        String keyXml = eventKey == null ? "" : "<EventKey><![CDATA[" + eventKey + "]]></EventKey>";
        return """
                <xml>
                  <ToUserName><![CDATA[%s]]></ToUserName>
                  <FromUserName><![CDATA[%s]]></FromUserName>
                  <CreateTime>%d</CreateTime>
                  <MsgType><![CDATA[event]]></MsgType>
                  <Event><![CDATA[%s]]></Event>
                  %s
                </xml>
                """.formatted(toUser, fromUser, createTime, event, keyXml);
    }
}

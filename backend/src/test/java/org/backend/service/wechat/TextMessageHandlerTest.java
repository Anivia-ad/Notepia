package org.backend.service.wechat;

import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutTextMessage;
import org.backend.dto.NoteSearchQueryParam;
import org.backend.properties.WeChatMpProperties;
import org.backend.service.NoteService;
import org.backend.vo.NoteSearchItemVO;
import org.backend.vo.PageResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TextMessageHandlerTest {

    private final NoteService noteService = mock(NoteService.class);
    private final WxMpService wxMpService = mock(WxMpService.class);
    private WeChatMpProperties properties;
    private TextMessageHandler handler;

    @BeforeEach
    void setUp() {
        properties = new WeChatMpProperties();
        properties.setFrontendUrl("https://notepia.example.com/");
        handler = new TextMessageHandler(noteService, properties);
    }

    @Test
    @DisplayName("发送 帮助 返回菜单功能与指令说明，不触发笔记检索")
    void helpKeywordReturnsMenuAndCommandGuide() {
        WxMpXmlOutTextMessage reply = invokeText("  帮助  ");

        assertEquals("gh_notepia", reply.getFromUserName());
        assertEquals("openid_user", reply.getToUserName());
        assertTrue(reply.getContent().contains("发现笔记"));
        assertTrue(reply.getContent().contains("AI 助学"));
        assertTrue(reply.getContent().contains("我的服务"));
        assertTrue(reply.getContent().contains("搜 关键词"));
        assertTrue(reply.getContent().contains("扫码登录 / 关于"));
        assertFalse(reply.getContent().contains("关于反馈"));
        verify(noteService, never()).search(any());
        verify(noteService, never()).detail(any());
    }

    @Test
    @DisplayName("发送 搜 <关键词> 复用公开笔记搜索返回最多 3 条标题与规范链接，且不递增浏览量")
    void searchKeywordReturnsTop3PublicNotesWithoutIncrementingViewCount() {
        List<NoteSearchItemVO> rows = List.of(
                noteItem(11, "Spring Boot 自动装配\n原理解析"),
                noteItem(22, "Spring Security 过滤器链"),
                noteItem(33, "Spring Cloud 笔记"),
                noteItem(44, "第 4 条不应出现")
        );
        when(noteService.search(any(NoteSearchQueryParam.class))).thenReturn(new PageResult<>(4L, rows));

        WxMpXmlOutTextMessage reply = invokeText("搜　Spring ");

        ArgumentCaptor<NoteSearchQueryParam> captor = ArgumentCaptor.forClass(NoteSearchQueryParam.class);
        verify(noteService).search(captor.capture());
        assertEquals("Spring", captor.getValue().getKeyword());
        assertEquals(1, captor.getValue().getPage());
        assertEquals(3, captor.getValue().getPageSize());
        assertEquals("popular", captor.getValue().getSort());
        verify(noteService, never()).detail(any());

        String text = reply.getContent();
        assertTrue(text.contains("1. Spring Boot 自动装配 原理解析"));
        assertTrue(text.contains("https://notepia.example.com/notes/11"));
        assertTrue(text.contains("2. Spring Security 过滤器链"));
        assertTrue(text.contains("https://notepia.example.com/notes/22"));
        assertTrue(text.contains("3. Spring Cloud 笔记"));
        assertTrue(text.contains("https://notepia.example.com/notes/33"));
        assertFalse(text.contains("第 4 条不应出现"));
        assertFalse(text.contains("/notes/44"));
        assertFalse(text.contains("com//notes"));
    }

    @Test
    @DisplayName("搜 <关键词> 无结果、空关键词、超长关键词及服务异常均返回安全友好提示")
    void searchEmptyInvalidAndExceptionCasesReturnSafeGuidance() {
        when(noteService.search(any())).thenReturn(new PageResult<>(0L, List.of()));
        WxMpXmlOutTextMessage emptyReply = invokeText("搜 不存在的课程");
        assertTrue(emptyReply.getContent().contains("未找到与「不存在的课程」相关的公开笔记"));

        WxMpXmlOutTextMessage missingKeywordReply = invokeText("搜");
        assertTrue(missingKeywordReply.getContent().contains("例如：搜 Spring"));

        WxMpXmlOutTextMessage blankKeywordReply = invokeText("搜   ");
        assertTrue(blankKeywordReply.getContent().contains("例如：搜 Spring"));

        WxMpXmlOutTextMessage tooLongReply = invokeText("搜 " + "a".repeat(101));
        assertTrue(tooLongReply.getContent().contains("100"));

        when(noteService.search(any())).thenThrow(new IllegalStateException("MySQL syntax leak"));
        WxMpXmlOutTextMessage errorReply = invokeText("搜 Java");
        assertTrue(errorReply.getContent().contains("暂时繁忙"));
        assertFalse(errorReply.getContent().contains("IllegalStateException"));
        assertFalse(errorReply.getContent().contains("MySQL syntax leak"));
    }

    @Test
    @DisplayName("未命中关键词及 AI 占位文本返回友好引导兜底文案，不触发 LLM 或搜索")
    void unmatchedTextReturnsFriendlyFallback() {
        for (String input : List.of("你好", "搜索Spring", "总结 12", "测验 12", "")) {
            WxMpXmlOutTextMessage reply = invokeText(input);
            assertTrue(reply.getContent().contains("帮助"), "input=" + input);
            assertTrue(reply.getContent().contains("搜 关键词"), "input=" + input);
        }
        verify(noteService, never()).search(any());
        verify(noteService, never()).detail(any());
    }

    private WxMpXmlOutTextMessage invokeText(String content) {
        WxMpXmlMessage message = new WxMpXmlMessage();
        message.setMsgType("text");
        message.setContent(content);
        message.setFromUser("openid_user");
        message.setToUser("gh_notepia");
        message.setMsgId(10001L);

        WxMpXmlOutMessage out = handler.handle(message, Map.of(), wxMpService, null);
        return assertInstanceOf(WxMpXmlOutTextMessage.class, out);
    }

    private static NoteSearchItemVO noteItem(Integer id, String title) {
        return new NoteSearchItemVO(id, title, "内容摘要", 1, "计算机网络", 10, "alice", "Alice", 50, LocalDateTime.now());
    }
}

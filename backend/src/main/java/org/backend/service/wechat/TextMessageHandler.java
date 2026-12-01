package org.backend.service.wechat;

import me.chanjar.weixin.common.session.WxSessionManager;
import me.chanjar.weixin.mp.api.WxMpMessageHandler;
import me.chanjar.weixin.mp.api.WxMpService;
import me.chanjar.weixin.mp.bean.message.WxMpXmlMessage;
import me.chanjar.weixin.mp.bean.message.WxMpXmlOutMessage;
import org.backend.dto.NoteSearchQueryParam;
import org.backend.properties.WeChatMpProperties;
import org.backend.service.NoteService;
import org.backend.vo.NoteSearchItemVO;
import org.backend.vo.PageResult;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

/**
 * 微信公众号文本消息（TEXT）基础关键词自动回复处理器。
 * 同步轻量响应：帮助、搜 &lt;关键词&gt;（Top 3 公开笔记）、默认引导兜底。
 */
@Component
public class TextMessageHandler implements WxMpMessageHandler {

    private static final Logger log = LoggerFactory.getLogger(TextMessageHandler.class);
    private static final int SEARCH_TOP_LIMIT = 3;
    private static final int MAX_KEYWORD_LENGTH = 100;

    private static final String HELP_TEXT = """
            NotePia 公众号使用指南：

            1. 发送「搜 关键词」（例如：搜 Spring）
               快速检索社区热门公开笔记并获取直达链接（最多展示前 3 条）。
            2. 点击底部菜单：
               - 发现笔记：热门精选 / 课程分类 / Markdown 创作
               - AI 助学：对话研讨 / 思维导图
               - 我的服务：快捷登录 / 我的笔记 / 扫码登录 / 关于反馈
            3. 发送「帮助」可随时再次查看本说明。""";

    private static final String FALLBACK_TEXT = """
            暂未识别你的指令。
            - 发送「搜 关键词」（如：搜 Spring）可检索公开笔记
            - 发送「帮助」可查看菜单功能与指令说明
            - 也可直接点击底部菜单进入 NotePia 社区""";

    private final NoteService noteService;
    private final WeChatMpProperties weChatMpProperties;

    public TextMessageHandler(NoteService noteService, WeChatMpProperties weChatMpProperties) {
        this.noteService = noteService;
        this.weChatMpProperties = weChatMpProperties;
    }

    @Override
    public WxMpXmlOutMessage handle(WxMpXmlMessage wxMessage,
                                    Map<String, Object> context,
                                    WxMpService wxMpService,
                                    WxSessionManager sessionManager) {
        String content = wxMessage.getContent() == null ? "" : wxMessage.getContent().trim();
        log.info("收到公众号文本消息: fromUser={}, contentLength={}", wxMessage.getFromUser(), content.length());

        String replyText = resolveReplyText(content);
        return WxMpXmlOutMessage.TEXT()
                .content(replyText)
                .fromUser(wxMessage.getToUser())
                .toUser(wxMessage.getFromUser())
                .build();
    }

    private String resolveReplyText(String content) {
        if ("帮助".equals(content)) {
            return HELP_TEXT;
        }
        if ("搜".equals(content)) {
            return "请在「搜」后输入关键词，例如：搜 Spring";
        }
        if (content.startsWith("搜") && content.length() > 1 && isSpaceOrIdeographicSpace(content.charAt(1))) {
            String keyword = content.substring(1).replace('\u3000', ' ').trim();
            return handleSearch(keyword);
        }
        return FALLBACK_TEXT;
    }

    private String handleSearch(String keyword) {
        if (keyword.isEmpty()) {
            return "请在「搜」后输入关键词，例如：搜 Spring";
        }
        if (keyword.length() > MAX_KEYWORD_LENGTH) {
            return "搜索关键词过长，请控制在 100 字以内。";
        }

        NoteSearchQueryParam queryParam = new NoteSearchQueryParam();
        queryParam.setKeyword(keyword);
        queryParam.setPage(1);
        queryParam.setPageSize(SEARCH_TOP_LIMIT);
        queryParam.setSort("popular");

        PageResult<NoteSearchItemVO> result;
        try {
            result = noteService.search(queryParam);
        } catch (Exception e) {
            log.error("公众号关键词检索公开笔记失败: keyword={}", keyword, e);
            return "笔记检索服务暂时繁忙，请稍后重试或点击底部菜单「发现笔记」浏览。";
        }

        List<NoteSearchItemVO> items = (result == null || result.getRows() == null)
                ? List.of()
                : result.getRows().stream()
                        .filter(item -> item != null && item.getId() != null)
                        .limit(SEARCH_TOP_LIMIT)
                        .toList();
        if (items.isEmpty()) {
            return "未找到与「" + keyword + "」相关的公开笔记，试试换个关键词，或点击底部菜单「发现笔记」浏览全部内容。";
        }

        String frontendUrl = weChatMpProperties.resolvedFrontendUrl();
        StringBuilder builder = new StringBuilder();
        builder.append("为你找到与「").append(keyword).append("」相关的精选公开笔记：\n");
        for (int i = 0; i < items.size(); i++) {
            NoteSearchItemVO item = items.get(i);
            String title = sanitizeTitle(item.getTitle());
            builder.append('\n')
                    .append(i + 1)
                    .append(". ")
                    .append(title)
                    .append('\n')
                    .append(frontendUrl)
                    .append("/notes/")
                    .append(item.getId());
        }
        builder.append("\n\n回复「帮助」查看更多指令。");
        return builder.toString();
    }

    private static boolean isSpaceOrIdeographicSpace(char ch) {
        return Character.isWhitespace(ch) || ch == '\u3000';
    }

    private static String sanitizeTitle(String title) {
        if (title == null) {
            return "未命名笔记";
        }
        String cleaned = title.replace('\r', ' ').replace('\n', ' ').trim();
        return cleaned.isEmpty() ? "未命名笔记" : cleaned;
    }
}

package org.backend.service.impl;

import cn.hutool.core.util.ObjectUtil;
import cn.hutool.core.util.StrUtil;
import lombok.extern.slf4j.Slf4j;
import org.backend.exception.BusinessException;
import org.backend.mapper.NoteMapper;
import org.backend.service.AiMindmapService;
import org.backend.utils.UserContextHolder;
import org.backend.vo.MindmapResponse;
import org.backend.vo.NoteDetailVO;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.stereotype.Service;

import static org.backend.constant.MessageConstant.*;

@Slf4j
@Service
public class AiMindmapServiceImpl implements AiMindmapService {
    private static final int MIN_MINDMAP_LENGTH = 4;
    private static final int NOTE_CONTENT_SOFT_LIMIT = 10000;
    private static final int NOTE_CONTENT_HARD_LIMIT = 12000;
    private static final int TRUNCATION_LOOKBACK = 1500;

    private static final String MINDMAP_SYSTEM_PROMPT = """
            你是 Markdown 笔记结构化助手，专门把笔记内容转换为 Markmap.js 可直接渲染的层级 Markdown 大纲。
            严格遵守以下输出契约：
            1. 只输出层级 Markdown 大纲，不要解释、不要前后缀、不要代码块包裹（不要使用 `` 包围）。
            2. 第一行必须是「# 」开头的根节点，使用笔记主题作为根标题。
            3. 二级及以下节点使用「## 」「### 」等标准标题层级，最多 4 层。
            4. 不允许编造笔记中不存在的信息；如果某段内容不足以拆分，则保留为单一节点。
            5. 不要输出表格、HTML、图片或链接，纯标题层级即可。
            """;

    private static final String MINDMAP_USER_PROMPT_TEMPLATE = """
            请基于下面的笔记内容生成思维导图大纲。
            
            笔记标题：%s
            所属课程：%s
            
            笔记 Markdown 正文：
            %s
            """;

    private final ChatClient chatClient;
    private final NoteMapper noteMapper;

    public AiMindmapServiceImpl(ChatClient.Builder chatClientBuilder, NoteMapper noteMapper) {
        this.chatClient = chatClientBuilder.build();
        this.noteMapper = noteMapper;
    }

    @Override
    public MindmapResponse generateMindmap(Integer noteId) {
        requireCurrentUserId();
        NoteDetailVO note = requireNote(noteId);
        String content = note.getContent() == null ? "" : note.getContent();
        String suffix = "";
        if (content.length() > NOTE_CONTENT_SOFT_LIMIT) {
            content = truncateMarkdownForPrompt(content);
            suffix = AI_NOTE_TRUNCATED_SUFFIX;
        }

        String userPrompt = MINDMAP_USER_PROMPT_TEMPLATE.formatted(
                note.getTitle(), note.getCourseName(), content) + suffix;
        String rawOutput;
        try {
            rawOutput = chatClient.prompt().system(MINDMAP_SYSTEM_PROMPT)
                    .user(userPrompt).call().content();
        } catch (Exception e) {
            log.warn("生成思维导图失败：noteId={}", noteId, e);
            throw new BusinessException(AI_MINDMAP_FAILED, e);
        }

        String sanitized = sanitizeMindmapMarkdown(rawOutput);
        if (StrUtil.isBlank(sanitized) || sanitized.length() < MIN_MINDMAP_LENGTH) {
            throw new BusinessException(AI_MINDMAP_EMPTY);
        }
        if (!sanitized.startsWith("# ")) {
            sanitized = AI_MINDMAP_ROOT_TITLE + sanitized;
        }
        return new MindmapResponse(sanitized);
    }

    private NoteDetailVO requireNote(Integer noteId) {
        if (ObjectUtil.isNull(noteId) || noteId < 1) throw new BusinessException(NOTE_NOT_FOUND);
        NoteDetailVO note = noteMapper.selectById(noteId);
        if (ObjectUtil.isNull(note)) throw new BusinessException(NOTE_NOT_FOUND);
        if (StrUtil.isBlank(note.getContent())) throw new BusinessException(AI_NOTE_EMPTY);
        return note;
    }

    private Integer requireCurrentUserId() {
        Integer userId = UserContextHolder.getUserId();
        if (ObjectUtil.isNull(userId)) throw new BusinessException(USER_NOT_LOGIN);
        return userId;
    }

    private String truncateMarkdownForPrompt(String content) {
        int hardCut = Math.min(content.length(), NOTE_CONTENT_HARD_LIMIT);
        String capped = content.substring(0, hardCut);
        int searchStart = Math.max(0, hardCut - TRUNCATION_LOOKBACK);
        int paragraphBreak = capped.lastIndexOf("\n\n", hardCut);
        int cutAt = paragraphBreak >= searchStart ? paragraphBreak : -1;
        if (cutAt < 0) {
            int lineBreak = capped.lastIndexOf('\n', hardCut);
            cutAt = lineBreak >= searchStart ? lineBreak : hardCut;
        }
        String truncated = capped.substring(0, cutAt);
        if (countOccurrences(truncated, "```") % 2 != 0) truncated += "\n```";
        return truncated;
    }

    private int countOccurrences(String haystack, String needle) {
        int count = 0;
        int idx = 0;
        while ((idx = haystack.indexOf(needle, idx)) != -1) {
            count++;
            idx += needle.length();
        }
        return count;
    }

    private String sanitizeMindmapMarkdown(String raw) {
        if (StrUtil.isBlank(raw)) return "";
        String trimmed = raw.trim();
        if (trimmed.startsWith("```")) {
            int firstNewline = trimmed.indexOf('\n');
            trimmed = firstNewline > 0 ? trimmed.substring(firstNewline + 1) : trimmed.substring(3);
            if (trimmed.endsWith("```")) trimmed = trimmed.substring(0, trimmed.length() - 3);
        }
        return trimmed.trim();
    }
}

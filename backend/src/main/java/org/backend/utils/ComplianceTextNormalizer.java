package org.backend.utils;

import cn.hutool.extra.pinyin.engine.pinyin4j.Pinyin4jEngine;
import com.github.houbb.opencc4j.util.ZhConverterUtil;
import org.springframework.web.util.HtmlUtils;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * 内容合规文本归一化。
 */
public final class ComplianceTextNormalizer {

    /**
     * 删除：
     * Z：空格与 Unicode 分隔符
     * P：标点
     * S：符号
     * Cf：零宽字符等格式字符
     */
    private static final char STRONG_BOUNDARY = '\u0001';

    private static final String STRONG_BOUNDARY_TEXT =
            String.valueOf(STRONG_BOUNDARY);

    private static final Pattern NON_PINYIN_CHARACTERS =
            Pattern.compile("[^a-z0-9]");

    private static final Pattern IGNORABLE_CHARACTERS =
            Pattern.compile("[\\p{Z}\\p{P}\\p{S}\\p{Cf}]");

    private static final Pattern MARKDOWN_LINK_DESTINATION =
            Pattern.compile("(?<!\\!)\\]\\([^\\r\\n)]*\\)");

    private static final Pattern MARKDOWN_IMAGE_DESTINATION =
            Pattern.compile("!\\[([^]\\r\\n]*)]\\([^\\r\\n)]*\\)");

    private static final Pattern MARKDOWN_REFERENCE_IMAGE =
            Pattern.compile("!\\[([^]\\r\\n]*)]\\[[^]\\r\\n]*]");

    private static final Pattern MARKDOWN_REFERENCE_LINK =
            Pattern.compile("(?<!\\!)\\]\\[[^]\\r\\n]*]");

    private static final Pattern HTML_COMMENT =
            Pattern.compile("(?s)<!--.*?-->");

    private static final Pattern HTML_TAG =
            Pattern.compile("</?[A-Za-z][^>]*>");


    private final Pinyin4jEngine pinyinEngine = new Pinyin4jEngine();

    private final List<Map.Entry<String, String>> replacementRules;

    /**
     * 按 key 长度倒序，优先替换较长拆字组合。
     */
    public ComplianceTextNormalizer(Map<String, String> replacementMap) {
        List<Map.Entry<String, String>> rules = new ArrayList<>(replacementMap.entrySet());

        rules.sort((left, right) ->
                Integer.compare(
                        right.getKey().length(),
                        left.getKey().length()
                )
        );

        this.replacementRules = List.copyOf(rules);
    }

    /**
     * 生成标准中文匹配通道。
     */
    public String canonicalize(String content) {
        if (content == null || content.isEmpty()) {
            return "";
        }

        String decodedContent = HtmlUtils.htmlUnescape(content);

        String rawCanonical = canonicalizeDecoded(decodedContent);
        String visibleContent = extractMarkdownVisibleText(decodedContent);
        String visibleCanonical = canonicalizeDecoded(visibleContent);

        if (visibleCanonical.equals(rawCanonical)
                || visibleCanonical.isEmpty()) {
            return rawCanonical;
        }

        return rawCanonical
                + STRONG_BOUNDARY
                + visibleCanonical;
    }

    /**
     * 将映射配置的 key/value 规范化到与正文相同的字符空间。
     */
    public static String canonicalizeRuleToken(String raw) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }

        String normalized = normalizeUnicode(raw);
        return IGNORABLE_CHARACTERS
                .matcher(normalized)
                .replaceAll("");
    }

    private String canonicalizeDecoded(String content) {
        String normalized = normalizeUnicode(content);

        normalized = removeNoisePreservingBoundaries(normalized);

        return applyReplacementRules(normalized);
    }

    private static String normalizeUnicode(String content) {
        String normalized = Normalizer.normalize(
                content,
                Normalizer.Form.NFKC
        );

        normalized = ZhConverterUtil.toSimple(normalized);
        return normalized.toLowerCase(Locale.ROOT);
    }

    private String extractMarkdownVisibleText(String content) {
        String visible = MARKDOWN_REFERENCE_IMAGE
                .matcher(content)
                .replaceAll("$1");
        visible = MARKDOWN_REFERENCE_LINK
                .matcher(visible)
                .replaceAll("]");
        visible = MARKDOWN_IMAGE_DESTINATION
                .matcher(visible)
                .replaceAll("$1");
        visible = MARKDOWN_LINK_DESTINATION
                .matcher(visible)
                .replaceAll("]");
        visible = HTML_COMMENT.matcher(visible).replaceAll("");
        return HTML_TAG.matcher(visible).replaceAll("");
    }

    /**
     * 将标准通道转换成无声调、无分隔符拼音。
     * <p>
     * 中文“敏感词”转换为“minganci”。
     * 同音字也会进入相同或相近的拼音表示。
     */
    public String toPinyin(String canonicalText) {
        if (canonicalText == null
                || canonicalText.isEmpty()) {
            return "";
        }

        String[] segments = canonicalText.split(
                Pattern.quote(STRONG_BOUNDARY_TEXT),
                -1
        );

        StringBuilder result =
                new StringBuilder(canonicalText.length());

        for (int index = 0;
             index < segments.length;
             index++) {

            if (index > 0) {
                result.append(STRONG_BOUNDARY);
            }

            result.append(
                    convertSegmentToPinyin(segments[index])
            );
        }

        return result.toString();
    }

    private String convertSegmentToPinyin(
            String segment
    ) {
        if (segment.isEmpty()) {
            return "";
        }

        String pinyin = pinyinEngine.getPinyin(
                segment,
                ""
        );

        pinyin = pinyin.toLowerCase(Locale.ROOT);

        return NON_PINYIN_CHARACTERS
                .matcher(pinyin)
                .replaceAll("");
    }

    private String applyReplacementRules(String text) {
        if (text.isEmpty()
                || replacementRules.isEmpty()) {
            return text;
        }

        StringBuilder result =
                new StringBuilder(text.length());

        int index = 0;

        while (index < text.length()) {
            Map.Entry<String, String> matchedRule =
                    null;

            for (Map.Entry<String, String> rule
                    : replacementRules) {
                if (text.startsWith(
                        rule.getKey(),
                        index
                )) {
                    matchedRule = rule;
                    break;
                }
            }

            if (matchedRule == null) {
                int codePoint =
                        text.codePointAt(index);

                result.appendCodePoint(codePoint);
                index += Character.charCount(codePoint);
                continue;
            }

            result.append(matchedRule.getValue());
            index += matchedRule.getKey().length();
        }

        return result.toString();
    }

    private String removeNoisePreservingBoundaries(
            String text
    ) {
        StringBuilder result =
                new StringBuilder(text.length());

        text.codePoints().forEach(codePoint -> {
            if (isStrongBoundary(codePoint)) {
                appendStrongBoundary(result);
                return;
            }

            if (isSoftIgnorable(codePoint)) {
                return;
            }

            result.appendCodePoint(codePoint);
        });

        /*
         * 删除结尾没有意义的边界。
         */
        if (result.length() > 0
                && result.charAt(result.length() - 1)
                == STRONG_BOUNDARY) {
            result.deleteCharAt(result.length() - 1);
        }

        return result.toString();
    }

    private boolean isStrongBoundary(int codePoint) {
        return switch (codePoint) {
            case '\n',
                 '\r',
                 '\t',
                 '\u2028',
                 '\u2029',
                 '。',
                 '！',
                 '？',
                 '；',
                 '!',
                 '?',
                 ';' -> true;
            default -> false;
        };
    }

    private boolean isSoftIgnorable(int codePoint) {
        int type = Character.getType(codePoint);

        return switch (type) {
            /*
             * 普通空格属于常见干扰字符，直接删除。
             */
            case Character.SPACE_SEPARATOR,
            /*
             * 逗号、连字符、下划线等普通标点。
             * 句号、问号等已在强边界中提前处理。
             */
                 Character.CONNECTOR_PUNCTUATION,
                 Character.DASH_PUNCTUATION,
                 Character.START_PUNCTUATION,
                 Character.END_PUNCTUATION,
                 Character.INITIAL_QUOTE_PUNCTUATION,
                 Character.FINAL_QUOTE_PUNCTUATION,
                 Character.OTHER_PUNCTUATION,
            /*
             * Emoji、货币符号、数学符号等。
             */
                 Character.MATH_SYMBOL,
                 Character.CURRENCY_SYMBOL,
                 Character.MODIFIER_SYMBOL,
                 Character.OTHER_SYMBOL,
            /*
             * 零宽字符、方向控制字符。
             */
                 Character.FORMAT,
            /*
             * 组合标记可用于给字符增加干扰。
             */
                 Character.NON_SPACING_MARK,
                 Character.COMBINING_SPACING_MARK,
                 Character.ENCLOSING_MARK,
            /*
             * 控制字符（\f、\b、\v 等），除了已在强边界处理的 \n、\r、\t。
             * 防止通过非主流控制字符插入干扰绕过匹配。
             */
                 Character.CONTROL -> true;
            default -> false;
        };
    }

    private void appendStrongBoundary(
            StringBuilder result
    ) {
        if (result.length() == 0) {
            return;
        }

        if (result.charAt(result.length() - 1)
                != STRONG_BOUNDARY) {
            result.append(STRONG_BOUNDARY);
        }
    }
}

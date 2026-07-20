package org.backend.utils;

import cn.hutool.extra.pinyin.engine.pinyin4j.Pinyin4jEngine;
import com.github.houbb.opencc4j.util.ZhConverterUtil;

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

    private static final Pattern IGNORABLE_CHARACTERS =
            Pattern.compile("[\\p{Z}\\p{P}\\p{S}\\p{Cf}]");

    private static final Pattern NON_PINYIN_CHARACTERS =
            Pattern.compile("[^a-z0-9]");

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

        String normalized = Normalizer.normalize(
                content,
                Normalizer.Form.NFKC
        );

        normalized = ZhConverterUtil.toSimple(normalized);
        normalized = normalized.toLowerCase(Locale.ROOT);
        normalized = applyReplacementRules(normalized);

        return IGNORABLE_CHARACTERS
                .matcher(normalized)
                .replaceAll("");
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

        String pinyin = pinyinEngine.getPinyin(
                canonicalText,
                ""
        );

        pinyin = pinyin.toLowerCase(Locale.ROOT);

        return NON_PINYIN_CHARACTERS
                .matcher(pinyin)
                .replaceAll("");
    }

    private String applyReplacementRules(String text) {
        String result = text;

        for (Map.Entry<String, String> rule
                : replacementRules) {
            result = result.replace(
                    rule.getKey(),
                    rule.getValue()
            );
        }

        return result;
    }
}

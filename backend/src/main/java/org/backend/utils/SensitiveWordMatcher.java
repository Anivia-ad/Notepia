package org.backend.utils;

import org.ahocorasick.trie.Trie;

import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.Set;

/**
 * 对 org.ahocorasick 的项目内封装。
 * 实例构建完成后只读，可被多个请求线程复用。
 */
public final class SensitiveWordMatcher {

    private static final char UTF8_BOM = '\uFEFF';

    private final Trie trie;
    private final boolean empty;
    private final int wordCount;

    public SensitiveWordMatcher(Collection<String> rawKeywords) {
        Set<String> keywords = normalizeKeywords(rawKeywords);

        this.empty = keywords.isEmpty();
        this.wordCount = keywords.size();
        this.trie = Trie.builder()
                .addKeywords(keywords)
                .build();
    }

    public static SensitiveWordMatcher empty() {
        return new SensitiveWordMatcher(Set.of());
    }

    /**
     * 判断文本是否命中一个关键词
     *
     * @param text
     * @return
     */
    public boolean contains(String text) {
        if (empty || text == null || text.isEmpty()) {
            return false;
        }

        return trie.containsMatch(text);
    }

    private Set<String> normalizeKeywords(Collection<String> rawKeywords) {
        Set<String> keywords = new LinkedHashSet<>();

        if (rawKeywords == null) {
            return keywords;
        }

        for (String rawKeyword : rawKeywords) {
            if (rawKeyword == null) {
                continue;
            }

            String keyword = rawKeyword.strip();
            if (!keyword.isEmpty() && keyword.charAt(0) == UTF8_BOM) {
                keyword = keyword.substring(1).strip();
            }

            if (!keyword.isEmpty()) {
                keywords.add(keyword);
            }
        }
        return keywords;
    }


}

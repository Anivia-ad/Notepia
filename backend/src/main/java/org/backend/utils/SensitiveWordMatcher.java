package org.backend.utils;

import java.util.*;

/**
 * 基于 Aho-Corasick 自动机的多关键词敏感词匹配器。
 * <p>
 * 构建分两个阶段：
 * 1. 将所有关键词插入 Trie，末尾节点标记 isOutput = true。
 * 2. BFS 逐层计算 fail 指针（最长真后缀对应节点），
 * 并将后缀链上的输出状态向当前节点传播。
 * <p>
 * 实例构建完成后只读，可被多个请求线程复用。
 */
public final class SensitiveWordMatcher {

    private static final char UTF8_BOM = '﻿';

    /**
     * AC 自动机节点。
     * <p>
     * children：字符到子节点的映射，构成 Trie 的转移边。
     * fail：失败指针，指向当前路径字符串的最长真后缀所在节点；
     * 匹配失败时沿 fail 链回退，等价于 KMP 的 next 数组。
     * isOutput：当前节点是否为某个关键词的终态；
     * 通过后缀链传播，也包含以当前位置结尾的更短关键词。
     */
    private static final class TrieNode {
        final Map<Character, TrieNode> children = new HashMap<>();
        TrieNode fail;
        boolean isOutput;
    }

    private final TrieNode root;
    private final boolean empty;
    private final int wordCount;

    public SensitiveWordMatcher(Collection<String> rawKeywords) {
        Set<String> keywords = normalizeKeywords(rawKeywords);
        this.empty = keywords.isEmpty();
        this.wordCount = keywords.size();
        this.root = buildAuto(keywords);
    }

    /**
     * 返回一个空词表的匹配器，对任意文本均返回 false。
     */
    public static SensitiveWordMatcher empty() {
        return new SensitiveWordMatcher(Set.of());
    }

    /**
     * 判断文本中是否存在至少一个关键词命中。
     * <p>
     * 时间复杂度 O(n)，n 为文本长度；fail 链回退均摊 O(1)，不会回头重扫。
     *
     * @param text 待检测文本
     * @return 存在命中时返回 true
     */
    public boolean contains(String text) {
        if (empty || text == null || text.isEmpty()) {
            return false;
        }
        TrieNode cur = root;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);

            // 沿 fail 链回退，直到找到有 c 出边的节点或回到 root
            while (cur != root && !cur.children.containsKey(c)) {
                cur = cur.fail;
            }

            // 尝试走 c 出边；若 root 也没有则原地停留在 root
            TrieNode next = cur.children.get(c);
            if (next != null) {
                cur = next;
            }

            if (cur.isOutput) {
                return true;
            }
        }
        return false;
    }

    /**
     * 构建 Aho-Corasick 自动机。
     *
     * <p><b>Phase 1 — 建 Trie</b>：将每个关键词逐字符插入前缀树，
     * 共享公共前缀，末尾节点标记 isOutput = true。
     *
     * <p><b>Phase 2 — BFS 建 fail 指针</b>：
     * <ul>
     *   <li>root 的直接子节点 fail 统一指向 root。</li>
     *   <li>对更深的节点 child（由 node 经字符 c 到达）：
     *       从 node.fail 出发，沿 fail 链找到可以走 c 出边的最长真后缀节点，
     *       经 c 到达的节点即为 child.fail（failTarget）。</li>
     *   <li>若 child.fail 本身是输出节点，则 child 也标记为输出，
     *       实现"后缀命中"的传播。BFS 保证处理 child 时 fail 节点已就绪。</li>
     * </ul>
     */
    private TrieNode buildAuto(Set<String> keywords) {
        TrieNode root = new TrieNode();
        // root.fail 指向自身，使 fail 链在任何遍历路径下均终止于 root，结构自洽
        root.fail = root;

        // Phase 1：将所有关键词插入 Trie
        for (String keyword : keywords) {
            TrieNode cur = root;
            for (int i = 0; i < keyword.length(); i++) {
                char c = keyword.charAt(i);
                cur = cur.children.computeIfAbsent(c, k -> new TrieNode());
            }
            cur.isOutput = true;
        }

        // Phase 2：BFS 计算 fail 指针
        // root 的直接子节点 fail 一律指向 root
        Queue<TrieNode> queue = new ArrayDeque<>();
        for (TrieNode child : root.children.values()) {
            child.fail = root;
            queue.add(child);
        }

        while (!queue.isEmpty()) {
            TrieNode node = queue.poll();
            for (Map.Entry<Character, TrieNode> entry : node.children.entrySet()) {
                char c = entry.getKey();
                TrieNode child = entry.getValue();

                // 从 node.fail 出发，沿 fail 链找可以用 c 延伸的最长真后缀节点
                TrieNode failState = node.fail;
                while (failState != root && !failState.children.containsKey(c)) {
                    failState = failState.fail;
                }

                // failTarget：沿后缀节点走一步 c 到达的节点，即 child 的 fail 目标
                TrieNode failTarget = failState.children.get(c);
                child.fail = (failTarget != null && failTarget != child)
                        ? failTarget
                        : root;

                // 后缀输出传播：若 fail 节点是关键词终态，当前节点也是
                if (child.fail.isOutput) {
                    child.isOutput = true;
                }

                queue.add(child);
            }
        }

        return root;
    }

    /**
     * 关键词规范化：去除 null、空串、前后空白和 UTF-8 BOM，并去重。
     */
    private Set<String> normalizeKeywords(Collection<String> rawKeywords) {
        Set<String> keywords = new LinkedHashSet<>();
        if (rawKeywords == null) {
            return keywords;
        }
        for (String raw : rawKeywords) {
            if (raw == null) {
                continue;
            }
            String keyword = raw.strip();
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

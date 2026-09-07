package org.backend.utils;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SensitiveWordMatcherTest {

    @Test
    void containsShouldCoverPrefixesOverlapsAndFailTransitions() {
        SensitiveWordMatcher matcher = new SensitiveWordMatcher(
                List.of("he", "hers", "his", "she", "aba", "bab")
        );

        assertTrue(matcher.contains("ushers"));
        assertTrue(matcher.contains("ababa"));
        assertTrue(matcher.contains("ahishers"));
        assertFalse(matcher.contains("harmless"));
    }

    @Test
    void containsShouldHandleEmptyInputsAndMarkdownText() {
        SensitiveWordMatcher empty = SensitiveWordMatcher.empty();
        SensitiveWordMatcher matcher = new SensitiveWordMatcher(
                List.of("论文代写")
        );

        assertFalse(empty.contains("论文代写"));
        assertFalse(matcher.contains(null));
        assertFalse(matcher.contains(""));
        assertTrue(matcher.contains("**论文代写**"));
    }
}

package org.backend.utils;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ComplianceTextNormalizerTest {

    private final ComplianceTextNormalizer normalizer =
            new ComplianceTextNormalizer(Map.of("木仓", "枪"));

    @Test
    void canonicalizeShouldDecodeHtmlEntitiesAndNormalizeVariants() {
        assertEquals("论文代写", normalizer.canonicalize("论&#25991;代写"));
        assertEquals("论文代写", normalizer.canonicalize("論 文-代寫"));
        assertEquals("枪", normalizer.canonicalize("木\u200B仓"));
    }

    @Test
    void canonicalizeShouldIncludeMarkdownVisibleText() {
        String linkSplit = normalizer.canonicalize("[论](https://a.example)[文](https://b.example)代写");
        String referenceSplit = normalizer.canonicalize("[论][a][文][b]代写");
        String htmlSplit = normalizer.canonicalize("<span>论</span><strong>文</strong>代写");
        String commentSplit = normalizer.canonicalize("论<!-- hidden -->文代写");

        assertTrue(linkSplit.contains("论文代写"));
        assertTrue(referenceSplit.contains("论文代写"));
        assertTrue(htmlSplit.contains("论文代写"));
        assertTrue(commentSplit.contains("论文代写"));
    }

    @Test
    void ruleTokenShouldUseTheSameUnicodeNormalizationAsContent() {
        assertEquals("abc论文", ComplianceTextNormalizer.canonicalizeRuleToken("ＡＢＣ論 文"));
    }

    @Test
    void canonicalizeShouldPreserveStrongBoundaries() {
        assertEquals("论文\u0001代写", normalizer.canonicalize("论文\n代写"));
    }
}

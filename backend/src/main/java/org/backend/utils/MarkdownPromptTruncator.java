package org.backend.utils;

import static org.backend.constant.MessageConstant.AI_NOTE_TRUNCATED_SUFFIX;

public final class MarkdownPromptTruncator {
    private static final int HARD_LIMIT = 12000;
    private static final int LOOKBACK = 2000;
    private static final int SOFT_LIMIT = 10000;

    private MarkdownPromptTruncator() {
    }

    public static String truncateIfNeeded(String content) {
        if (content == null || content.length() <= SOFT_LIMIT) {
            return content;
        }
        return truncate(content) + AI_NOTE_TRUNCATED_SUFFIX;
    }

    public static String truncate(String content) {
        int hardCut = Math.min(content.length(), HARD_LIMIT);
        String capped = content.substring(0, hardCut);
        int searchStart = Math.max(0, hardCut - LOOKBACK);
        int paragraphBreak = capped.lastIndexOf("\n\n", hardCut);
        int cutAt = paragraphBreak >= searchStart ? paragraphBreak : -1;
        if (cutAt < 0) {
            int lineBreak = capped.lastIndexOf('\n', hardCut);
            cutAt = lineBreak >= searchStart ? lineBreak : hardCut;
        }
        String truncated = capped.substring(0, cutAt);
        if (countOccurrences(truncated, "```") % 2 != 0) {
            truncated += "\n```";
        }
        return truncated;
    }

    private static int countOccurrences(String haystack, String needle) {
        int count = 0;
        int index = 0;
        while ((index = haystack.indexOf(needle, index)) >= 0) {
            count++;
            index += needle.length();
        }
        return count;
    }
}

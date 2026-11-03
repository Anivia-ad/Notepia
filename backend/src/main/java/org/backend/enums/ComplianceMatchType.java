package org.backend.enums;

public enum ComplianceMatchType {
    NONE,

    /**
     * Unicode、繁简、符号、拆字归一化后命中。
     */
    CANONICAL,

    /**
     * 全拼通道命中。
     */
    PINYIN
}

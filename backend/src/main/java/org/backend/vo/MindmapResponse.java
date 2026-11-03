package org.backend.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * 思维导图生成结果。markdown 字段是层级 Markdown 大纲，可被 Markmap.js 直接渲染。
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class MindmapResponse {
    private String markdown;
}

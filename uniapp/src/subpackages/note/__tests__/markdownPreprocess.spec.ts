import { describe, expect, it } from 'vitest'
import {
  degradeDiagramFences,
  normalizeMarkdownContent,
  preprocessMarkdownContent,
} from '../utils/markdownPreprocess'

describe('markdownPreprocess', () => {
  it('normalizes CRLF/CR line endings and returns empty string for blank inputs', () => {
    expect(preprocessMarkdownContent(null)).toBe('')
    expect(preprocessMarkdownContent(undefined)).toBe('')
    expect(preprocessMarkdownContent('   \r\n\t  ')).toBe('')
    expect(normalizeMarkdownContent('line1\r\nline2\rline3')).toBe('line1\nline2\nline3')
  })

  it('strips shared leading indentation >= 8 while preserving relative indent', () => {
    const raw = ['', '        # 标题', '', '            const a = 1', '        段落文本'].join(
      '\r\n',
    )

    expect(normalizeMarkdownContent(raw)).toBe('# 标题\n\n    const a = 1\n段落文本')
  })

  it('keeps relative indentation unchanged when minimum non-empty indentation is below 8', () => {
    const raw = '# 标题\n    二级缩进\n      三级缩进'
    expect(normalizeMarkdownContent(raw)).toBe('# 标题\n    二级缩进\n      三级缩进')
  })

  it('preserves 8-space nested lists and indented code blocks when mixed with 0-indent text', () => {
    const raw = [
      '正文段落',
      '',
      '- 第一级列表',
      '        - 深层嵌套或缩进代码块',
      '        const x = 1',
    ].join('\n')

    expect(normalizeMarkdownContent(raw)).toBe(raw)
  })

  it('strips shared indentation without corrupting leading full-width spaces (\\u3000)', () => {
    const raw = ['        # 标题', '          \u3000\u3000首行全角缩进'].join('\n')

    expect(normalizeMarkdownContent(raw)).toBe('# 标题\n  \u3000\u3000首行全角缩进')
  })

  it('degrades top-level mermaid and markmap fences with fallback label and blank separator', () => {
    const raw = [
      '说明文字',
      '```mermaid',
      'graph TD',
      '  A --> B',
      '```',
      '',
      '~~~Markmap title="导图"',
      '# Root',
      '## Branch',
      '~~~',
    ].join('\n')

    const result = degradeDiagramFences(raw)
    expect(result).toContain(
      '<div class="md-diagram-note">mermaid · 源码预览（移动端暂不渲染图形）</div>\n\n```text\ngraph TD\n  A --> B\n```',
    )
    expect(result).toContain(
      '<div class="md-diagram-note">markmap · 源码预览（移动端暂不渲染图形）</div>\n\n~~~text\n# Root\n## Branch\n~~~',
    )
  })

  it('protects nested mermaid/markmap fences inside outer longer fences', () => {
    const raw = [
      '````markdown',
      '示例写法：',
      '```mermaid',
      'graph LR',
      '  A --> B',
      '```',
      '````',
      '',
      '````mermaid',
      'sequenceDiagram',
      '  Note over A: ```code```',
      '````',
    ].join('\n')

    const result = preprocessMarkdownContent(raw)
    expect(result).toContain('````markdown\n示例写法：\n```mermaid\ngraph LR\n  A --> B\n```\n````')
    expect(result).toContain(
      '<div class="md-diagram-note">mermaid · 源码预览（移动端暂不渲染图形）</div>\n\n````text\nsequenceDiagram\n  Note over A: ```code```\n````',
    )
    const fallbackMatches = result.match(/源码预览（移动端暂不渲染图形）/g)
    expect(fallbackMatches).toHaveLength(1)
  })
})

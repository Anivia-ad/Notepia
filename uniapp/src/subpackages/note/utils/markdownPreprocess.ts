const FENCE_OPEN_PATTERN = /^( {0,3})(`{3,}|~{3,})(.*)$/
const FENCE_CLOSE_PATTERN = /^( {0,3})(`{3,}|~{3,})[ \t]*$/
const DEGRADED_DIAGRAM_LANGUAGES = new Set(['mermaid', 'markmap'])

/**
 * 归一化换行符并剥离共享多余前导缩进（对齐 Web 端 NoteDetailView.vue）。
 */
export function normalizeMarkdownContent(content: string | null | undefined): string {
  if (typeof content !== 'string') {
    return ''
  }

  const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')
  const allIndents = lines
    .filter((line) => line.trim())
    .map((line) => line.match(/^[ \t]*/)?.[0].replace(/\t/g, '    ').length ?? 0)

  if (!allIndents.length) {
    return lines.join('\n').trim()
  }

  const sharedIndent = Math.min(...allIndents)
  if (sharedIndent < 8) {
    return lines.join('\n').trim()
  }

  return lines
    .map((line) => {
      if (!line.trim()) {
        return ''
      }

      const leadingWhitespace = line.match(/^[ \t]*/)?.[0] ?? ''
      const normalizedLength = leadingWhitespace.replace(/\t/g, '    ').length

      if (normalizedLength < sharedIndent) {
        return line
      }

      return ' '.repeat(normalizedLength - sharedIndent) + line.slice(leadingWhitespace.length)
    })
    .join('\n')
    .trim()
}

export function formatDiagramFallbackLabel(language: 'mermaid' | 'markmap'): string {
  return `${language} · 源码预览（移动端暂不渲染图形）`
}

/**
 * 将顶层 mermaid / markmap 代码围栏降级为普通 text 代码块并插入轻量源码标注，
 * 同时基于围栏字符与长度追踪保护外层嵌套围栏内的示例代码不被误改写。
 */
export function degradeDiagramFences(markdown: string): string {
  if (!markdown) {
    return ''
  }

  const lines = markdown.split('\n')
  const output: string[] = []
  let activeFence: { char: '`' | '~'; length: number } | null = null

  for (const line of lines) {
    if (activeFence) {
      const closeMatch = FENCE_CLOSE_PATTERN.exec(line)
      const closeMarker = closeMatch?.[2] ?? ''
      if (closeMarker.length >= activeFence.length && closeMarker[0] === activeFence.char) {
        activeFence = null
      }
      output.push(line)
      continue
    }

    const openMatch = FENCE_OPEN_PATTERN.exec(line)
    if (!openMatch) {
      output.push(line)
      continue
    }

    const leadingIndent = openMatch[1] ?? ''
    const marker = openMatch[2] ?? ''
    const info = openMatch[3] ?? ''
    const fenceChar = marker[0] === '~' ? '~' : '`'

    // CommonMark 规则：反引号围栏的 info 字符串中不能包含反引号（应视为行内代码）
    if (fenceChar === '`' && info.includes('`')) {
      output.push(line)
      continue
    }

    activeFence = {
      char: fenceChar,
      length: marker.length,
    }

    const langToken = info.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
    if (DEGRADED_DIAGRAM_LANGUAGES.has(langToken)) {
      const diagramLang = langToken as 'mermaid' | 'markmap'
      const prevLine = output[output.length - 1]
      if (prevLine !== undefined && prevLine.trim().length > 0) {
        output.push('')
      }
      output.push(
        `${leadingIndent}<div class="md-diagram-note">${formatDiagramFallbackLabel(diagramLang)}</div>`,
      )
      output.push('')
      output.push(`${leadingIndent}${marker}text`)
      continue
    }

    output.push(line)
  }

  return output.join('\n')
}

/**
 * 笔记 Markdown 前置预处理管线：换行归一化 → 共享缩进剥离 → Mermaid/Markmap 降级。
 */
export function preprocessMarkdownContent(content: string | null | undefined): string {
  const normalized = normalizeMarkdownContent(content)
  if (!normalized) {
    return ''
  }
  return degradeDiagramFences(normalized)
}

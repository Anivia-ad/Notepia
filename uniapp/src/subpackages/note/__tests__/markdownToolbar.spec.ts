import { describe, expect, it } from 'vitest'
import { MARKDOWN_TOOLBAR_ITEMS, applyMarkdownToolbarAction } from '../utils/markdownToolbar'

describe('markdownToolbar', () => {
  it('exposes the 7 required markdown toolbar items in order', () => {
    expect(MARKDOWN_TOOLBAR_ITEMS.map((item) => item.id)).toEqual([
      'heading',
      'bold',
      'inlineCode',
      'codeBlock',
      'list',
      'quote',
      'divider',
    ])
  })

  it('appends safely to content end when cursor is missing instead of inserting at index 0', () => {
    const res = applyMarkdownToolbarAction('已有第一行正文', 'heading', null)
    expect(res.content).toBe('已有第一行正文\n# ')
    expect(res.selection).toEqual({ start: res.content.length, end: res.content.length })

    const boldRes = applyMarkdownToolbarAction('第一段', 'bold', undefined)
    expect(boldRes.content).toBe('第一段**加粗文字**')
    expect(boldRes.selection).toEqual({ start: 5, end: 9 })
  })

  it('wraps selected text for bold and inlineCode and prepends newline mid-line for heading/list/quote', () => {
    const boldSelected = applyMarkdownToolbarAction('这是核心考点', 'bold', { start: 2, end: 6 })
    expect(boldSelected.content).toBe('这是**核心考点**')
    expect(boldSelected.selection).toEqual({ start: 10, end: 10 })

    const codeSelected = applyMarkdownToolbarAction('执行 npm run dev', 'inlineCode', {
      start: 3,
      end: 14,
    })
    expect(codeSelected.content).toBe('执行 `npm run dev`')

    expect(applyMarkdownToolbarAction('文字\n', 'list', 3).content).toBe('文字\n- ')
    expect(applyMarkdownToolbarAction('文字', 'quote', 2).content).toBe('文字\n> ')
  })

  it('wraps codeBlock cleanly and surrounds divider with blank lines to prevent Setext heading', () => {
    const codeEmpty = applyMarkdownToolbarAction('说明', 'codeBlock', 2)
    expect(codeEmpty.content).toBe('说明\n```text\n\n```\n')
    expect(codeEmpty.selection).toEqual({ start: 11, end: 11 })

    const codeSelected = applyMarkdownToolbarAction('const x = 1', 'codeBlock', {
      start: 0,
      end: 11,
    })
    expect(codeSelected.content).toBe('```text\nconst x = 1\n```\n')

    const dividerMid = applyMarkdownToolbarAction('上一段下段', 'divider', 3)
    expect(dividerMid.content).toBe('上一段\n\n---\n\n下段')

    const dividerAfterSingleNl = applyMarkdownToolbarAction('上一段\n', 'divider', 4)
    expect(dividerAfterSingleNl.content).toBe('上一段\n\n---\n\n')
  })
})

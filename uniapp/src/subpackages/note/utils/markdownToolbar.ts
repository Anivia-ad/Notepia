export type MarkdownToolbarActionId =
  'heading' | 'bold' | 'inlineCode' | 'codeBlock' | 'list' | 'quote' | 'divider'

export interface TextSelectionRange {
  start: number
  end: number
}

export interface MarkdownToolbarItem {
  id: MarkdownToolbarActionId
  icon: string
  label: string
  ariaLabel: string
}

export interface MarkdownInsertResult {
  content: string
  selection: TextSelectionRange
}

export const MARKDOWN_TOOLBAR_ITEMS: readonly MarkdownToolbarItem[] = [
  { id: 'heading', icon: 'H', label: '标题', ariaLabel: '插入标题' },
  { id: 'bold', icon: 'B', label: '加粗', ariaLabel: '插入加粗' },
  { id: 'inlineCode', icon: '`', label: '代码', ariaLabel: '插入行内代码' },
  { id: 'codeBlock', icon: '</>', label: '代码块', ariaLabel: '插入代码块' },
  { id: 'list', icon: '•', label: '列表', ariaLabel: '插入无序列表' },
  { id: 'quote', icon: '”', label: '引用', ariaLabel: '插入引用' },
  { id: 'divider', icon: '—', label: '分隔线', ariaLabel: '插入分隔线' },
]

function resolveSelection(
  contentLength: number,
  cursor?: TextSelectionRange | number | null,
): TextSelectionRange {
  if (typeof cursor === 'number') {
    if (Number.isFinite(cursor) && cursor >= 0) {
      const clamped = Math.min(Math.floor(cursor), contentLength)
      return { start: clamped, end: clamped }
    }
    return { start: contentLength, end: contentLength }
  }

  if (cursor && typeof cursor === 'object') {
    const startValid = Number.isFinite(cursor.start) && cursor.start >= 0
    if (!startValid) {
      return { start: contentLength, end: contentLength }
    }
    const rawStart = Math.min(Math.floor(cursor.start), contentLength)
    const endValid = Number.isFinite(cursor.end) && cursor.end >= 0
    const rawEnd = endValid ? Math.min(Math.floor(cursor.end), contentLength) : rawStart
    return {
      start: Math.min(rawStart, rawEnd),
      end: Math.max(rawStart, rawEnd),
    }
  }

  return { start: contentLength, end: contentLength }
}

function insertLinePrefix(
  before: string,
  selected: string,
  after: string,
  prefix: string,
): MarkdownInsertResult {
  const leading = before.length > 0 && !before.endsWith('\n') ? '\n' : ''
  const inserted = `${leading}${prefix}${selected}`
  const nextContent = `${before}${inserted}${after}`
  const nextCursor = before.length + inserted.length
  return {
    content: nextContent,
    selection: { start: nextCursor, end: nextCursor },
  }
}

function wrapInlineSyntax(
  before: string,
  selected: string,
  after: string,
  marker: string,
  placeholder: string,
): MarkdownInsertResult {
  if (selected.length > 0) {
    const wrapped = `${marker}${selected}${marker}`
    const nextCursor = before.length + wrapped.length
    return {
      content: `${before}${wrapped}${after}`,
      selection: { start: nextCursor, end: nextCursor },
    }
  }

  const inserted = `${marker}${placeholder}${marker}`
  const placeholderStart = before.length + marker.length
  const placeholderEnd = placeholderStart + placeholder.length
  return {
    content: `${before}${inserted}${after}`,
    selection: { start: placeholderStart, end: placeholderEnd },
  }
}

function insertCodeBlock(before: string, selected: string, after: string): MarkdownInsertResult {
  const leading = before.length === 0 || before.endsWith('\n') ? '' : '\n'
  const openFence = `${leading}\`\`\`text\n`
  const closeFence = `\n\`\`\`${after.length === 0 || !after.startsWith('\n') ? '\n' : ''}`
  const nextContent = `${before}${openFence}${selected}${closeFence}${after}`
  const bodyEnd = before.length + openFence.length + selected.length
  return {
    content: nextContent,
    selection: { start: bodyEnd, end: bodyEnd },
  }
}

function resolveDividerLeading(before: string): string {
  if (before.length === 0 || before.endsWith('\n\n')) {
    return ''
  }
  return before.endsWith('\n') ? '\n' : '\n\n'
}

function resolveDividerTrailing(after: string): string {
  if (after.startsWith('\n\n')) {
    return ''
  }
  return after.startsWith('\n') ? '\n' : '\n\n'
}

function insertDivider(before: string, after: string): MarkdownInsertResult {
  const leading = resolveDividerLeading(before)
  const trailing = resolveDividerTrailing(after)
  const inserted = `${leading}---${trailing}`
  const nextCursor = before.length + inserted.length
  return {
    content: `${before}${inserted}${after}`,
    selection: { start: nextCursor, end: nextCursor },
  }
}

type ToolbarActionHandler = (before: string, selected: string, after: string) => MarkdownInsertResult

const TOOLBAR_ACTION_HANDLERS: Record<MarkdownToolbarActionId, ToolbarActionHandler> = {
  heading: (before, selected, after) => insertLinePrefix(before, selected, after, '# '),
  list: (before, selected, after) => insertLinePrefix(before, selected, after, '- '),
  quote: (before, selected, after) => insertLinePrefix(before, selected, after, '> '),
  bold: (before, selected, after) => wrapInlineSyntax(before, selected, after, '**', '加粗文字'),
  inlineCode: (before, selected, after) => wrapInlineSyntax(before, selected, after, '`', '代码'),
  codeBlock: insertCodeBlock,
  divider: (before, _selected, after) => insertDivider(before, after),
}

export function applyMarkdownToolbarAction(
  content: string,
  actionId: MarkdownToolbarActionId,
  cursor?: TextSelectionRange | number | null,
): MarkdownInsertResult {
  const safeContent = typeof content === 'string' ? content : ''
  const { start, end } = resolveSelection(safeContent.length, cursor)
  const before = safeContent.slice(0, start)
  const selected = safeContent.slice(start, end)
  const after = safeContent.slice(end)

  return TOOLBAR_ACTION_HANDLERS[actionId](before, selected, after)
}

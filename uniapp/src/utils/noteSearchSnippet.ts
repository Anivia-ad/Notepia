import type { NoteSearchItem } from '@/types/note'

const SNIPPET_PREFIX_LENGTH = 24
const SNIPPET_LENGTH = 76

export function normalizeMarkdownText(value: string | null | undefined): string {
  if (!value) {
    return ''
  }

  return value
    .replace(/```[^\n]*\n?/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, ' $1 ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, ' $1 ')
    .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+)/gm, ' ')
    .replace(/[*_`~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function excerptText(plainText: string, matchStart: number): string {
  if (!plainText) {
    return ''
  }

  const safeMatchStart = Number.isFinite(matchStart)
    ? Math.min(Math.max(0, Math.floor(matchStart)), plainText.length)
    : 0
  const rawStart = Math.max(0, safeMatchStart - SNIPPET_PREFIX_LENGTH)
  const start =
    rawStart >= plainText.length ? Math.max(0, plainText.length - SNIPPET_LENGTH) : rawStart
  const snippet = plainText.slice(start, start + SNIPPET_LENGTH)

  return `${start > 0 ? '...' : ''}${snippet}${
    start + SNIPPET_LENGTH < plainText.length ? '...' : ''
  }`
}

export function buildNoteSearchSnippet(
  note: Pick<NoteSearchItem, 'title' | 'content'>,
  keyword: string,
): string {
  const contentText = normalizeMarkdownText(note.content)
  if (!contentText) {
    return ''
  }

  const lowerContent = contentText.toLowerCase()
  const rawKeyword = keyword.trim().toLowerCase()
  if (rawKeyword) {
    const rawIndex = lowerContent.indexOf(rawKeyword)
    if (rawIndex >= 0) {
      return excerptText(contentText, rawIndex)
    }

    const cleanedKeyword = normalizeMarkdownText(keyword).toLowerCase()
    if (cleanedKeyword && cleanedKeyword !== rawKeyword) {
      const cleanedIndex = lowerContent.indexOf(cleanedKeyword)
      if (cleanedIndex >= 0) {
        return excerptText(contentText, cleanedIndex)
      }
    }
  }

  return excerptText(contentText, 0)
}

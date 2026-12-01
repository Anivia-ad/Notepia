import type { NoteSearchItem } from '@/types/note'

const SNIPPET_PREFIX_LENGTH = 24
const SNIPPET_LENGTH = 76

export interface SearchHighlightSegment {
  text: string
  matched: boolean
}

export function buildNoteSearchSnippet(note: NoteSearchItem, keyword: string) {
  const normalizedKeyword = keyword.trim().toLowerCase()
  const contentText = normalizeMarkdownText(note.content)
  const titleText = normalizeMarkdownText(note.title)
  const contentIndex = normalizedKeyword
    ? contentText.toLowerCase().indexOf(normalizedKeyword)
    : -1

  if (contentIndex >= 0) {
    return excerptText(contentText, contentIndex)
  }

  const titleIndex = normalizedKeyword ? titleText.toLowerCase().indexOf(normalizedKeyword) : -1
  if (titleIndex >= 0) {
    return excerptText(titleText, titleIndex)
  }

  return excerptText(contentText || titleText, 0)
}

export function normalizeMarkdownText(value: string) {
  return value
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`[\]()~-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function excerptText(plainText: string, matchStart: number) {
  const start = Math.max(0, matchStart - SNIPPET_PREFIX_LENGTH)
  const snippet = plainText.slice(start, start + SNIPPET_LENGTH)

  return `${start > 0 ? '...' : ''}${snippet}${
    start + SNIPPET_LENGTH < plainText.length ? '...' : ''
  }`
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function splitSearchHighlightSegments(
  text: string,
  keyword: string,
): SearchHighlightSegment[] {
  if (!text) {
    return []
  }

  const trimmedKeyword = keyword.trim()
  if (!trimmedKeyword) {
    return [{ text, matched: false }]
  }

  const lowerKeyword = trimmedKeyword.toLowerCase()
  const matcher = new RegExp(`(${escapeRegExp(trimmedKeyword)})`, 'gi')

  return text
    .split(matcher)
    .filter((segment) => segment.length > 0)
    .map((segment) => ({
      text: segment,
      matched: segment.toLowerCase() === lowerKeyword,
    }))
}

import { parseSafeDate } from '@/utils/format'

export const NOTE_EDITOR_DRAFT_KEY_PREFIX = 'notepia:draft:note:create:'
export const DRAFT_AUTOSAVE_DELAY_MS = 800

export interface NoteEditorDraft {
  title: string
  content: string
  courseId: number
  savedAt: string
}

export interface NoteEditorDraftPayload {
  title: string
  content: string
  courseId: number
  savedAt?: string
}

function normalizeCourseId(value: unknown): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : 0
}

export function getNoteEditorDraftKey(userId?: number | null): string {
  const scope =
    typeof userId === 'number' && Number.isSafeInteger(userId) && userId > 0
      ? String(userId)
      : 'guest'
  return `${NOTE_EDITOR_DRAFT_KEY_PREFIX}${scope}`
}

export function hasNoteEditorDraftContent(draft: {
  title: string
  content: string
  courseId: number
}): boolean {
  return (
    draft.title.trim().length > 0 ||
    draft.content.trim().length > 0 ||
    normalizeCourseId(draft.courseId) > 0
  )
}

function safeRemoveDraftKey(key: string): void {
  try {
    uni.removeStorageSync(key)
  } catch {
    // 忽略受限宿主环境存储异常
  }
}

export function clearNoteEditorDraft(userId?: number | null): void {
  safeRemoveDraftKey(getNoteEditorDraftKey(userId))
}

function readRawDraftStorage(key: string): unknown {
  try {
    return uni.getStorageSync(key)
  } catch {
    return null
  }
}

function parseValidatedDraft(raw: unknown, key: string): NoteEditorDraft | null {
  let parsed: unknown
  try {
    parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
  } catch {
    safeRemoveDraftKey(key)
    return null
  }

  if (typeof parsed !== 'object' || parsed === null) {
    safeRemoveDraftKey(key)
    return null
  }

  const candidate = parsed as Partial<NoteEditorDraft>
  if (typeof candidate.title !== 'string' || typeof candidate.content !== 'string') {
    safeRemoveDraftKey(key)
    return null
  }

  const courseId = normalizeCourseId(candidate.courseId)
  const savedAt = typeof candidate.savedAt === 'string' ? candidate.savedAt : ''
  if (!hasNoteEditorDraftContent({ title: candidate.title, content: candidate.content, courseId })) {
    safeRemoveDraftKey(key)
    return null
  }

  return {
    title: candidate.title,
    content: candidate.content,
    courseId,
    savedAt,
  }
}

export function loadNoteEditorDraft(userId?: number | null): NoteEditorDraft | null {
  const key = getNoteEditorDraftKey(userId)
  const raw = readRawDraftStorage(key)
  if (raw === null || raw === undefined || raw === '') {
    return null
  }
  return parseValidatedDraft(raw, key)
}

export function saveNoteEditorDraft(
  userId: number | null | undefined,
  draft: NoteEditorDraftPayload,
): NoteEditorDraft | null {
  const key = getNoteEditorDraftKey(userId)
  const courseId = normalizeCourseId(draft.courseId)

  if (!hasNoteEditorDraftContent({ title: draft.title, content: draft.content, courseId })) {
    safeRemoveDraftKey(key)
    return null
  }

  const payload: NoteEditorDraft = {
    title: draft.title,
    content: draft.content,
    courseId,
    savedAt: draft.savedAt ?? new Date().toISOString(),
  }

  try {
    uni.setStorageSync(key, JSON.stringify(payload))
    return payload
  } catch {
    return null
  }
}

export function formatNoteEditorDraftStatus(
  savedAt: string,
  mode: 'restored' | 'autosaved',
): string {
  const parsed = parseSafeDate(savedAt)
  if (!parsed) {
    return mode === 'restored' ? '已恢复上次暂存的草稿' : '草稿已自动暂存'
  }

  const month = String(parsed.getMonth() + 1).padStart(2, '0')
  const day = String(parsed.getDate()).padStart(2, '0')
  const hours = String(parsed.getHours()).padStart(2, '0')
  const minutes = String(parsed.getMinutes()).padStart(2, '0')

  return mode === 'restored'
    ? `已恢复上次暂存的草稿（${month}/${day} ${hours}:${minutes}）`
    : `草稿已自动暂存（${hours}:${minutes}）`
}

import type { NoteCreateRequest } from '@/types/note'

export const NOTE_PUBLISH_DRAFT_STORAGE_KEY = 'notepia:note-publish-draft'

export interface NotePublishDraft extends NoteCreateRequest {
  savedAt: string
}

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export function hasNotePublishDraftContent(draft: NoteCreateRequest) {
  return Boolean(draft.title.trim() || draft.content.trim() || draft.courseId > 0)
}

export function getDraftSavedTime(savedAt: string) {
  const date = new Date(savedAt)

  if (Number.isNaN(date.getTime())) {
    return ''
  }

  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function createNotePublishDraft(draft: NoteCreateRequest): NotePublishDraft {
  return {
    title: draft.title,
    content: draft.content,
    courseId: draft.courseId,
    savedAt: new Date().toISOString(),
  }
}

export function loadNotePublishDraft(
  storage: DraftStorage = localStorage,
): NotePublishDraft | null {
  const draftText = storage.getItem(NOTE_PUBLISH_DRAFT_STORAGE_KEY)

  if (!draftText) {
    return null
  }

  try {
    const draft = JSON.parse(draftText) as Partial<NotePublishDraft>

    return {
      title: typeof draft.title === 'string' ? draft.title : '',
      content: typeof draft.content === 'string' ? draft.content : '',
      courseId: typeof draft.courseId === 'number' && draft.courseId > 0 ? draft.courseId : 0,
      savedAt: typeof draft.savedAt === 'string' ? draft.savedAt : '',
    }
  } catch {
    storage.removeItem(NOTE_PUBLISH_DRAFT_STORAGE_KEY)
    return null
  }
}

export function saveNotePublishDraft(
  draft: NoteCreateRequest,
  storage: DraftStorage = localStorage,
) {
  storage.setItem(NOTE_PUBLISH_DRAFT_STORAGE_KEY, JSON.stringify(createNotePublishDraft(draft)))
}

export function clearNotePublishDraft(storage: DraftStorage = localStorage) {
  storage.removeItem(NOTE_PUBLISH_DRAFT_STORAGE_KEY)
}

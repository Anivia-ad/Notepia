export const NOTE_TITLE_MAX_LENGTH = 200

const FORBIDDEN_EDITOR_TECHNICAL_PATTERN =
  /(?:BUSINESS_ERROR|AC\s*自动机|mp-html|\bNaN\b|\b401\b|\b403\b|\b500\b|Network Error|ECONNABORTED|chooseMessageFile|errMsg|readFile:fail)/i

export interface NoteEditorFormState {
  courseId: number
  title: string
  content: string
}

export interface NoteEditorFieldErrors {
  courseId: string
  title: string
  content: string
}

export interface NoteEditorValidationResult {
  valid: boolean
  errors: NoteEditorFieldErrors
  firstError: string
  trimmedTitle: string
}

export function getNoteTitleLength(title: string): number {
  return typeof title === 'string' ? title.length : 0
}

export function validateNoteEditorForm(form: NoteEditorFormState): NoteEditorValidationResult {
  const errors: NoteEditorFieldErrors = {
    courseId: '',
    title: '',
    content: '',
  }

  if (!Number.isSafeInteger(form.courseId) || form.courseId <= 0) {
    errors.courseId = '请选择所属课程'
  }

  const trimmedTitle = typeof form.title === 'string' ? form.title.trim() : ''
  if (!trimmedTitle) {
    errors.title = '请输入笔记标题'
  } else if (form.title.length > NOTE_TITLE_MAX_LENGTH) {
    errors.title = `标题长度不能超过 ${NOTE_TITLE_MAX_LENGTH} 个字符`
  }

  if (!form.content || form.content.trim().length === 0) {
    errors.content = '请输入笔记正文'
  }

  const firstError = errors.courseId || errors.title || errors.content

  return {
    valid: firstError.length === 0,
    errors,
    firstError,
    trimmedTitle,
  }
}

export function isNoteEditorContentDirty(
  current: NoteEditorFormState,
  initial: NoteEditorFormState,
): boolean {
  return (
    current.courseId !== initial.courseId ||
    current.title !== initial.title ||
    current.content !== initial.content
  )
}

export function sanitizeEditorErrorMessage(message: unknown, fallback: string): string {
  if (typeof message !== 'string') {
    return fallback
  }
  const trimmed = message.trim()
  if (!trimmed || FORBIDDEN_EDITOR_TECHNICAL_PATTERN.test(trimmed)) {
    return fallback
  }
  return trimmed
}

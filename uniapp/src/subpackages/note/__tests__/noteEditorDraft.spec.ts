import { beforeEach, describe, expect, it } from 'vitest'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import {
  clearNoteEditorDraft,
  formatNoteEditorDraftStatus,
  getNoteEditorDraftKey,
  loadNoteEditorDraft,
  saveNoteEditorDraft,
} from '../utils/noteEditorDraft'

describe('noteEditorDraft', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
  })

  it('isolates draft keys per userId and falls back to guest', () => {
    expect(getNoteEditorDraftKey(9)).toBe('notepia:draft:note:create:9')
    expect(getNoteEditorDraftKey(null)).toBe('notepia:draft:note:create:guest')
    expect(getNoteEditorDraftKey(0)).toBe('notepia:draft:note:create:guest')

    saveNoteEditorDraft(9, {
      title: '用户9草稿',
      content: '正文',
      courseId: 2,
      savedAt: '2026-11-27 10:15:00',
    })
    expect(loadNoteEditorDraft(7)).toBeNull()
    expect(loadNoteEditorDraft(9)?.title).toBe('用户9草稿')

    clearNoteEditorDraft(9)
    expect(loadNoteEditorDraft(9)).toBeNull()
  })

  it('removes key when saving empty draft and silently removes corrupted JSON', () => {
    saveNoteEditorDraft(9, { title: 'a', content: '', courseId: 0 })
    expect(uniMock.storage.has('notepia:draft:note:create:9')).toBe(true)

    expect(saveNoteEditorDraft(9, { title: '  ', content: '\n', courseId: 0 })).toBeNull()
    expect(uniMock.storage.has('notepia:draft:note:create:9')).toBe(false)

    uniMock.storage.set('notepia:draft:note:create:9', '{broken-json')
    expect(loadNoteEditorDraft(9)).toBeNull()
    expect(uniMock.storage.has('notepia:draft:note:create:9')).toBe(false)
  })

  it('formats restored and autosaved timestamps safely across iOS date formats', () => {
    expect(formatNoteEditorDraftStatus('2026-11-27 10:15:00', 'restored')).toBe(
      '已恢复上次暂存的草稿（11/27 10:15）',
    )
    expect(formatNoteEditorDraftStatus('2026-11-27 10:15:00', 'autosaved')).toBe(
      '草稿已自动暂存（10:15）',
    )
    expect(formatNoteEditorDraftStatus('invalid-date', 'restored')).toBe('已恢复上次暂存的草稿')
  })
})

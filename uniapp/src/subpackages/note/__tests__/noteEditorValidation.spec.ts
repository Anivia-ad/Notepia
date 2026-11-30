import { describe, expect, it } from 'vitest'
import {
  NOTE_TITLE_MAX_LENGTH,
  isNoteEditorContentDirty,
  sanitizeEditorErrorMessage,
  validateNoteEditorForm,
} from '../utils/noteEditorValidation'

describe('noteEditorValidation', () => {
  it('validates courseId, blank title/content, title length boundary, and trims valid title', () => {
    expect(
      validateNoteEditorForm({
        courseId: 0,
        title: '   ',
        content: ' \n ',
      }),
    ).toEqual({
      valid: false,
      errors: {
        courseId: '请选择所属课程',
        title: '请输入笔记标题',
        content: '请输入笔记正文',
      },
      firstError: '请选择所属课程',
      trimmedTitle: '',
    })

    const overTitle = 'a'.repeat(NOTE_TITLE_MAX_LENGTH + 1)
    expect(
      validateNoteEditorForm({
        courseId: 3,
        title: overTitle,
        content: '# 有效正文',
      }),
    ).toEqual({
      valid: false,
      errors: {
        courseId: '',
        title: '标题长度不能超过 200 个字符',
        content: '',
      },
      firstError: '标题长度不能超过 200 个字符',
      trimmedTitle: overTitle,
    })

    expect(
      validateNoteEditorForm({
        courseId: 3,
        title: '  操作系统复习  ',
        content: '# 有效正文',
      }),
    ).toEqual({
      valid: true,
      errors: {
        courseId: '',
        title: '',
        content: '',
      },
      firstError: '',
      trimmedTitle: '操作系统复习',
    })
  })

  it('detects form dirty state accurately', () => {
    const base = { courseId: 3, title: '标题', content: '正文' }
    expect(isNoteEditorContentDirty(base, { ...base })).toBe(false)
    expect(isNoteEditorContentDirty({ ...base, courseId: 5 }, base)).toBe(true)
    expect(isNoteEditorContentDirty({ ...base, title: '新标题' }, base)).toBe(true)
    expect(isNoteEditorContentDirty({ ...base, content: '新正文' }, base)).toBe(true)
  })

  it('redacts forbidden technical terms in sanitizeEditorErrorMessage', () => {
    const fallback = '操作失败，请稍后重试'
    for (const technical of [
      'BUSINESS_ERROR: reject',
      '命中 AC 自动机规则',
      'mp-html render crash',
      'ID=NaN',
      '401 Unauthorized',
      '403 Forbidden',
      '500 Internal Server Error',
      'Network Error',
      'timeout ECONNABORTED',
      'chooseMessageFile:fail',
      'errMsg missing',
      'readFile:fail permission denied',
      '   ',
    ]) {
      expect(sanitizeEditorErrorMessage(technical, fallback)).toBe(fallback)
    }

    expect(sanitizeEditorErrorMessage('  内容包含敏感词，请修改后再提交  ', fallback)).toBe(
      '内容包含敏感词，请修改后再提交',
    )
  })
})

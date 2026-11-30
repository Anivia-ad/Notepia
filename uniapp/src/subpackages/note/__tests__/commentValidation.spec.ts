import { describe, expect, it } from 'vitest'
import { COMMENT_MAX_LENGTH, validateCommentContent } from '../utils/commentValidation'
import {
  formatDetailDateTime,
  formatEditedBadge,
  getAvatarInitial,
  parsePositiveNoteId,
  sanitizeUserFacingMessage,
} from '../utils/noteDetailFormat'

describe('commentValidation and noteDetailFormat', () => {
  it('validates blank, boundary 500 chars, and >500 chars without truncation', () => {
    expect(validateCommentContent('')).toEqual({
      valid: false,
      trimmedContent: '',
      length: 0,
      error: '请输入评论内容',
    })

    expect(validateCommentContent('   \n\t  ')).toEqual({
      valid: false,
      trimmedContent: '',
      length: 7,
      error: '请输入评论内容',
    })

    const exactLimit = 'a'.repeat(COMMENT_MAX_LENGTH)
    expect(validateCommentContent(exactLimit)).toEqual({
      valid: true,
      trimmedContent: exactLimit,
      length: 500,
      error: '',
    })

    const overLimit = '字'.repeat(COMMENT_MAX_LENGTH + 1)
    expect(validateCommentContent(overLimit)).toEqual({
      valid: false,
      trimmedContent: overLimit,
      length: 501,
      error: '评论内容不能超过 500 字',
    })
  })

  it('strictly validates positive safe integer noteId', () => {
    expect(parsePositiveNoteId(undefined)).toBeNull()
    expect(parsePositiveNoteId('')).toBeNull()
    expect(parsePositiveNoteId('abc')).toBeNull()
    expect(parsePositiveNoteId('0')).toBeNull()
    expect(parsePositiveNoteId('-1')).toBeNull()
    expect(parsePositiveNoteId('1.5')).toBeNull()
    expect(parsePositiveNoteId('01')).toBeNull()
    expect(parsePositiveNoteId('9007199254740992')).toBeNull()
    expect(parsePositiveNoteId(' 42 ')).toBe(42)
    expect(parsePositiveNoteId(42)).toBe(42)
  })

  it('extracts emoji-safe avatar initial using Array.from', () => {
    expect(getAvatarInitial('🎓陈远')).toBe('🎓')
    expect(getAvatarInitial('  林溪 ')).toBe('林')
    expect(getAvatarInitial('   ')).toBe('匿')
    expect(getAvatarInitial(null)).toBe('匿')
  })

  it('formats iOS-safe detail timestamps and edited badge only when >= 1 minute later', () => {
    expect(formatDetailDateTime('2026-11-20 09:05:30')).toBe('2026/11/20 09:05')
    expect(formatEditedBadge('2026-11-20 09:05:00', '2026-11-20 09:05:59')).toBe('')
    expect(formatEditedBadge('2026-11-20 09:05:00', '2026-11-21 09:06:00')).toBe('· 编辑于 11/21')
    expect(formatEditedBadge('2026-11-20 09:05:00', 'invalid')).toBe('')
  })

  it('sanitizes technical tokens while preserving clean Chinese backend messages', () => {
    expect(sanitizeUserFacingMessage('内容包含敏感词，请修改后再提交', '兜底')).toBe(
      '内容包含敏感词，请修改后再提交',
    )
    expect(sanitizeUserFacingMessage('BUSINESS_ERROR: AC 自动机 rejected', '评论发布失败')).toBe(
      '评论发布失败',
    )
    expect(sanitizeUserFacingMessage('mp-html parse NaN 401', '加载失败')).toBe('加载失败')
  })
})

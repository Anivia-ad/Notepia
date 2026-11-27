export const COMMENT_MAX_LENGTH = 500

export interface CommentValidationResult {
  valid: boolean
  trimmedContent: string
  length: number
  error: string
}

export function getCommentDraftLength(content: string): number {
  return content.length
}

export function validateCommentContent(content: string): CommentValidationResult {
  const length = content.length
  const trimmedContent = content.trim()

  if (!trimmedContent) {
    return {
      valid: false,
      trimmedContent: '',
      length,
      error: '请输入评论内容',
    }
  }

  if (length > COMMENT_MAX_LENGTH) {
    return {
      valid: false,
      trimmedContent,
      length,
      error: `评论内容不能超过 ${COMMENT_MAX_LENGTH} 字`,
    }
  }

  return {
    valid: true,
    trimmedContent,
    length,
    error: '',
  }
}

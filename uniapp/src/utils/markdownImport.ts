export const MAX_MARKDOWN_FILE_SIZE = 2 * 1024 * 1024

export interface MarkdownFileMeta {
  name: string
  size?: number
}

export interface MarkdownFileValidationResult {
  valid: boolean
  message?: string
}

export interface MarkdownContentValidationResult {
  valid: boolean
  content: string
  message?: string
}

export function isMarkdownFileName(fileName: string): boolean {
  const normalizedFileName = fileName.trim().toLowerCase()
  return normalizedFileName.endsWith('.md') || normalizedFileName.endsWith('.markdown')
}

export function getMarkdownTitleFromFileName(fileName: string): string {
  return fileName
    .trim()
    .replace(/\.(md|markdown)$/i, '')
    .trim()
}

export function stripUtf8Bom(content: string): string {
  return content.startsWith('\uFEFF') ? content.slice(1) : content
}

export function validateMarkdownFile(
  file: MarkdownFileMeta,
  maxFileSize = MAX_MARKDOWN_FILE_SIZE,
): MarkdownFileValidationResult {
  const fileName = typeof file.name === 'string' ? file.name.trim() : ''
  if (!fileName || !isMarkdownFileName(fileName)) {
    return {
      valid: false,
      message: '请选择 .md 或 .markdown 文件',
    }
  }

  if (
    typeof file.size === 'number' &&
    (!Number.isFinite(file.size) || file.size < 0 || file.size > maxFileSize)
  ) {
    return {
      valid: false,
      message: 'Markdown 文件不能超过 2MB',
    }
  }

  return {
    valid: true,
  }
}

export function validateMarkdownContent(rawContent: string): MarkdownContentValidationResult {
  const content = stripUtf8Bom(typeof rawContent === 'string' ? rawContent : '')
  if (content.trim().length === 0) {
    return {
      valid: false,
      content: '',
      message: 'Markdown 文件内容为空',
    }
  }

  return {
    valid: true,
    content,
  }
}

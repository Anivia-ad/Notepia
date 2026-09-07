export const MAX_MARKDOWN_FILE_SIZE = 2 * 1024 * 1024

export interface MarkdownFileValidationResult {
  valid: boolean
  message?: string
}

export function isMarkdownFileName(fileName: string) {
  const normalizedFileName = fileName.toLowerCase()
  return normalizedFileName.endsWith('.md') || normalizedFileName.endsWith('.markdown')
}

export function getMarkdownTitleFromFileName(fileName: string) {
  return fileName.replace(/\.(md|markdown)$/i, '').trim()
}

export function validateMarkdownFile(
  file: Pick<File, 'name' | 'size'>,
  maxFileSize = MAX_MARKDOWN_FILE_SIZE,
): MarkdownFileValidationResult {
  if (!isMarkdownFileName(file.name)) {
    return {
      valid: false,
      message: '请选择 .md 或 .markdown 文件',
    }
  }

  if (file.size > maxFileSize) {
    return {
      valid: false,
      message: 'Markdown 文件不能超过 2MB',
    }
  }

  return {
    valid: true,
  }
}

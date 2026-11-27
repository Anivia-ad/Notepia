import { validateMarkdownContent, validateMarkdownFile } from '@/utils/markdownImport'

export interface PickMarkdownFileSuccess {
  status: 'success'
  fileName: string
  size?: number
  content: string
}

export interface PickMarkdownFileCancelled {
  status: 'cancelled'
}

export interface PickMarkdownFileError {
  status: 'error'
  message: string
}

export type PickMarkdownFileResult =
  PickMarkdownFileSuccess | PickMarkdownFileCancelled | PickMarkdownFileError

const READ_FAILED_MESSAGE = '读取文件内容失败，请确认文件未被损坏或重新转发后再试'
const PICK_FAILED_MESSAGE = '选择文件失败，请稍后重试'

function isCancelError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) {
    return false
  }
  const errMsg = (err as { errMsg?: unknown }).errMsg
  return typeof errMsg === 'string' && errMsg.toLowerCase().includes('cancel')
}

// #ifdef MP-WEIXIN
function readWeChatTempFile(filePath: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    try {
      const fsManager = uni.getFileSystemManager()
      fsManager.readFile({
        filePath,
        encoding: 'utf-8',
        success: (res) => {
          if (typeof res.data !== 'string') {
            reject(new Error(READ_FAILED_MESSAGE))
            return
          }
          resolve(res.data)
        },
        fail: (err) => {
          reject(err)
        },
      })
    } catch (error) {
      reject(error)
    }
  })
}

function pickMarkdownFileFromWeChat(): Promise<PickMarkdownFileResult> {
  return new Promise<PickMarkdownFileResult>((resolve) => {
    try {
      uni.chooseMessageFile({
        count: 1,
        type: 'file',
        extension: ['md', 'markdown'],
        success: async (res) => {
          const tempFile = res.tempFiles?.[0]
          if (!tempFile) {
            resolve({ status: 'cancelled' })
            return
          }

          const fileName = typeof tempFile.name === 'string' ? tempFile.name.trim() : ''
          const fileValidation = validateMarkdownFile({
            name: fileName,
            size: tempFile.size,
          })
          if (!fileValidation.valid) {
            resolve({
              status: 'error',
              message: fileValidation.message ?? '请选择 .md 或 .markdown 文件',
            })
            return
          }

          if (!tempFile.path) {
            resolve({ status: 'error', message: READ_FAILED_MESSAGE })
            return
          }

          try {
            const rawText = await readWeChatTempFile(tempFile.path)
            const contentValidation = validateMarkdownContent(rawText)
            if (!contentValidation.valid) {
              resolve({
                status: 'error',
                message: contentValidation.message ?? 'Markdown 文件内容为空',
              })
              return
            }

            resolve({
              status: 'success',
              fileName,
              size: tempFile.size,
              content: contentValidation.content,
            })
          } catch {
            resolve({
              status: 'error',
              message: READ_FAILED_MESSAGE,
            })
          }
        },
        fail: (err) => {
          if (isCancelError(err)) {
            resolve({ status: 'cancelled' })
            return
          }
          resolve({
            status: 'error',
            message: PICK_FAILED_MESSAGE,
          })
        },
      })
    } catch {
      resolve({
        status: 'error',
        message: PICK_FAILED_MESSAGE,
      })
    }
  })
}
// #endif

// #ifdef H5
interface H5SelectableFileLike {
  name?: unknown
  size?: unknown
  text?: unknown
}

interface H5ArrayLikeTempFiles {
  0?: unknown
  length?: unknown
}

function extractFirstTempFile(rawTempFiles: unknown): H5SelectableFileLike | null {
  if (Array.isArray(rawTempFiles)) {
    const first = rawTempFiles[0]
    return typeof first === 'object' && first !== null ? (first as H5SelectableFileLike) : null
  }
  if (typeof rawTempFiles === 'object' && rawTempFiles !== null) {
    if (0 in rawTempFiles) {
      const first = (rawTempFiles as H5ArrayLikeTempFiles)[0]
      return typeof first === 'object' && first !== null ? (first as H5SelectableFileLike) : null
    }
    if (typeof (rawTempFiles as H5ArrayLikeTempFiles).length === 'number') {
      return null
    }
    return rawTempFiles as H5SelectableFileLike
  }
  return null
}

function pickMarkdownFileFromH5(): Promise<PickMarkdownFileResult> {
  return new Promise<PickMarkdownFileResult>((resolve) => {
    try {
      uni.chooseFile({
        count: 1,
        type: 'all',
        extension: ['.md', '.markdown'],
        success: async (res) => {
          const selected = extractFirstTempFile(res.tempFiles)
          if (!selected) {
            resolve({ status: 'cancelled' })
            return
          }

          const fileName = typeof selected.name === 'string' ? selected.name.trim() : ''
          const fileSize = typeof selected.size === 'number' ? selected.size : undefined
          const fileValidation = validateMarkdownFile({
            name: fileName,
            size: fileSize,
          })
          if (!fileValidation.valid) {
            resolve({
              status: 'error',
              message: fileValidation.message ?? '请选择 .md 或 .markdown 文件',
            })
            return
          }

          if (typeof selected.text !== 'function') {
            resolve({
              status: 'error',
              message: READ_FAILED_MESSAGE,
            })
            return
          }

          try {
            const rawText = await (selected.text as () => Promise<string>)()
            const contentValidation = validateMarkdownContent(rawText)
            if (!contentValidation.valid) {
              resolve({
                status: 'error',
                message: contentValidation.message ?? 'Markdown 文件内容为空',
              })
              return
            }

            resolve({
              status: 'success',
              fileName,
              size: fileSize,
              content: contentValidation.content,
            })
          } catch {
            resolve({
              status: 'error',
              message: READ_FAILED_MESSAGE,
            })
          }
        },
        fail: (err) => {
          if (isCancelError(err)) {
            resolve({ status: 'cancelled' })
            return
          }
          resolve({
            status: 'error',
            message: PICK_FAILED_MESSAGE,
          })
        },
      })
    } catch {
      resolve({
        status: 'error',
        message: PICK_FAILED_MESSAGE,
      })
    }
  })
}
// #endif

export async function pickMarkdownFile(): Promise<PickMarkdownFileResult> {
  // #ifdef MP-WEIXIN
  if (typeof uni !== 'undefined' && typeof uni.chooseMessageFile === 'function') {
    return pickMarkdownFileFromWeChat()
  }
  // #endif

  // #ifdef H5
  if (typeof uni !== 'undefined' && typeof uni.chooseFile === 'function') {
    return pickMarkdownFileFromH5()
  }
  // #endif

  return {
    status: 'error',
    message: '当前环境暂不支持导入 Markdown 文件',
  }
}

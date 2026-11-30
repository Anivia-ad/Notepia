import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import { pickMarkdownFile } from '@/utils/markdownFilePicker'
import {
  MAX_MARKDOWN_FILE_SIZE,
  getMarkdownTitleFromFileName,
  isMarkdownFileName,
  stripUtf8Bom,
  validateMarkdownContent,
  validateMarkdownFile,
} from '@/utils/markdownImport'

describe('markdownImport and markdownFilePicker', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
  })

  it('validates case-insensitive extensions, 2MB boundary, title extraction, and BOM stripping', () => {
    expect(isMarkdownFileName('OS笔记.MD')).toBe(true)
    expect(isMarkdownFileName('notes.MarkDown')).toBe(true)
    expect(isMarkdownFileName('notes.txt')).toBe(false)

    expect(getMarkdownTitleFromFileName('  计算机网络复习.MARKDOWN  ')).toBe('计算机网络复习')
    expect(stripUtf8Bom('\uFEFF# 标题')).toBe('# 标题')
    expect(stripUtf8Bom('# 标题')).toBe('# 标题')

    expect(validateMarkdownFile({ name: 'exact.md', size: MAX_MARKDOWN_FILE_SIZE }).valid).toBe(
      true,
    )
    expect(validateMarkdownFile({ name: 'over.md', size: MAX_MARKDOWN_FILE_SIZE + 1 })).toEqual({
      valid: false,
      message: 'Markdown 文件不能超过 2MB',
    })
    expect(validateMarkdownFile({ name: 'image.png', size: 128 })).toEqual({
      valid: false,
      message: '请选择 .md 或 .markdown 文件',
    })

    expect(validateMarkdownContent('\uFEFF   \n\t  ')).toEqual({
      valid: false,
      content: '',
      message: 'Markdown 文件内容为空',
    })
    expect(validateMarkdownContent('\uFEFF# 第一章')).toEqual({
      valid: true,
      content: '# 第一章',
    })
  })

  it('reads WeChat message file using tempFile.name (ignoring extensionless tempFile.path) and strips BOM', async () => {
    uniMock.chooseMessageFile.mockImplementationOnce((options) => {
      expect(options.count).toBe(1)
      expect(options.type).toBe('file')
      expect(options.extension).toEqual(['md', 'markdown'])
      options.success?.({
        errMsg: 'chooseMessageFile:ok',
        tempFiles: [
          {
            name: '操作系统复习.md',
            path: 'wxfile://tmp_9f8a7b6c5d4e',
            size: 1024,
            type: 'file',
          },
        ],
      })
    })

    uniMock.readFile.mockImplementationOnce((options) => {
      expect(options.filePath).toBe('wxfile://tmp_9f8a7b6c5d4e')
      expect(options.encoding).toBe('utf-8')
      options.success?.({ data: '\uFEFF# 进程调度\n\n内容正文' })
    })

    await expect(pickMarkdownFile()).resolves.toEqual({
      status: 'success',
      fileName: '操作系统复习.md',
      size: 1024,
      content: '# 进程调度\n\n内容正文',
    })
  })

  it('rejects bad extension, oversize, blank content, read failure, and stays silent on cancel in WeChat', async () => {
    uniMock.chooseMessageFile.mockImplementationOnce((options) => {
      options.success?.({
        errMsg: 'chooseMessageFile:ok',
        tempFiles: [{ name: 'pic.png', path: 'wxfile://tmp_1', size: 100 }],
      })
    })
    await expect(pickMarkdownFile()).resolves.toEqual({
      status: 'error',
      message: '请选择 .md 或 .markdown 文件',
    })
    expect(uniMock.readFile).not.toHaveBeenCalled()

    uniMock.chooseMessageFile.mockImplementationOnce((options) => {
      options.success?.({
        errMsg: 'chooseMessageFile:ok',
        tempFiles: [
          { name: 'huge.markdown', path: 'wxfile://tmp_2', size: MAX_MARKDOWN_FILE_SIZE + 1 },
        ],
      })
    })
    await expect(pickMarkdownFile()).resolves.toEqual({
      status: 'error',
      message: 'Markdown 文件不能超过 2MB',
    })
    expect(uniMock.readFile).not.toHaveBeenCalled()

    uniMock.chooseMessageFile.mockImplementationOnce((options) => {
      options.success?.({
        errMsg: 'chooseMessageFile:ok',
        tempFiles: [{ name: 'empty.md', path: 'wxfile://tmp_3', size: 12 }],
      })
    })
    uniMock.readFile.mockImplementationOnce((options) => {
      options.success?.({ data: '\uFEFF  \n  ' })
    })
    await expect(pickMarkdownFile()).resolves.toEqual({
      status: 'error',
      message: 'Markdown 文件内容为空',
    })

    uniMock.chooseMessageFile.mockImplementationOnce((options) => {
      options.success?.({
        errMsg: 'chooseMessageFile:ok',
        tempFiles: [{ name: 'broken.md', path: 'wxfile://tmp_4', size: 12 }],
      })
    })
    uniMock.readFile.mockImplementationOnce((options) => {
      options.fail?.({ errMsg: 'readFile:fail permission denied' })
    })
    await expect(pickMarkdownFile()).resolves.toEqual({
      status: 'error',
      message: '读取文件内容失败，请确认文件未被损坏或重新转发后再试',
    })

    uniMock.chooseMessageFile.mockImplementationOnce((options) => {
      options.fail?.({ errMsg: 'chooseMessageFile:fail cancel' })
    })
    await expect(pickMarkdownFile()).resolves.toEqual({
      status: 'cancelled',
    })

    // 非字符串 ArrayBuffer 响应应按读取失败处理，而非报空文件
    uniMock.chooseMessageFile.mockImplementationOnce((options) => {
      options.success?.({
        errMsg: 'chooseMessageFile:ok',
        tempFiles: [{ name: 'binary.md', path: 'wxfile://tmp_bin', size: 12 }],
      })
    })
    uniMock.readFile.mockImplementationOnce((options) => {
      options.success?.({ data: new ArrayBuffer(4) })
    })
    await expect(pickMarkdownFile()).resolves.toEqual({
      status: 'error',
      message: '读取文件内容失败，请确认文件未被损坏或重新转发后再试',
    })
  })

  it('picks and reads markdown via H5 uni.chooseFile (including FileList, cancel, and error branches) without FileReader', async () => {
    Object.defineProperty(uni, 'chooseMessageFile', {
      value: undefined,
      writable: true,
      configurable: true,
    })

    const mockFile = {
      name: '离散数学.markdown',
      size: 512,
      text: vi.fn(async () => '\uFEFF# 图论总结'),
    }
    const fileListLike = {
      0: mockFile,
      length: 1,
    }

    uniMock.chooseFile.mockImplementationOnce((options) => {
      expect(options.count).toBe(1)
      expect(options.extension).toEqual(['.md', '.markdown'])
      options.success?.({
        tempFilePaths: ['blob:http://localhost/1'],
        tempFiles: fileListLike,
      })
    })

    await expect(pickMarkdownFile()).resolves.toEqual({
      status: 'success',
      fileName: '离散数学.markdown',
      size: 512,
      content: '# 图论总结',
    })
    expect(mockFile.text).toHaveBeenCalledTimes(1)

    // H5 取消选择静默返回 cancelled
    uniMock.chooseFile.mockImplementationOnce((options) => {
      options.fail?.({ errMsg: 'chooseFile:fail cancel' })
    })
    await expect(pickMarkdownFile()).resolves.toEqual({ status: 'cancelled' })

    // H5 空 FileList 静默返回 cancelled
    uniMock.chooseFile.mockImplementationOnce((options) => {
      options.success?.({ tempFilePaths: [], tempFiles: { length: 0 } })
    })
    await expect(pickMarkdownFile()).resolves.toEqual({ status: 'cancelled' })

    // H5 text() 读取抛错返回中文错误
    uniMock.chooseFile.mockImplementationOnce((options) => {
      options.success?.({
        tempFilePaths: ['blob:http://localhost/2'],
        tempFiles: [
          {
            name: 'broken.md',
            size: 100,
            text: vi.fn(async () => {
              throw new Error('read failed')
            }),
          },
        ],
      })
    })
    await expect(pickMarkdownFile()).resolves.toEqual({
      status: 'error',
      message: '读取文件内容失败，请确认文件未被损坏或重新转发后再试',
    })

    // H5 选择失败返回通用中文错误
    uniMock.chooseFile.mockImplementationOnce((options) => {
      options.fail?.({ errMsg: 'chooseFile:fail system error' })
    })
    await expect(pickMarkdownFile()).resolves.toEqual({
      status: 'error',
      message: '选择文件失败，请稍后重试',
    })

    // H5 File.prototype.text() 必须以文件实例为 this 调用，否则真实浏览器会抛出 Illegal invocation
    const strictFile = {
      name: 'strict-h5.md',
      size: 64,
      async text(this: unknown): Promise<string> {
        if (this !== strictFile) {
          throw new TypeError('Illegal invocation')
        }
        return '\uFEFF# 正确绑定 this'
      },
    }
    uniMock.chooseFile.mockImplementationOnce((options) => {
      options.success?.({
        tempFilePaths: ['blob:http://localhost/strict'],
        tempFiles: [strictFile],
      })
    })
    await expect(pickMarkdownFile()).resolves.toEqual({
      status: 'success',
      fileName: 'strict-h5.md',
      size: 64,
      content: '# 正确绑定 this',
    })
  })
})

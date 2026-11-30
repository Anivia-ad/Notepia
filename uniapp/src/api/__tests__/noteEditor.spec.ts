import { beforeEach, describe, expect, it } from 'vitest'
import { createNote, getNoteEditDetail, updateNote } from '@/api/noteEditor'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { NoteDetail } from '@/types/note'

describe('noteEditor APIs', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
  })

  it('createNote posts to /api/user/note and returns created id', async () => {
    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('POST')
      expect(options.url).toBe('/api/user/note')
      expect(options.data).toEqual({
        title: '进程调度笔记',
        content: '# 内容',
        courseId: 3,
      })
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: { id: 108 } } })
    })

    await expect(
      createNote({ title: '进程调度笔记', content: '# 内容', courseId: 3 }, { silentError: true }),
    ).resolves.toEqual({ id: 108 })
  })

  it('getNoteEditDetail requests /api/user/note/{id}/edit and propagates silentError rejection', async () => {
    const sample: NoteDetail = {
      id: 42,
      title: '编辑回显标题',
      content: '# 原文',
      courseId: 3,
      courseName: '操作系统',
      userId: 7,
      username: 'chenyuan',
      nickname: '陈远',
      viewCount: 99,
      createTime: '2026-11-20 09:00:00',
      updateTime: '2026-11-20 09:00:00',
    }

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('GET')
      expect(options.url).toBe('/api/user/note/42/edit')
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: sample } })
    })

    await expect(getNoteEditDetail(42, { silentError: true })).resolves.toEqual(sample)

    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 0, errorCode: 'BUSINESS_ERROR', message: '无权限编辑该笔记', data: null },
      })
    })

    await expect(getNoteEditDetail(42, { silentError: true })).rejects.toThrow('无权限编辑该笔记')
    expect(uniMock.showToast).not.toHaveBeenCalled()
  })

  it('updateNote sends PUT /api/user/note/{id} and propagates compliance error without double toast', async () => {
    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('PUT')
      expect(options.url).toBe('/api/user/note/42')
      expect(options.data).toEqual({
        title: '更新标题',
        content: '# 新正文',
        courseId: 5,
      })
      options.success?.({ statusCode: 200, data: { code: 1, message: 'success', data: null } })
    })

    await expect(
      updateNote(
        42,
        { title: '更新标题', content: '# 新正文', courseId: 5 },
        { silentError: true },
      ),
    ).resolves.toBeNull()

    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: {
          code: 0,
          errorCode: 'BUSINESS_ERROR',
          message: '内容包含敏感词，请修改后再提交',
          data: null,
        },
      })
    })

    await expect(
      updateNote(42, { title: '更新标题', content: '敏感词', courseId: 5 }, { silentError: true }),
    ).rejects.toThrow('内容包含敏感词，请修改后再提交')
    expect(uniMock.showToast).not.toHaveBeenCalled()
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import { createComment, getNoteComments } from '@/api/comment'
import { getNoteDetail } from '@/api/note'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { CommentItem } from '@/types/comment'
import type { NoteDetail } from '@/types/note'

describe('note detail and comment APIs', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
  })

  it('getNoteDetail requests /api/note/{id} and forwards RequestConfig', async () => {
    const sampleDetail: NoteDetail = {
      id: 42,
      title: '操作系统进程调度',
      courseId: 3,
      courseName: '操作系统',
      userId: 7,
      username: 'chenyuan',
      nickname: '陈远',
      viewCount: 128,
      createTime: '2026-11-20T10:00:00',
      updateTime: '2026-11-20T12:00:00',
      content: '# 调度算法\n\n内容',
    }

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('GET')
      expect(options.url).toBe('/api/note/42')
      expect(options.timeout).toBe(8000)
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: sampleDetail } })
    })

    await expect(getNoteDetail(42, { silentError: true, timeout: 8000 })).resolves.toEqual(
      sampleDetail,
    )
    expect(uniMock.showToast).not.toHaveBeenCalled()
  })

  it('getNoteComments requests /api/note/{noteId}/comments', async () => {
    const sampleComments: CommentItem[] = [
      {
        id: 101,
        noteId: 42,
        userId: 9,
        username: 'linxi',
        nickname: '林溪',
        content: '写得很清楚',
        createTime: '2026-11-21T09:30:00',
      },
    ]

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('GET')
      expect(options.url).toBe('/api/note/42/comments')
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: sampleComments } })
    })

    await expect(getNoteComments(42, { silentError: true })).resolves.toEqual(sampleComments)
  })

  it('createComment posts to /api/user/comments and propagates silentError business rejection', async () => {
    const created: CommentItem = {
      id: 102,
      noteId: 42,
      userId: 9,
      username: 'linxi',
      nickname: '林溪',
      content: '补充一条边界条件',
      createTime: '2026-11-21T10:00:00',
    }

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.method).toBe('POST')
      expect(options.url).toBe('/api/user/comments')
      expect(options.data).toEqual({ noteId: 42, content: '补充一条边界条件' })
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: created } })
    })

    await expect(
      createComment({ noteId: 42, content: '补充一条边界条件' }, { silentError: true }),
    ).resolves.toEqual(created)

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
      createComment({ noteId: 42, content: '违规词' }, { silentError: true }),
    ).rejects.toThrow('内容包含敏感词，请修改后再提交')
    expect(uniMock.showToast).not.toHaveBeenCalled()
  })
})

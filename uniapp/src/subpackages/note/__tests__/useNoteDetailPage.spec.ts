import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { CommentItem } from '@/types/comment'
import type { NoteDetail } from '@/types/note'
import { resetAuthRedirectLock } from '@/utils/request'
import { useNoteDetailPage } from '../composables/useNoteDetailPage'
import { clearAllNoteDetailDirty, markNoteDetailDirty } from '../utils/noteDetailDirty'

const SAMPLE_NOTE: NoteDetail = {
  id: 42,
  title: '操作系统进程调度实验总结',
  courseId: 3,
  courseName: '操作系统',
  userId: 7,
  username: 'chenyuan',
  nickname: '陈远',
  viewCount: 128,
  createTime: '2026-11-20 09:00:00',
  updateTime: '2026-11-21 14:20:00',
  content: '# 调度算法\n\n```mermaid\ngraph TD\n  A --> B\n```',
}

const SAMPLE_COMMENTS: CommentItem[] = [
  {
    id: 1,
    noteId: 42,
    userId: 7,
    username: 'chenyuan',
    nickname: '陈远',
    content: '补充一下时间片轮转边界条件',
    createTime: '2026-11-20 10:00:00',
  },
]

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

function setMockPages(routes: Array<{ route: string; options?: Record<string, string> }>): void {
  Object.defineProperty(globalThis, 'getCurrentPages', {
    value: () => routes,
    writable: true,
    configurable: true,
  })
}

describe('useNoteDetailPage', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    setActivePinia(createPinia())
    uniMock = installUniMock()
    resetAuthRedirectLock()
    clearAllNoteDetailDirty()
    setMockPages([
      { route: 'pages/notes/index' },
      { route: 'subpackages/note/detail', options: { id: '42' } },
    ])
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('blocks invalid noteId with zero API requests and supports back / notes tab fallback', () => {
    for (const badId of [undefined, 'abc', '0', '-1', '1.5', '9007199254740992']) {
      const page = useNoteDetailPage()
      page.handleLoad(badId === undefined ? {} : { id: badId })
      expect(page.invalidId.value).toBe(true)
      expect(uniMock.request).not.toHaveBeenCalled()
    }

    const pageWithHistory = useNoteDetailPage()
    pageWithHistory.handleLoad({ id: 'abc' })
    pageWithHistory.handleGoBack()
    expect(uniMock.navigateBack).toHaveBeenCalledTimes(1)

    setMockPages([{ route: 'subpackages/note/detail', options: { id: 'abc' } }])
    const pageWithoutHistory = useNoteDetailPage()
    pageWithoutHistory.handleLoad({ id: 'abc' })
    pageWithoutHistory.handleGoBack()
    expect(uniMock.switchTab).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/pages/notes/index' }),
    )
  })

  it('handles not-found note vs network failure and retries both on handleRetryAll without double toast', async () => {
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/note/42') {
        options.success?.({
          statusCode: 200,
          data: { code: 0, message: '笔记不存在', data: null },
        })
        return
      }
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: [] } })
    })

    const notFoundPage = useNoteDetailPage()
    notFoundPage.handleLoad({ id: '42' })
    await flushMicrotasks()

    expect(notFoundPage.detailNotFound.value).toBe(true)
    expect(notFoundPage.canShowActionBar.value).toBe(false)
    expect(uniMock.showToast).not.toHaveBeenCalled()

    uniMock.request.mockReset()
    let attempt = 0
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/note/42') {
        attempt += 1
        if (attempt === 1) {
          options.fail?.({ errMsg: 'request:fail timeout' })
          return
        }
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: SAMPLE_NOTE } })
        return
      }
      if (attempt === 1) {
        options.fail?.({ errMsg: 'request:fail timeout' })
        return
      }
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: SAMPLE_COMMENTS },
      })
    })

    const retryPage = useNoteDetailPage()
    retryPage.handleLoad({ id: '42' })
    await flushMicrotasks()
    expect(retryPage.detailError.value).toBe('请求超时，请稍后重试')
    expect(uniMock.showToast).not.toHaveBeenCalled()

    retryPage.handleRetryAll()
    await flushMicrotasks()
    expect(retryPage.note.value).toEqual(SAMPLE_NOTE)
    expect(retryPage.comments.value).toEqual(SAMPLE_COMMENTS)
    expect(uniMock.showToast).not.toHaveBeenCalled()
  })

  it('hydrates onShow without re-fetching detail unless dirty mark is set (10.5 hook)', async () => {
    let detailFetchCount = 0
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/note/42') {
        detailFetchCount += 1
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: { ...SAMPLE_NOTE, title: `标题-${detailFetchCount}` },
          },
        })
        return
      }
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: SAMPLE_COMMENTS },
      })
    })

    const page = useNoteDetailPage()
    page.handleLoad({ id: '42' })
    await flushMicrotasks()
    expect(detailFetchCount).toBe(1)

    page.handleShow()
    await flushMicrotasks()
    expect(detailFetchCount).toBe(1)

    markNoteDetailDirty(42)
    page.handleShow()
    await flushMicrotasks()
    expect(detailFetchCount).toBe(2)
    expect(page.note.value?.title).toBe('标题-2')

    page.handleShow()
    await flushMicrotasks()
    expect(detailFetchCount).toBe(2)
  })

  it('keeps article readable when comments fail and retries only comments endpoint', async () => {
    let detailCalls = 0
    let commentCalls = 0
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/note/42') {
        detailCalls += 1
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: SAMPLE_NOTE } })
        return
      }
      commentCalls += 1
      if (commentCalls === 1) {
        options.fail?.({ errMsg: 'request:fail' })
        return
      }
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: SAMPLE_COMMENTS },
      })
    })

    const page = useNoteDetailPage()
    page.handleLoad({ id: '42' })
    await flushMicrotasks()

    expect(page.note.value).toEqual(SAMPLE_NOTE)
    expect(page.commentsError.value).toBe('网络异常，请检查连接后重试')

    page.handleRetryComments()
    await flushMicrotasks()

    expect(detailCalls).toBe(1)
    expect(commentCalls).toBe(2)
    expect(page.commentsError.value).toBe('')
    expect(page.comments.value).toEqual(SAMPLE_COMMENTS)
  })

  it('prompts anonymous user with confirmColor #c96442, stores pendingRedirect, and navigates to login', () => {
    const authStore = useAuthStore()
    const page = useNoteDetailPage()
    page.handleLoad({ id: '42' })

    uniMock.showModal.mockImplementationOnce((options) => {
      expect(options.confirmColor).toBe('#c96442')
      options.success?.({ confirm: false, cancel: true })
    })
    page.handleRequestLoginForComment()
    expect(uniMock.navigateTo).not.toHaveBeenCalled()
    expect(authStore.pendingRedirect).toBe('')

    uniMock.showModal.mockImplementationOnce((options) => {
      expect(options.confirmColor).toBe('#c96442')
      options.success?.({ confirm: true, cancel: false })
    })
    page.handleRequestLoginForComment()
    expect(authStore.pendingRedirect).toBe('/subpackages/note/detail?id=42')
    expect(uniMock.navigateTo).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/subpackages/auth/login?redirect=%2Fsubpackages%2Fnote%2Fdetail%3Fid%3D42',
      }),
    )
  })

  it('validates blank & >500 comments, submits valid comment, refreshes list clearing prior commentsError, and falls back if refresh fails', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser({
      token: 'jwt-linxi',
      userId: 9,
      username: 'linxi',
      email: 'linxi@campus.edu',
      role: 0,
      avatar: null,
      nickname: '林溪',
    })

    let commentFetchCalls = 0
    const createdComment: CommentItem = {
      id: 88,
      noteId: 42,
      userId: 9,
      username: 'linxi',
      nickname: '林溪',
      content: '已补充边界条件',
      createTime: '2026-11-22 10:00:00',
    }
    const refreshedList: CommentItem[] = [...SAMPLE_COMMENTS, createdComment]

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/note/42') {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: SAMPLE_NOTE } })
        return
      }
      if (options.url === '/api/note/42/comments') {
        commentFetchCalls += 1
        if (commentFetchCalls === 1) {
          options.fail?.({ errMsg: 'request:fail' })
          return
        }
        if (commentFetchCalls === 2) {
          options.success?.({
            statusCode: 200,
            data: { code: 1, message: 'ok', data: refreshedList },
          })
          return
        }
        options.fail?.({ errMsg: 'request:fail' })
        return
      }
      if (options.url === '/api/user/comments') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: createdComment },
        })
      }
    })

    const page = useNoteDetailPage()
    page.handleLoad({ id: '42' })
    await flushMicrotasks()
    expect(page.commentsError.value).toBe('网络异常，请检查连接后重试')

    page.handleDraftChange('   \n  ')
    await expect(page.handleSubmitComment()).resolves.toBe(false)
    expect(page.commentSubmitError.value).toBe('请输入评论内容')

    const tooLong = '超'.repeat(501)
    page.handleDraftChange(tooLong)
    expect(page.isDraftOverLimit.value).toBe(true)
    expect(page.commentDraft.value).toBe(tooLong)
    await expect(page.handleSubmitComment()).resolves.toBe(false)
    expect(page.commentSubmitError.value).toBe('评论内容不能超过 500 字')
    expect(page.commentDraft.value).toBe(tooLong)

    page.handleDraftChange('  已补充边界条件  ')
    await expect(page.handleSubmitComment()).resolves.toBe(true)
    expect(page.commentDraft.value).toBe('')
    expect(page.commentsError.value).toBe('')
    expect(uniMock.showToast).toHaveBeenCalledWith({ title: '已发布评论', icon: 'none' })
    expect(page.comments.value).toEqual(refreshedList)

    const secondComment: CommentItem = { ...createdComment, id: 89, content: '二次提交回退' }
    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: secondComment },
      })
    })
    page.handleDraftChange('二次提交回退')
    await expect(page.handleSubmitComment()).resolves.toBe(true)
    expect(page.comments.value).toEqual([...refreshedList, secondComment])
  })

  it('preserves comment draft on sensitive word rejection and 401 expiry with single toast', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser({
      token: 'jwt-linxi',
      userId: 9,
      username: 'linxi',
      email: 'linxi@campus.edu',
      role: 0,
      avatar: null,
      nickname: '林溪',
    })

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/note/42') {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: SAMPLE_NOTE } })
        return
      }
      if (options.url === '/api/note/42/comments') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COMMENTS },
        })
        return
      }
      if (options.url === '/api/user/comments') {
        options.success?.({
          statusCode: 200,
          data: {
            code: 0,
            errorCode: 'BUSINESS_ERROR',
            message: '内容包含敏感词，请修改后再提交',
            data: null,
          },
        })
      }
    })

    const page = useNoteDetailPage()
    page.handleLoad({ id: '42' })
    await flushMicrotasks()

    page.handleDraftChange('包含敏感词的草稿')
    await expect(page.handleSubmitComment()).resolves.toBe(false)
    expect(page.commentDraft.value).toBe('包含敏感词的草稿')
    expect(page.commentSubmitError.value).toBe('内容包含敏感词，请修改后再提交')
    expect(page.commentDraftPreservedNotice.value).toBe(true)
    expect(uniMock.showToast).toHaveBeenCalledTimes(1)

    page.handleDraftChange('修改后的草稿')
    expect(page.commentSubmitError.value).toBe('')
    expect(page.commentDraftPreservedNotice.value).toBe(false)

    uniMock.showToast.mockClear()
    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({ statusCode: 401, data: { code: 0, message: '未登录' } })
    })

    await expect(page.handleSubmitComment()).resolves.toBe(false)
    expect(page.commentDraft.value).toBe('修改后的草稿')
    expect(uniMock.showToast).toHaveBeenCalledTimes(1)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '登录已过期，请重新登录',
      icon: 'none',
    })
  })

  it('enforces action bar permissions (hidden / non-author even role=1 / author) and double-tap lock', async () => {
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/note/42') {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: SAMPLE_NOTE } })
        return
      }
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: SAMPLE_COMMENTS },
      })
    })

    const authStore = useAuthStore()
    const page = useNoteDetailPage()
    page.handleLoad({ id: '42' })
    await flushMicrotasks()

    expect(page.canShowActionBar.value).toBe(false)
    expect(page.canShowEditAction.value).toBe(false)

    authStore.setLoginUser({
      token: 'jwt-admin-non-author',
      userId: 99,
      username: 'admin_student',
      email: 'admin@campus.edu',
      role: 1,
      avatar: null,
      nickname: '管理员同学',
    })
    expect(page.canShowActionBar.value).toBe(true)
    expect(page.canShowEditAction.value).toBe(false)

    authStore.setLoginUser({
      token: 'jwt-author',
      userId: 7,
      username: 'chenyuan',
      email: 'chen@campus.edu',
      role: 0,
      avatar: null,
      nickname: '陈远',
    })
    expect(page.canShowActionBar.value).toBe(true)
    expect(page.canShowEditAction.value).toBe(true)

    page.handleAiAssistantTap()
    page.handleEditNoteTap()
    expect(uniMock.showToast).toHaveBeenCalledTimes(1)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: 'AI 学习助手即将上线，敬请期待',
      icon: 'none',
    })
  })

  it('rejects non-author handleEditNoteTap and navigates author to editor?id=42 when unlocked', async () => {
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/note/42') {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: SAMPLE_NOTE } })
        return
      }
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: SAMPLE_COMMENTS },
      })
    })

    const authStore = useAuthStore()
    const page = useNoteDetailPage()
    page.handleLoad({ id: '42' })
    await flushMicrotasks()

    authStore.setLoginUser({
      token: 'jwt-non-author',
      userId: 99,
      username: 'other',
      email: 'other@campus.edu',
      role: 1,
      avatar: null,
      nickname: '其他同学',
    })
    page.handleEditNoteTap()
    expect(uniMock.navigateTo).not.toHaveBeenCalled()
    expect(uniMock.showToast).not.toHaveBeenCalled()

    authStore.setLoginUser({
      token: 'jwt-author',
      userId: 7,
      username: 'chenyuan',
      email: 'chen@campus.edu',
      role: 0,
      avatar: null,
      nickname: '陈远',
    })
    page.handleEditNoteTap()
    expect(uniMock.navigateTo).toHaveBeenCalledTimes(1)
    expect(uniMock.navigateTo).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/subpackages/note/editor?id=42',
      }),
    )
    expect(uniMock.showToast).not.toHaveBeenCalled()
  })

  it('hydrates login and logout state from storage on handleShow()', async () => {
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/note/42') {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: SAMPLE_NOTE } })
        return
      }
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: SAMPLE_COMMENTS },
      })
    })

    const page = useNoteDetailPage()
    page.handleLoad({ id: '42' })
    await flushMicrotasks()
    expect(page.isLoggedIn.value).toBe(false)
    expect(page.canShowActionBar.value).toBe(false)

    uniMock.storage.set('notepia:token', 'stored-jwt')
    uniMock.storage.set(
      'notepia:user',
      JSON.stringify({
        token: 'stored-jwt',
        userId: 7,
        username: 'chenyuan',
        email: 'chen@campus.edu',
        role: 0,
        avatar: null,
        nickname: '陈远',
      }),
    )

    page.handleShow()
    expect(page.isLoggedIn.value).toBe(true)
    expect(page.canShowActionBar.value).toBe(true)
    expect(page.canShowEditAction.value).toBe(true)

    uniMock.storage.delete('notepia:token')
    uniMock.storage.delete('notepia:user')
    page.handleShow()
    expect(page.isLoggedIn.value).toBe(false)
    expect(page.canShowActionBar.value).toBe(false)
  })

  it('resets commentSubmitting and commentDraft when handleLoad runs mid-submit', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser({
      token: 'jwt-linxi',
      userId: 9,
      username: 'linxi',
      email: 'linxi@campus.edu',
      role: 0,
      avatar: null,
      nickname: '林溪',
    })

    let resolveSubmit: ((res: unknown) => void) | undefined
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/note/42') {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: SAMPLE_NOTE } })
        return
      }
      if (options.url === '/api/note/42/comments') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COMMENTS },
        })
        return
      }
      if (options.url === '/api/user/comments') {
        resolveSubmit = (res) => options.success?.(res as { statusCode: number; data: unknown })
      }
    })

    const page = useNoteDetailPage()
    page.handleLoad({ id: '42' })
    await flushMicrotasks()

    page.handleDraftChange('在途评论')
    const submitPromise = page.handleSubmitComment()
    expect(page.commentSubmitting.value).toBe(true)

    page.handleLoad({ id: '43' })
    expect(page.commentSubmitting.value).toBe(false)
    expect(page.commentDraft.value).toBe('')

    resolveSubmit?.({
      statusCode: 200,
      data: {
        code: 1,
        message: 'ok',
        data: {
          id: 99,
          noteId: 42,
          userId: 9,
          username: 'linxi',
          nickname: '林溪',
          content: '在途评论',
          createTime: '2026-11-22 10:00:00',
        },
      },
    })
    await expect(submitPromise).resolves.toBe(false)
    expect(page.commentSubmitting.value).toBe(false)
  })

  it('preserves note.value and re-marks dirty when onShow dirty refresh fails transiently', async () => {
    let detailAttempts = 0
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/note/42') {
        detailAttempts += 1
        if (detailAttempts === 1) {
          options.success?.({
            statusCode: 200,
            data: { code: 1, message: 'ok', data: SAMPLE_NOTE },
          })
          return
        }
        if (detailAttempts === 2) {
          options.fail?.({ errMsg: 'request:fail' })
          return
        }
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: { ...SAMPLE_NOTE, title: '重新刷新成功标题' } },
        })
        return
      }
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: SAMPLE_COMMENTS },
      })
    })

    const page = useNoteDetailPage()
    page.handleLoad({ id: '42' })
    await flushMicrotasks()
    expect(page.note.value).toEqual(SAMPLE_NOTE)

    markNoteDetailDirty(42)
    page.handleShow()
    await flushMicrotasks()

    expect(page.note.value).toEqual(SAMPLE_NOTE)
    expect(page.detailError.value).toBe('')
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '刷新笔记失败，已保留当前内容',
      icon: 'none',
    })

    page.handleShow()
    await flushMicrotasks()
    expect(detailAttempts).toBe(3)
    expect(page.note.value?.title).toBe('重新刷新成功标题')
  })

  it('clears pendingRedirect if navigateTo fails on login prompt and guards overlapping showModal calls', () => {
    const authStore = useAuthStore()
    const page = useNoteDetailPage()
    page.handleLoad({ id: '42' })

    uniMock.showModal.mockImplementationOnce((options) => {
      page.handleRequestLoginForComment()
      expect(uniMock.showModal).toHaveBeenCalledTimes(1)
      options.success?.({ confirm: true, cancel: false })
      options.complete?.({ errMsg: 'showModal:ok' })
    })
    uniMock.navigateTo.mockImplementationOnce((options) => {
      options.fail?.({ errMsg: 'navigateTo:fail' })
    })

    page.handleRequestLoginForComment()
    expect(authStore.pendingRedirect).toBe('')
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '暂时无法打开登录页，请稍后重试',
      icon: 'none',
    })
  })

  it('discards in-flight responses after handleUnload', async () => {
    let resolveDetail: ((value: unknown) => void) | undefined
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/note/42') {
        resolveDetail = (res) => options.success?.(res as { statusCode: number; data: unknown })
        return
      }
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: [] } })
    })

    const page = useNoteDetailPage()
    page.handleLoad({ id: '42' })
    page.handleUnload()

    resolveDetail?.({ statusCode: 200, data: { code: 1, message: 'ok', data: SAMPLE_NOTE } })
    await flushMicrotasks()

    expect(page.note.value).toBeNull()
    expect(page.detailLoading.value).toBe(false)
  })
})

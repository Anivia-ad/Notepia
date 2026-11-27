import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { Course } from '@/types/course'
import type { NoteDetail } from '@/types/note'
import { resetAuthRedirectLock } from '@/utils/request'
import { useNoteEditorPage } from '../composables/useNoteEditorPage'
import { clearAllNoteDetailDirty, consumeNoteDetailDirty } from '../utils/noteDetailDirty'
import { loadNoteEditorDraft, saveNoteEditorDraft } from '../utils/noteEditorDraft'

const SAMPLE_COURSES: Course[] = [
  {
    id: 3,
    name: '数据结构',
    department: '计算机学院',
    createTime: '2026-05-01 10:00:00',
    updateTime: '2026-05-01 10:00:00',
  },
  {
    id: 5,
    name: '操作系统',
    department: '计算机学院',
    createTime: '2026-05-01 10:00:00',
    updateTime: '2026-05-01 10:00:00',
  },
]

const SAMPLE_EDIT_NOTE: NoteDetail = {
  id: 42,
  title: '操作系统进程调度',
  content: '# 原有正文\n\n第一段内容',
  courseId: 5,
  courseName: '操作系统',
  userId: 7,
  username: 'chenyuan',
  nickname: '陈远',
  viewCount: 128,
  createTime: '2026-11-20 09:00:00',
  updateTime: '2026-11-20 09:00:00',
}

function setLoggedInUser(userId = 9, username = 'linxi', nickname = '林溪'): void {
  const authStore = useAuthStore()
  authStore.setLoginUser({
    token: `jwt-${username}`,
    userId,
    username,
    email: `${username}@campus.edu`,
    role: 0,
    avatar: null,
    nickname,
  })
}

function setMockPages(routes: Array<{ route: string; options?: Record<string, string> }>): void {
  Object.defineProperty(globalThis, 'getCurrentPages', {
    value: () => routes,
    writable: true,
    configurable: true,
  })
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('useNoteEditorPage', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    setActivePinia(createPinia())
    uniMock = installUniMock()
    resetAuthRedirectLock()
    clearAllNoteDetailDirty()
    setMockPages([{ route: 'pages/notes/index' }, { route: 'subpackages/note/editor' }])
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('blocks unauthenticated direct link with zero API requests, avoids loop on cancel, and hydrates onShow after login', async () => {
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
      }
    })

    const authStore = useAuthStore()
    const page = useNoteEditorPage()
    page.handleLoad({ courseId: '3' })

    expect(page.needsLogin.value).toBe(true)
    expect(uniMock.request).not.toHaveBeenCalled()
    expect(authStore.pendingRedirect).toBe('/subpackages/note/editor?courseId=3')
    expect(uniMock.navigateTo).toHaveBeenCalledTimes(1)
    expect(uniMock.navigateTo).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/subpackages/auth/login?redirect=%2Fsubpackages%2Fnote%2Feditor%3FcourseId%3D3',
      }),
    )

    // 用户取消登录返回编辑器，不重复跳转死循环
    page.handleShow()
    expect(page.needsLogin.value).toBe(true)
    expect(uniMock.navigateTo).toHaveBeenCalledTimes(1)
    expect(uniMock.request).not.toHaveBeenCalled()

    // 完成登录返回后，onShow 自动水合拉取课程并预选 courseId=3
    setLoggedInUser(9)
    page.handleShow()
    await flushMicrotasks()

    expect(page.needsLogin.value).toBe(false)
    expect(uniMock.request).toHaveBeenCalledWith(expect.objectContaining({ url: '/api/course' }))
    expect(page.form.courseId).toBe(3)
  })

  it('restores per-user draft, resets stale courseId while preserving title/content, autosaves at 800ms, and clears or keeps draft as required', async () => {
    setLoggedInUser(9)
    saveNoteEditorDraft(9, {
      title: '图论草稿',
      content: '# BFS 与 DFS',
      courseId: 999,
      savedAt: '2026-11-27 08:15:00',
    })

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
      }
    })

    const page = useNoteEditorPage()
    page.handleLoad({ courseId: '3' })
    await flushMicrotasks()

    expect(page.form.title).toBe('图论草稿')
    expect(page.form.content).toBe('# BFS 与 DFS')
    expect(page.form.courseId).toBe(0)
    expect(page.courseWarning.value).toBe('原草稿课程已变更，请重新选择课程')
    expect(page.draftBannerText.value).toBe('已恢复上次暂存的草稿（11/27 08:15）')

    page.handleCoursePickerChange({ detail: { value: 0 } })
    page.handleTitleInput('图论总结修订')
    await vi.advanceTimersByTimeAsync(800)

    const saved = loadNoteEditorDraft(9)
    expect(saved?.courseId).toBe(3)
    expect(saved?.title).toBe('图论总结修订')

    // 取消并返回保留草稿
    await page.handleCancelAndBack()
    expect(loadNoteEditorDraft(9)?.title).toBe('图论总结修订')
    expect(uniMock.navigateBack).toHaveBeenCalledTimes(1)

    // 清空草稿需红按钮确认
    uniMock.showModal.mockImplementationOnce((options) => {
      expect(options.confirmColor).toBe('#b53333')
      options.success?.({ confirm: true, cancel: false })
    })
    await expect(page.handleClearDraft()).resolves.toBe(true)
    expect(loadNoteEditorDraft(9)).toBeNull()
    expect(page.form.title).toBe('')
    expect(page.form.content).toBe('')
    expect(page.form.courseId).toBe(0)
  })

  it('imports markdown with empty-title backfill, overwrite confirmation, and zero mutation on error', async () => {
    setLoggedInUser(9)
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
      }
    })

    const page = useNoteEditorPage()
    page.handleLoad()
    await flushMicrotasks()

    // 空正文直接导入并自动回填标题，且在发布模式下立即写草稿
    uniMock.chooseMessageFile.mockImplementationOnce((options) => {
      options.success?.({
        tempFiles: [{ name: '计算机网络期中复习.md', path: 'wxfile://tmp_hash', size: 256 }],
      })
    })
    uniMock.readFile.mockImplementationOnce((options) => {
      options.success?.({ data: '\uFEFF# TCP 拥塞控制' })
    })

    await expect(page.handleImportMarkdown()).resolves.toBe(true)
    expect(page.form.content).toBe('# TCP 拥塞控制')
    expect(page.form.title).toBe('计算机网络期中复习')
    expect(page.importedFileName.value).toBe('计算机网络期中复习.md')
    expect(loadNoteEditorDraft(9)?.content).toBe('# TCP 拥塞控制')

    // 导入报错分毫不动既有表单
    uniMock.chooseMessageFile.mockImplementationOnce((options) => {
      options.success?.({
        tempFiles: [{ name: 'bad.png', path: 'wxfile://tmp_bad', size: 128 }],
      })
    })
    await expect(page.handleImportMarkdown()).resolves.toBe(false)
    expect(page.form.content).toBe('# TCP 拥塞控制')
    expect(page.form.title).toBe('计算机网络期中复习')

    // 非空正文导入取消覆盖时保持原文；确认覆盖时保留已填标题
    uniMock.chooseMessageFile.mockImplementationOnce((options) => {
      options.success?.({
        tempFiles: [{ name: '新文件名.markdown', path: 'wxfile://tmp_new', size: 128 }],
      })
    })
    uniMock.readFile.mockImplementationOnce((options) => {
      options.success?.({ data: '# 替换后的内容' })
    })
    uniMock.showModal.mockImplementationOnce((options) => {
      expect(options.confirmColor).toBe('#c96442')
      options.success?.({ confirm: false, cancel: true })
    })
    await expect(page.handleImportMarkdown()).resolves.toBe(false)
    expect(page.form.content).toBe('# TCP 拥塞控制')

    uniMock.chooseMessageFile.mockImplementationOnce((options) => {
      options.success?.({
        tempFiles: [{ name: '新文件名.markdown', path: 'wxfile://tmp_new', size: 128 }],
      })
    })
    uniMock.readFile.mockImplementationOnce((options) => {
      options.success?.({ data: '# 替换后的内容' })
    })
    uniMock.showModal.mockImplementationOnce((options) => {
      expect(options.confirmColor).toBe('#c96442')
      options.success?.({ confirm: true, cancel: false })
    })
    await expect(page.handleImportMarkdown()).resolves.toBe(true)
    expect(page.form.content).toBe('# 替换后的内容')
    expect(page.form.title).toBe('计算机网络期中复习')
  })

  it('tracks cursor for toolbar, hides keyboard on preview switch, switches back on validation failure, and publishes cleanly', async () => {
    setLoggedInUser(9)
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
        return
      }
      if (options.url === '/api/user/note') {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: { id: 108 } } })
      }
    })

    const noteFilterStore = useNoteFilterStore()
    const page = useNoteEditorPage()
    page.handleLoad()
    await flushMicrotasks()

    page.handleTextareaInput({ detail: { value: '重点总结', cursor: 4 } })
    page.handleToolbarAction('divider')
    expect(page.form.content).toBe('重点总结\n\n---\n\n')

    page.handleSwitchTab('preview')
    expect(page.activeTab.value).toBe('preview')
    expect(uniMock.hideKeyboard).toHaveBeenCalledTimes(1)

    // 预览态提交缺失课程和标题，应自动切回编辑标红
    page.handleTitleInput('超'.repeat(201))
    expect(page.isTitleOverLimit.value).toBe(true)
    await expect(page.handleSubmit()).resolves.toBe(false)
    expect(page.activeTab.value).toBe('edit')
    expect(page.fieldErrors.courseId).toBe('请选择所属课程')
    expect(page.fieldErrors.title).toBe('标题长度不能超过 200 个字符')

    page.handleCoursePickerChange({ detail: { value: 0 } })
    page.handleTitleInput('  数据结构笔记  ')
    await expect(page.handleSubmit()).resolves.toBe(true)

    expect(loadNoteEditorDraft(9)).toBeNull()
    expect(noteFilterStore.consumeNotesDirty()).toBe(true)
    expect(uniMock.redirectTo).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/subpackages/note/detail?id=108' }),
    )
    expect(uniMock.showToast).toHaveBeenCalledWith({ title: '笔记已发布', icon: 'none' })

    // 发布成功触发卸载时不得重新写回草稿
    page.handleUnload()
    expect(loadNoteEditorDraft(9)).toBeNull()
  })

  it('handles edit mode invalid id, ownership/not-found guard, zero publish-draft access, dirty confirm, and double dirty flags', async () => {
    // 非法 id 零请求
    const badPage = useNoteEditorPage()
    badPage.handleLoad({ id: 'abc' })
    expect(badPage.invalidId.value).toBe(true)
    expect(uniMock.request).not.toHaveBeenCalled()

    setLoggedInUser(7, 'chenyuan', '陈远')
    saveNoteEditorDraft(7, {
      title: '另存的发布草稿',
      content: '不要被编辑模式覆盖',
      courseId: 3,
    })

    // 非作者拦截
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
        return
      }
      if (options.url === '/api/user/note/42/edit') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: { ...SAMPLE_EDIT_NOTE, userId: 999 } },
        })
      }
    })
    const forbiddenPage = useNoteEditorPage()
    forbiddenPage.handleLoad({ id: '42' })
    await flushMicrotasks()
    expect(forbiddenPage.editForbiddenOrNotFound.value).toBe('只能编辑自己发布的笔记')

    // 正常作者编辑回显、修改提示、保存刷新双脏标记
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
        return
      }
      if (options.url === '/api/user/note/42/edit') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_EDIT_NOTE },
        })
        return
      }
      if (options.url === '/api/user/note/42') {
        expect(options.method).toBe('PUT')
        options.success?.({ statusCode: 200, data: { code: 1, message: 'success', data: null } })
      }
    })

    const noteFilterStore = useNoteFilterStore()
    const editPage = useNoteEditorPage()
    editPage.handleLoad({ id: '42' })
    await flushMicrotasks()

    expect(uniMock.setNavigationBarTitle).toHaveBeenCalledWith({ title: '编辑笔记' })
    expect(editPage.form.title).toBe('操作系统进程调度')
    expect(editPage.form.courseId).toBe(5)

    // 未改动直接返回不弹窗
    await editPage.handleCancelAndBack()
    expect(uniMock.showModal).not.toHaveBeenCalled()
    expect(uniMock.navigateBack).toHaveBeenCalledTimes(1)

    // 有改动放弃弹红确认
    editPage.handleTextareaInput({ detail: { value: '# 修改后的正文' } })
    uniMock.showModal.mockImplementationOnce((options) => {
      expect(options.confirmColor).toBe('#b53333')
      options.success?.({ confirm: false, cancel: true })
    })
    await editPage.handleCancelAndBack()
    expect(uniMock.navigateBack).toHaveBeenCalledTimes(1)

    await expect(editPage.handleSubmit()).resolves.toBe(true)
    expect(noteFilterStore.consumeNotesDirty()).toBe(true)
    expect(consumeNoteDetailDirty(42)).toBe(true)
    expect(uniMock.navigateBack).toHaveBeenCalledTimes(2)
    // 编辑模式绝不干扰发布草稿
    expect(loadNoteEditorDraft(7)?.title).toBe('另存的发布草稿')
  })

  it('preserves form on compliance rejection / 401 expiry with single toast and discards responses after unload', async () => {
    setLoggedInUser(9)
    let resolveCreate: ((res: { statusCode: number; data: unknown }) => void) | undefined

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
        return
      }
      if (options.url === '/api/user/note') {
        resolveCreate = (res) => options.success?.(res)
      }
    })

    const page = useNoteEditorPage()
    page.handleLoad()
    await flushMicrotasks()

    page.handleCoursePickerChange({ detail: { value: 0 } })
    page.handleTitleInput('我的合规测试笔记')
    page.handleTextareaInput({ detail: { value: '包含敏感词的正文' } })

    const rejectPromise = page.handleSubmit()
    resolveCreate?.({
      statusCode: 200,
      data: {
        code: 0,
        errorCode: 'BUSINESS_ERROR',
        message: '内容包含敏感词，请修改后再提交',
        data: null,
      },
    })
    await expect(rejectPromise).resolves.toBe(false)

    expect(page.form.title).toBe('我的合规测试笔记')
    expect(page.form.content).toBe('包含敏感词的正文')
    expect(page.submitError.value).toBe('内容包含敏感词，请修改后再提交')
    expect(page.draftPreservedNotice.value).toBe(true)
    expect(uniMock.showToast).toHaveBeenCalledTimes(1)

    // 401 刷新草稿并保留表单
    uniMock.showToast.mockClear()
    const expiredPromise = page.handleSubmit()
    resolveCreate?.({ statusCode: 401, data: { code: 0, message: '未登录' } })
    await expect(expiredPromise).resolves.toBe(false)
    expect(page.form.content).toBe('包含敏感词的正文')
    expect(loadNoteEditorDraft(9)?.content).toBe('包含敏感词的正文')
    expect(uniMock.showToast).toHaveBeenCalledTimes(1)

    // 卸载丢弃在途回调
    setLoggedInUser(9)
    const inflightPromise = page.handleSubmit()
    page.handleUnload()
    resolveCreate?.({ statusCode: 200, data: { code: 1, message: 'ok', data: { id: 200 } } })
    await expect(inflightPromise).resolves.toBe(false)
    expect(page.submitting.value).toBe(false)
  })

  it('prevents ghost draft from ?courseId= prefill and handles handleHide/handleUnload flush + post-publish handleHide guard', async () => {
    setLoggedInUser(9)
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
        return
      }
      if (options.url === '/api/user/note') {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: { id: 109 } } })
      }
    })

    const page = useNoteEditorPage()
    page.handleLoad({ courseId: '3' })
    await flushMicrotasks()

    expect(page.form.courseId).toBe(3)
    expect(page.canShowClearDraftAction.value).toBe(false)

    // 仅自动预填课程且无用户操作时，handleHide/handleCancelAndBack/handleUnload 均不写入幽灵草稿
    page.handleHide()
    expect(loadNoteEditorDraft(9)).toBeNull()
    await page.handleCancelAndBack()
    expect(loadNoteEditorDraft(9)).toBeNull()

    // 用户输入后未满 800ms 切后台立即刷盘，清空输入后切后台立即删除空草稿
    page.handleTitleInput('未满防抖标题')
    page.handleHide()
    expect(loadNoteEditorDraft(9)?.title).toBe('未满防抖标题')

    page.handleTitleInput('   ')
    page.handleUnload()
    expect(loadNoteEditorDraft(9)).toBeNull()

    // 重新挂载、输入并发布成功后，handleHide 不得重新写回已清理草稿
    const page2 = useNoteEditorPage()
    page2.handleLoad({ courseId: '3' })
    await flushMicrotasks()
    page2.handleTitleInput('正式发布标题')
    page2.handleTextareaInput({ detail: { value: '# 正文' } })
    await expect(page2.handleSubmit()).resolves.toBe(true)
    expect(loadNoteEditorDraft(9)).toBeNull()

    page2.handleHide()
    expect(loadNoteEditorDraft(9)).toBeNull()
  })

  it('falls back to notes tab on invalid createNote id, re-initializes on user switch in handleShow, and guards modalOpen on handleSubmit', async () => {
    setLoggedInUser(9)
    saveNoteEditorDraft(9, {
      title: '用户9本地草稿',
      content: '用户9正文',
      courseId: 3,
    })
    saveNoteEditorDraft(7, {
      title: '用户7本地草稿',
      content: '用户7正文',
      courseId: 5,
    })

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
        return
      }
      if (options.url === '/api/user/note') {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: { id: 0 } } })
      }
    })

    const page = useNoteEditorPage()
    page.handleLoad()
    await flushMicrotasks()
    expect(page.form.title).toBe('用户9本地草稿')

    // 弹窗打开期间阻断 handleSubmit
    let resolveModal: ((res: { confirm: boolean; cancel: boolean }) => void) | undefined
    uniMock.showModal.mockImplementationOnce((options) => {
      resolveModal = (res) => options.success?.(res)
    })
    const clearPromise = page.handleClearDraft()
    await expect(page.handleSubmit()).resolves.toBe(false)
    resolveModal?.({ confirm: false, cancel: true })
    await expect(clearPromise).resolves.toBe(false)

    // 返回非法新建 id 时回退笔记广场
    await expect(page.handleSubmit()).resolves.toBe(true)
    expect(uniMock.redirectTo).not.toHaveBeenCalled()
    expect(uniMock.switchTab).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/pages/notes/index' }),
    )

    // 切换用户返回编辑器 handleShow 重置并加载新用户草稿
    saveNoteEditorDraft(9, {
      title: '用户9本地草稿',
      content: '用户9正文',
      courseId: 3,
    })
    const page2 = useNoteEditorPage()
    page2.handleLoad()
    await flushMicrotasks()
    expect(page2.form.title).toBe('用户9本地草稿')

    setLoggedInUser(7, 'chenyuan', '陈远')
    page2.handleShow()
    await flushMicrotasks()
    expect(page2.form.title).toBe('用户7本地草稿')
    expect(page2.form.courseId).toBe(5)
  })

  it('handles HTTP 403 submission error visibly without duplicate toast, and syncs toolbar selection/focus back to textarea', async () => {
    setLoggedInUser(9)
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
        return
      }
      if (options.url === '/api/user/note') {
        options.success?.({ statusCode: 403, data: { code: 0, message: 'forbidden' } })
      }
    })

    const page = useNoteEditorPage()
    page.handleLoad()
    await flushMicrotasks()

    page.handleCoursePickerChange({ detail: { value: 0 } })
    page.handleTitleInput('权限测试标题')
    page.handleTextareaInput({ detail: { value: 'hello world' } })
    page.handleTextareaBlur({ detail: { selectionStart: 6, selectionEnd: 11 } })
    page.handleToolbarAction('bold')

    expect(page.form.content).toBe('hello **world**')
    expect(page.textareaFocus.value).toBe(true)
    expect(page.textareaSelectionStart.value).toBe(15)
    expect(page.textareaSelectionEnd.value).toBe(15)

    // 普通输入或失焦后恢复 selection 为 -1，blur 同步清空 focus
    page.handleTextareaInput({ detail: { value: 'hello **world**!', cursor: 16 } })
    expect(page.textareaSelectionStart.value).toBe(-1)
    expect(page.textareaSelectionEnd.value).toBe(-1)

    page.handleToolbarAction('inlineCode')
    expect(page.textareaFocus.value).toBe(true)
    expect(page.textareaSelectionStart.value).toBe(17)
    expect(page.textareaSelectionEnd.value).toBe(19)

    page.handleTextareaBlur({ detail: { cursor: 19 } })
    expect(page.textareaFocus.value).toBe(false)
    expect(page.textareaSelectionStart.value).toBe(-1)
    expect(page.textareaSelectionEnd.value).toBe(-1)

    // 预览态遇 HTTP 403 时切回编辑并展示行内错误，且不重复弹 Toast（request.ts 已弹过一次）
    page.handleSwitchTab('preview')
    await expect(page.handleSubmit()).resolves.toBe(false)
    expect(page.activeTab.value).toBe('edit')
    expect(page.submitError.value).toBe('没有权限访问该资源')
    expect(page.draftPreservedNotice.value).toBe(true)
    expect(uniMock.showToast).toHaveBeenCalledTimes(1)
  })

  it('covers edit-mode 401/403/404, handleRetryEditLoad, handleRetryCourses, and missing edit course resolution', async () => {
    setLoggedInUser(7, 'chenyuan', '陈远')
    let courseAttempts = 0
    let editAttempts = 0

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        courseAttempts += 1
        if (courseAttempts === 1) {
          options.fail?.({ errMsg: 'request:fail timeout' })
          return
        }
        // 返回不包含 courseId=5 的课程列表，触发编辑态失效课程提示
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: [SAMPLE_COURSES[0]] },
        })
        return
      }
      if (options.url === '/api/user/note/42/edit') {
        editAttempts += 1
        if (editAttempts === 1) {
          options.success?.({ statusCode: 401, data: { code: 0, message: '未登录' } })
          return
        }
        if (editAttempts === 2) {
          options.fail?.({ errMsg: 'request:fail' })
          return
        }
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_EDIT_NOTE },
        })
      }
    })

    const page = useNoteEditorPage()
    page.handleLoad({ id: '42' })
    await flushMicrotasks()

    expect(page.coursesError.value).toBe('请求超时，请稍后重试')
    expect(page.needsLogin.value).toBe(true)

    // 重新登录后 handleShow 恢复，编辑详情首次网络失败支持 handleRetryEditLoad，课程失败支持 handleRetryCourses
    setLoggedInUser(7, 'chenyuan', '陈远')
    page.handleShow()
    await flushMicrotasks()
    expect(page.editLoadError.value).toBe('网络异常，请检查连接后重试')

    page.handleRetryEditLoad()
    await flushMicrotasks()
    expect(page.editLoadError.value).toBe('')
    expect(page.form.courseId).toBe(0)
    expect(page.courseWarning.value).toBe('原笔记所属课程已变更，请重新选择课程')

    // 当课程尚未加载且编辑详情存在 courseName 时，selectedCourseLabel 回退展示原课程名
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.fail?.({ errMsg: 'request:fail' })
        return
      }
      if (options.url === '/api/user/note/42/edit') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_EDIT_NOTE },
        })
      }
    })
    const fallbackLabelPage = useNoteEditorPage()
    fallbackLabelPage.handleLoad({ id: '42' })
    await flushMicrotasks()
    expect(fallbackLabelPage.selectedCourseLabel.value).toBe('操作系统')

    // 课程重试成功后补齐完整课程名
    uniMock.request.mockImplementationOnce((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
      }
    })
    fallbackLabelPage.handleRetryCourses()
    await flushMicrotasks()
    expect(fallbackLabelPage.selectedCourseLabel.value).toBe('操作系统 · 计算机学院')

    // 403/404 业务拒绝切 AppEmptyState
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
        return
      }
      if (options.url === '/api/user/note/42/edit') {
        options.success?.({
          statusCode: 200,
          data: { code: 0, message: '笔记不存在', data: null },
        })
      }
    })
    const notFoundPage = useNoteEditorPage()
    notFoundPage.handleLoad({ id: '42' })
    await flushMicrotasks()
    expect(notFoundPage.editForbiddenOrNotFound.value).toBe('未找到该笔记，可能已被删除')

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/course') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_COURSES },
        })
        return
      }
      if (options.url === '/api/user/note/42/edit') {
        options.success?.({ statusCode: 403, data: { code: 0, message: 'forbidden' } })
      }
    })
    const forbiddenPage = useNoteEditorPage()
    forbiddenPage.handleLoad({ id: '42' })
    await flushMicrotasks()
    expect(forbiddenPage.editForbiddenOrNotFound.value).toBe('只能编辑自己发布的笔记')
  })
})

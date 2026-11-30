import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MINE_NAVIGATE_LOCK_MS, useMinePage } from '@/composables/useMinePage'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { NoteListItem } from '@/types/note'
import type { LoginUser, UserProfile, UserStats } from '@/types/user'
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from '@/utils/auth'
import { resetAuthRedirectLock } from '@/utils/httpTransport'

const emojiUser: LoginUser = {
  token: 'emoji-jwt',
  userId: 8,
  username: 'linus',
  email: 'linus@campus.edu',
  role: 0,
  avatar: null,
  nickname: '🎓林同学',
}

const adminRoleUser: LoginUser = {
  token: 'admin-jwt',
  userId: 1,
  username: 'admin_demo',
  email: 'admin@campus.edu',
  role: 1,
  avatar: null,
  nickname: null,
}

const SAMPLE_NOTES: NoteListItem[] = [
  {
    id: 101,
    title: '栈和队列随手记',
    courseId: 3,
    courseName: '数据结构',
    userId: 8,
    username: 'linus',
    nickname: '🎓林同学',
    viewCount: 40,
    createTime: '2026-11-20 10:00:00',
  },
  {
    id: 102,
    title: '红黑树旋转梳理',
    courseId: 3,
    courseName: '数据结构',
    userId: 8,
    username: 'linus',
    nickname: '🎓林同学',
    viewCount: 60,
    createTime: '2026-11-21 10:00:00',
  },
  {
    id: 103,
    title: '进程调度算法对比',
    courseId: 5,
    courseName: '操作系统',
    userId: 8,
    username: 'linus',
    nickname: '🎓林同学',
    viewCount: 148,
    createTime: '2026-11-22 10:00:00',
  },
]

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('useMinePage', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })

  afterEach(() => {
    resetAuthRedirectLock()
    vi.useRealTimers()
  })

  it('makes zero API requests and zero 401 toast when unauthenticated, and hydrates + fetches concurrently once logged in or switched', async () => {
    const scope = effectScope()
    const minePage = scope.run(() => useMinePage())!

    minePage.handleShow()
    await flushMicrotasks()
    expect(minePage.authStore.isLoggedIn).toBe(false)
    expect(minePage.avatarInitial.value).toBe('已')
    expect(uniMock.request).not.toHaveBeenCalled()
    expect(uniMock.showToast).not.toHaveBeenCalled()

    const profileMap: Record<number, UserProfile> = {
      8: {
        userId: 8,
        username: 'linus',
        email: 'linus@campus.edu',
        avatar: null,
        nickname: '🎓林同学',
        bio: '操作系统学习笔记',
        role: 0,
      },
      1: {
        userId: 1,
        username: 'admin_demo',
        email: 'admin@campus.edu',
        avatar: null,
        nickname: null,
        bio: null,
        role: 1,
      },
    }

    uniMock.request.mockImplementation((options) => {
      const uid = minePage.authStore.loginUser?.userId ?? 8
      if (options.url === '/api/user/profile') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: profileMap[uid] },
        })
      } else if (options.url === '/api/user/stats') {
        const stats: UserStats = { totalNotes: 3, totalViews: 248, totalCollections: 99 }
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: stats } })
      } else if (options.url === '/api/user/notes') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: uid === 8 ? SAMPLE_NOTES : [] },
        })
      }
    })

    uniMock.storage.set(AUTH_TOKEN_KEY, emojiUser.token)
    uniMock.storage.set(AUTH_USER_KEY, JSON.stringify(emojiUser))
    minePage.handleShow()
    await flushMicrotasks()

    expect(minePage.authStore.isLoggedIn).toBe(true)
    expect(minePage.studentDisplayName.value).toBe('🎓林同学')
    expect(minePage.avatarInitial.value).toBe('🎓')
    expect(minePage.studentBio.value).toBe('操作系统学习笔记')
    expect(minePage.totalNotesCount.value).toBe(3)
    expect(minePage.totalViewsCount.value).toBe(248)
    expect(minePage.myNotes.value).toHaveLength(3)

    // 切换为 role = 1 管理员账号时，清空旧用户筛选状态并用学生视图展示
    minePage.selectCourse(3)
    await flushMicrotasks()
    uniMock.storage.set(AUTH_TOKEN_KEY, adminRoleUser.token)
    uniMock.storage.set(AUTH_USER_KEY, JSON.stringify(adminRoleUser))
    minePage.handleShow()
    await flushMicrotasks()

    expect(minePage.authStore.isLoggedIn).toBe(true)
    expect(minePage.authStore.loginUser?.role).toBe(1)
    expect(minePage.studentDisplayName.value).toBe('admin_demo')
    expect(minePage.avatarInitial.value).toBe('A')
    expect(minePage.selectedCourseId.value).toBeNull()
    expect(minePage.myNotes.value).toEqual([])

    scope.stop()
  })

  it('tolerates partial failure with Promise.allSettled and supports per-section retry', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser(emojiUser)

    let failNotesOnce = true
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/user/profile') {
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: {
              userId: 8,
              username: 'linus',
              email: 'linus@campus.edu',
              avatar: null,
              nickname: '🎓林同学',
              bio: '简介',
              role: 0,
            },
          },
        })
      } else if (options.url === '/api/user/stats') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: { totalNotes: 3, totalViews: 248 } },
        })
      } else if (options.url === '/api/user/notes') {
        if (failNotesOnce) {
          failNotesOnce = false
          options.fail?.({ errMsg: 'request:fail timeout' })
        } else {
          options.success?.({
            statusCode: 200,
            data: { code: 1, message: 'ok', data: SAMPLE_NOTES },
          })
        }
      }
    })

    const scope = effectScope()
    const minePage = scope.run(() => useMinePage())!
    minePage.handleShow()
    await flushMicrotasks()

    expect(minePage.profile.value?.bio).toBe('简介')
    expect(minePage.totalNotesCount.value).toBe(3)
    expect(minePage.notesError.value).toBe('请求超时，请稍后重试')
    expect(uniMock.showToast).not.toHaveBeenCalled()

    minePage.retryNotes()
    await flushMicrotasks()
    expect(minePage.notesError.value).toBe('')
    expect(minePage.myNotes.value).toHaveLength(3)

    scope.stop()
  })

  it('keeps full coursePickerOptions cached across single-course selection and deletes notes cleanly with notesDirty-only flag', async () => {
    const authStore = useAuthStore()
    const noteFilterStore = useNoteFilterStore()
    authStore.setLoginUser(emojiUser)

    let currentServerNotes = [...SAMPLE_NOTES]
    let failDelete = false

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/user/profile') {
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: {
              userId: 8,
              username: 'linus',
              email: 'linus@campus.edu',
              avatar: null,
              nickname: '🎓林同学',
              bio: '',
              role: 0,
            },
          },
        })
        return
      }
      if (options.url === '/api/user/stats') {
        const totalViews = currentServerNotes.reduce((acc, item) => acc + item.viewCount, 0)
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: { totalNotes: currentServerNotes.length, totalViews },
          },
        })
        return
      }
      if (options.url === '/api/user/notes') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: currentServerNotes },
        })
        return
      }
      if (options.url.startsWith('/api/user/notes?courseId=')) {
        const courseId = Number(options.url.split('=')[1])
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: currentServerNotes.filter((item) => item.courseId === courseId),
          },
        })
        return
      }
      if (options.url.startsWith('/api/user/note/') && options.method === 'DELETE') {
        if (failDelete) {
          options.success?.({
            statusCode: 200,
            data: { code: 0, message: '删除笔记失败', data: null },
          })
          return
        }
        const id = Number(options.url.split('/').pop())
        currentServerNotes = currentServerNotes.filter((item) => item.id !== id)
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: null },
        })
      }
    })

    const scope = effectScope()
    const minePage = scope.run(() => useMinePage())!
    minePage.handleShow()
    await flushMicrotasks()

    expect(minePage.coursePickerOptions.value).toEqual([
      { courseId: null, courseName: '全部课程', count: 3 },
      { courseId: 3, courseName: '数据结构', count: 2 },
      { courseId: 5, courseName: '操作系统', count: 1 },
    ])

    // 切换单课「操作系统 (1)」，全量选项不坍缩
    minePage.selectCourse(5)
    await flushMicrotasks()
    expect(minePage.selectedCourseId.value).toBe(5)
    expect(minePage.myNotes.value).toHaveLength(1)
    expect(minePage.coursePickerOptions.value).toHaveLength(3)

    // 取消删除保留卡片
    uniMock.showModal.mockImplementationOnce((options) => {
      expect(options.confirmColor).toBe('#b53333')
      options.success?.({ confirm: false, cancel: true })
    })
    await expect(minePage.handleDeleteNote(SAMPLE_NOTES[2]!)).resolves.toBe(false)
    expect(minePage.myNotes.value).toHaveLength(1)

    // 删除失败保留卡片并提示
    failDelete = true
    uniMock.showModal.mockImplementationOnce((options) => {
      options.success?.({ confirm: true, cancel: false })
    })
    await expect(minePage.handleDeleteNote(SAMPLE_NOTES[2]!)).resolves.toBe(false)
    expect(minePage.myNotes.value).toHaveLength(1)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '删除笔记失败',
      icon: 'none',
    })

    // 删光当前筛选课程的末篇笔记，列表变空且 picker 保持当前筛选选项，仅标 notesDirty
    failDelete = false
    uniMock.showModal.mockImplementationOnce((options) => {
      options.success?.({ confirm: true, cancel: false })
    })
    await expect(minePage.handleDeleteNote(SAMPLE_NOTES[2]!)).resolves.toBe(true)
    await flushMicrotasks()

    expect(minePage.myNotes.value).toEqual([])
    expect(minePage.totalNotesCount.value).toBe(2)
    expect(minePage.totalViewsCount.value).toBe(100)
    expect(minePage.coursePickerOptions.value.find((o) => o.courseId === null)?.count).toBe(2)
    expect(minePage.coursePickerOptions.value.find((o) => o.courseId === 5)?.count).toBe(0)
    expect(noteFilterStore.notesDirty).toBe(true)
    expect(noteFilterStore.mineDirty).toBe(false)

    // 切换回全部课程后，已清空的课程从选项移除
    minePage.selectCourse(null)
    await flushMicrotasks()
    expect(minePage.myNotes.value).toHaveLength(2)
    expect(minePage.coursePickerOptions.value).toEqual([
      { courseId: null, courseName: '全部课程', count: 2 },
      { courseId: 3, courseName: '数据结构', count: 2 },
    ])

    // 外部标记 mineDirty 后，onShow 自动刷新
    noteFilterStore.markMineDirty()
    const requestCountBefore = uniMock.request.mock.calls.length
    minePage.handleShow()
    await flushMicrotasks()
    expect(uniMock.request.mock.calls.length).toBeGreaterThan(requestCountBefore)
    expect(noteFilterStore.mineDirty).toBe(false)

    scope.stop()
  })

  it('prevents double-tap navigation and handles showModal logout cancel vs confirm', () => {
    const authStore = useAuthStore()
    authStore.setLoginUser(emojiUser)

    const scope = effectScope()
    const minePage = scope.run(() => useMinePage())!

    // 导航未完成前拦截重复点击，超时或 onShow 后释放
    uniMock.navigateTo.mockImplementationOnce(() => {
      // 模拟宿主导航挂起
    })
    expect(minePage.goToProfileEdit()).toBe(true)
    expect(minePage.goToSecurity()).toBe(false)
    expect(minePage.goToStats()).toBe(false)
    expect(minePage.goToLogin()).toBe(false)
    expect(uniMock.navigateTo).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(MINE_NAVIGATE_LOCK_MS)
    expect(minePage.goToRegister()).toBe(true)
    expect(uniMock.navigateTo).toHaveBeenCalledTimes(2)
    expect(uniMock.navigateTo.mock.calls[1]?.[0].url).toBe(
      '/subpackages/auth/register?redirect=%2Fpages%2Fmine%2Findex',
    )

    // 取消退出保留登录态
    uniMock.showModal.mockImplementationOnce((options) => {
      options.success?.({ confirm: false, cancel: true })
    })
    minePage.handleLogout()
    expect(authStore.isLoggedIn).toBe(true)
    expect(uniMock.storage.has(AUTH_TOKEN_KEY)).toBe(true)

    // 确认退出清空 notepia:* 并提示
    uniMock.showModal.mockImplementationOnce((options) => {
      options.success?.({ confirm: true, cancel: false })
    })
    minePage.handleLogout()
    expect(authStore.isLoggedIn).toBe(false)
    expect(uniMock.storage.has(AUTH_TOKEN_KEY)).toBe(false)
    expect(uniMock.storage.has(AUTH_USER_KEY)).toBe(false)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '已退出登录',
      icon: 'none',
    })

    scope.stop()
  })

  it('supports retryProfile/retryStats, clears stale notes on selectCourse failure, skips invalid course/note IDs, and syncs profile snapshot without API calls', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser(emojiUser)

    let failProfileOnce = true
    let failStatsOnce = true
    let failFilteredNotesOnce = true

    const mixedNotes: NoteListItem[] = [
      ...SAMPLE_NOTES,
      {
        id: 104,
        title: '未归类草稿笔记',
        courseId: 0,
        courseName: '',
        userId: 8,
        username: 'linus',
        viewCount: 5,
        createTime: '2026-11-23 10:00:00',
      },
    ]

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/user/profile') {
        if (failProfileOnce) {
          failProfileOnce = false
          options.fail?.({ errMsg: 'request:fail timeout' })
        } else {
          options.success?.({
            statusCode: 200,
            data: {
              code: 1,
              message: 'ok',
              data: {
                userId: 8,
                username: 'linus',
                email: 'linus@campus.edu',
                avatar: null,
                nickname: '🎓林同学',
                bio: '初始简介',
                role: 0,
              },
            },
          })
        }
        return
      }
      if (options.url === '/api/user/stats') {
        if (failStatsOnce) {
          failStatsOnce = false
          options.fail?.({ errMsg: 'request:fail' })
        } else {
          options.success?.({
            statusCode: 200,
            data: { code: 1, message: 'ok', data: { totalNotes: 4, totalViews: 253 } },
          })
        }
        return
      }
      if (options.url === '/api/user/notes') {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: mixedNotes } })
        return
      }
      if (options.url === '/api/user/notes?courseId=5') {
        if (failFilteredNotesOnce) {
          failFilteredNotesOnce = false
          options.fail?.({ errMsg: 'request:fail' })
        } else {
          options.success?.({
            statusCode: 200,
            data: {
              code: 1,
              message: 'ok',
              data: SAMPLE_NOTES.filter((n) => n.courseId === 5),
            },
          })
        }
      }
    })

    const scope = effectScope()
    const minePage = scope.run(() => useMinePage())!
    minePage.handleShow()
    await flushMicrotasks()

    expect(minePage.profileError.value).toBe('请求超时，请稍后重试')
    expect(minePage.statsError.value).toBe('网络异常，请检查连接后重试')
    expect(minePage.cachedTotalNotes.value).toBe(4)
    expect(minePage.coursePickerOptions.value.some((o) => o.courseId === 0)).toBe(false)
    expect(minePage.openNoteDetail(0)).toBe(false)
    expect(minePage.goToEditNote(-1)).toBe(false)
    expect(uniMock.navigateTo).not.toHaveBeenCalled()

    minePage.retryProfile()
    minePage.retryStats()
    await flushMicrotasks()
    expect(minePage.profileError.value).toBe('')
    expect(minePage.profile.value?.bio).toBe('初始简介')
    expect(minePage.statsError.value).toBe('')
    expect(minePage.totalViewsCount.value).toBe(253)

    // selectCourse 切换课程请求失败时立即清空旧列表，不再残留上个课程内容
    minePage.selectCourse(5)
    expect(minePage.myNotes.value).toEqual([])
    expect(minePage.notesInitialized.value).toBe(false)
    await flushMicrotasks()
    expect(minePage.myNotes.value).toEqual([])
    expect(minePage.notesError.value).toBe('网络异常，请检查连接后重试')

    minePage.retryNotes()
    await flushMicrotasks()
    expect(minePage.notesError.value).toBe('')
    expect(minePage.myNotes.value).toHaveLength(1)

    // mineDirty === false 返回个人中心时直接将本地修改同步到 profile 快照且零请求
    const reqBeforeSync = uniMock.request.mock.calls.length
    authStore.setLoginUser({
      ...emojiUser,
      avatar: '/api/files/avatars/u8_fresh.png',
      nickname: '林同学·已更新',
      email: 'updated@campus.edu',
      bio: '新简介',
    })
    minePage.handleShow()
    await flushMicrotasks()
    expect(uniMock.request.mock.calls.length).toBe(reqBeforeSync)
    expect(minePage.studentDisplayName.value).toBe('林同学·已更新')
    expect(minePage.studentEmail.value).toBe('updated@campus.edu')
    expect(minePage.studentBio.value).toBe('新简介')
    expect(minePage.studentAvatarUrl.value).toBe('/api/files/avatars/u8_fresh.png')

    authStore.setLoginUser({
      ...emojiUser,
      avatar: '/images/default-avatar.png',
      nickname: '林同学·已更新',
      email: null,
    })
    minePage.handleShow()
    await flushMicrotasks()
    expect(minePage.studentAvatarUrl.value).toBe('')
    expect(minePage.studentEmail.value).toBe('')

    scope.stop()
  })

  it('backfills token-only sessions without dropping concurrent loads and reloads on same-user 401 re-login', async () => {
    let profileBio = '第一次同步'
    let fail401Once = false

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/user/profile') {
        if (fail401Once) {
          options.success?.({ statusCode: 401, data: { code: 0, message: 'unauthorized' } })
          return
        }
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: {
              userId: 8,
              username: 'linus',
              email: 'linus@campus.edu',
              avatar: null,
              nickname: '🎓林同学',
              bio: profileBio,
              role: 0,
            },
          },
        })
        return
      }
      if (options.url === '/api/user/stats') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: { totalNotes: 3, totalViews: 248 } },
        })
        return
      }
      if (options.url.startsWith('/api/user/notes')) {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_NOTES },
        })
      }
    })

    // 仅存在 token、尚无 user 对象时，loadProfile 回填 loginUser 且不丢弃并发的 stats/notes
    uniMock.storage.set(AUTH_TOKEN_KEY, 'token-only-1')
    const scope = effectScope()
    const minePage = scope.run(() => useMinePage())!
    minePage.handleShow()
    await flushMicrotasks()

    expect(minePage.authStore.loginUser?.userId).toBe(8)
    expect(minePage.totalNotesCount.value).toBe(3)
    expect(minePage.myNotes.value).toHaveLength(3)

    // 同 userId 发生 401 并用新 token 重登后，handleShow 重新加载最新数据
    fail401Once = true
    minePage.retryProfile()
    await flushMicrotasks()
    expect(minePage.authStore.isLoggedIn).toBe(false)

    fail401Once = false
    profileBio = '重登后最新简介'
    minePage.authStore.setLoginUser({ ...emojiUser, token: 'relogin-jwt-2' })
    minePage.handleShow()
    await flushMicrotasks()
    expect(minePage.profile.value?.bio).toBe('重登后最新简介')

    scope.stop()
  })

  it('clears User A profile, stats, notes, and course filter immediately on 401 so User B never sees stale data', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser(emojiUser)

    let mode: 'okA' | 'fail401' | 'failB' = 'okA'
    const requestedNoteUrls: string[] = []

    uniMock.request.mockImplementation((options) => {
      if (mode === 'fail401') {
        options.success?.({
          statusCode: 401,
          data: { code: 0, message: '未登录' },
        })
        return
      }
      if (mode === 'failB') {
        if (options.url.startsWith('/api/user/notes')) {
          requestedNoteUrls.push(options.url)
        }
        options.fail?.({ errMsg: 'request:fail' })
        return
      }
      if (options.url === '/api/user/profile') {
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: {
              userId: 8,
              username: 'linus',
              email: 'linus@campus.edu',
              avatar: null,
              nickname: 'UserA昵称',
              bio: 'UserA简介',
              role: 0,
            },
          },
        })
        return
      }
      if (options.url === '/api/user/stats') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: { totalNotes: 3, totalViews: 248 } },
        })
        return
      }
      if (options.url.startsWith('/api/user/notes')) {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: SAMPLE_NOTES },
        })
      }
    })

    const scope = effectScope()
    const minePage = scope.run(() => useMinePage())!
    minePage.handleShow()
    await flushMicrotasks()

    minePage.selectCourse(3)
    await flushMicrotasks()
    expect(minePage.selectedCourseId.value).toBe(3)
    expect(minePage.profile.value?.nickname).toBe('UserA昵称')
    expect(minePage.myNotes.value).toHaveLength(3)

    // User A 遇到 401 时必须立即清空状态，防止切号 User B 时串数据与串 courseId
    mode = 'fail401'
    minePage.retryProfile()
    await flushMicrotasks()

    expect(authStore.isLoggedIn).toBe(false)
    expect(minePage.profile.value).toBeNull()
    expect(minePage.stats.value).toBeNull()
    expect(minePage.myNotes.value).toEqual([])
    expect(minePage.selectedCourseId.value).toBeNull()

    mode = 'failB'
    authStore.setLoginUser({ ...adminRoleUser, userId: 99, username: 'user_b', token: 'user-b-jwt' })
    minePage.handleShow()
    await flushMicrotasks()

    expect(minePage.profile.value).toBeNull()
    expect(minePage.myNotes.value).toEqual([])
    expect(minePage.selectedCourseId.value).toBeNull()
    expect(requestedNoteUrls).toEqual(['/api/user/notes'])

    scope.stop()
  })
})

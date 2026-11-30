import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { NoteListItem } from '@/types/note'
import type { LoginUser } from '@/types/user'
import { resetAuthRedirectLock } from '@/utils/httpTransport'
import { useCourseStatsPage } from '../composables/useCourseStatsPage'

const sampleUser: LoginUser = {
  token: 'jwt-linxi',
  userId: 9,
  username: 'linxi',
  email: 'linxi@campus.edu',
  role: 0,
  avatar: null,
  nickname: '林溪',
}

const SAMPLE_NOTES: NoteListItem[] = [
  {
    id: 1,
    title: 'A1',
    courseId: 10,
    courseName: '数据结构',
    userId: 9,
    username: 'linxi',
    viewCount: 20,
    createTime: '2026-11-20 10:00:00',
  },
  {
    id: 2,
    title: 'A2',
    courseId: 10,
    courseName: '数据结构',
    userId: 9,
    username: 'linxi',
    viewCount: 30,
    createTime: '2026-11-20 11:00:00',
  },
  {
    id: 3,
    title: 'B1',
    courseId: 20,
    courseName: '操作系统',
    userId: 9,
    username: 'linxi',
    viewCount: 132,
    createTime: '2026-11-21 10:00:00',
  },
]

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('useCourseStatsPage', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    setActivePinia(createPinia())
    uniMock = installUniMock()
  })

  afterEach(() => {
    resetAuthRedirectLock()
  })

  it('guards unauthenticated access with zero requests and shows empty state for zero notes', async () => {
    const authStore = useAuthStore()
    const scope = effectScope()
    const page = scope.run(() => useCourseStatsPage())!

    page.handleLoad()
    expect(page.needsLogin.value).toBe(true)
    expect(uniMock.request).not.toHaveBeenCalled()

    uniMock.request.mockImplementation((options) => {
      expect(options.url).toBe('/api/user/notes')
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: [] } })
    })

    authStore.setLoginUser(sampleUser)
    page.handleShow()
    await flushMicrotasks()

    expect(page.needsLogin.value).toBe(false)
    expect(page.isEmpty.value).toBe(true)
    expect(page.courseStats.value).toEqual([])
    expect(uniMock.request).toHaveBeenCalledTimes(1)

    expect(page.goToCreateNote()).toBe(true)
    expect(uniMock.navigateTo).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/subpackages/note/editor' }),
    )

    scope.stop()
  })

  it('loads notes once, aggregates course summary, handles error retry, and toggles share/views sorting', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser(sampleUser)

    let failOnce = true
    uniMock.request.mockImplementation((options) => {
      expect(options.url).toBe('/api/user/notes')
      if (failOnce) {
        failOnce = false
        options.fail?.({ errMsg: 'request:fail' })
      } else {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: SAMPLE_NOTES } })
      }
    })

    const scope = effectScope()
    const page = scope.run(() => useCourseStatsPage())!
    page.handleLoad()
    await flushMicrotasks()

    expect(page.error.value).toBe('网络异常，请检查连接后重试')
    expect(page.courseStats.value).toEqual([])

    page.handleRetry()
    await flushMicrotasks()

    expect(page.error.value).toBe('')
    expect(page.isEmpty.value).toBe(false)
    expect(page.courseStats.value).toHaveLength(2)
    expect(page.topSharedCourse.value?.courseName).toBe('数据结构')
    expect(page.topSharedCourse.value?.noteCount).toBe(2)
    expect(page.topViewedCourse.value?.courseName).toBe('操作系统')
    expect(page.topViewedCourse.value?.totalViews).toBe(132)

    expect(page.activeMetric.value).toBe('share')
    expect(page.activeSortedStats.value.map((item) => item.courseId)).toEqual([10, 20])

    page.setActiveMetric('views')
    expect(page.activeMetric.value).toBe('views')
    expect(page.activeSortedStats.value.map((item) => item.courseId)).toEqual([20, 10])

    // 未跳转发布页时重复 onShow 不重复请求
    const reqAfterFirstLoad = uniMock.request.mock.calls.length
    page.handleShow()
    await flushMicrotasks()
    expect(uniMock.request.mock.calls.length).toBe(reqAfterFirstLoad)

    // 通过 goToCreateNote() 跳转发布页再返回 stats，onShow 自动刷新
    expect(page.goToCreateNote()).toBe(true)
    page.handleShow()
    await flushMicrotasks()
    expect(uniMock.request.mock.calls.length).toBe(reqAfterFirstLoad + 1)

    // 同账号 401 新 token 重登后重新加载，且切换用户会清空旧指标与数据
    authStore.setLoginUser({ ...sampleUser, token: 'relogin-jwt-2' })
    page.handleShow()
    await flushMicrotasks()
    expect(uniMock.request.mock.calls.length).toBe(reqAfterFirstLoad + 2)

    authStore.setLoginUser({ ...sampleUser, token: 'user-b-jwt', userId: 22, username: 'other' })
    page.handleShow()
    await flushMicrotasks()
    expect(page.activeMetric.value).toBe('share')
    expect(uniMock.request.mock.calls.length).toBe(reqAfterFirstLoad + 3)

    scope.stop()
  })

  it('clears User A stats immediately on 401 so User B cannot see stale data when re-entering', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser(sampleUser)

    let mode: 'okA' | 'fail401' | 'failB' = 'okA'
    uniMock.request.mockImplementation((options) => {
      if (mode === 'fail401') {
        options.success?.({ statusCode: 401, data: { code: 0, message: '未登录' } })
        return
      }
      if (mode === 'failB') {
        options.fail?.({ errMsg: 'request:fail' })
        return
      }
      options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: SAMPLE_NOTES } })
    })

    const scope = effectScope()
    const page = scope.run(() => useCourseStatsPage())!
    page.handleLoad()
    await flushMicrotasks()

    page.setActiveMetric('views')
    expect(page.courseStats.value).toHaveLength(2)

    mode = 'fail401'
    page.handleRetry()
    await flushMicrotasks()

    expect(page.needsLogin.value).toBe(true)
    expect(page.notes.value).toEqual([])
    expect(page.courseStats.value).toEqual([])
    expect(page.activeMetric.value).toBe('share')

    mode = 'failB'
    authStore.setLoginUser({ ...sampleUser, token: 'user-b-jwt', userId: 88, username: 'user_b' })
    page.handleShow()
    await flushMicrotasks()

    expect(page.courseStats.value).toEqual([])
    expect(page.notes.value).toEqual([])

    scope.stop()
  })
})

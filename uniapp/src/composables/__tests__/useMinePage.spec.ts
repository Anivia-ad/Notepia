import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MINE_NAVIGATE_LOCK_MS, useMinePage } from '@/composables/useMinePage'
import { useAuthStore } from '@/stores/auth'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { LoginUser } from '@/types/user'
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from '@/utils/auth'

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

describe('useMinePage', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('hydrates auth state onShow, renders emoji avatarInitial safely without splitting surrogate pairs, and renders role = 1 as student view', () => {
    const scope = effectScope()
    const minePage = scope.run(() => useMinePage())!

    expect(minePage.authStore.isLoggedIn).toBe(false)
    expect(minePage.avatarInitial.value).toBe('已')

    uniMock.storage.set(AUTH_TOKEN_KEY, emojiUser.token)
    uniMock.storage.set(AUTH_USER_KEY, JSON.stringify(emojiUser))
    minePage.handleShow()

    expect(minePage.authStore.isLoggedIn).toBe(true)
    expect(minePage.studentDisplayName.value).toBe('🎓林同学')
    expect(minePage.avatarInitial.value).toBe('🎓')

    uniMock.storage.set(AUTH_TOKEN_KEY, adminRoleUser.token)
    uniMock.storage.set(AUTH_USER_KEY, JSON.stringify(adminRoleUser))
    minePage.handleShow()

    expect(minePage.authStore.isLoggedIn).toBe(true)
    expect(minePage.authStore.loginUser?.role).toBe(1)
    expect(minePage.studentDisplayName.value).toBe('admin_demo')
    expect(minePage.avatarInitial.value).toBe('A')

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
})

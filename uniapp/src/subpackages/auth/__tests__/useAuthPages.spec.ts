import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import {
  POST_TOAST_NAVIGATION_DELAY_MS,
  useLoginPage,
  useRegisterPage,
  useResetPasswordPage,
} from '@/subpackages/auth/composables/useAuthPages'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { LoginUser } from '@/types/user'
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from '@/utils/auth'
import { DEFAULT_AUTH_REDIRECT, REGISTER_PAGE_URL } from '@/utils/authRedirect'

const studentUser: LoginUser = {
  token: 'student-jwt',
  userId: 101,
  username: 'alice',
  email: 'alice@campus.edu',
  role: 0,
  avatar: null,
  nickname: '艾丽丝',
}

describe('useAuthPages orchestration', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
    setActivePinia(createPinia())
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('clears stale pendingRedirect on invalid explicit redirect, preserves it across switchAuthPage, and clears on abandon-unload', () => {
    const authStore = useAuthStore()
    authStore.setPendingRedirect('/pages/notes/index?courseId=5')

    const scope1 = effectScope()
    const loginPage1 = scope1.run(() => useLoginPage())!
    loginPage1.handleLoad({ redirect: encodeURIComponent('https://evil.com') })
    expect(loginPage1.redirectTarget.value).toBe('')
    expect(authStore.pendingRedirect).toBe('')
    scope1.stop()

    // 有效 redirect 在切换认证子页时保留，而在未登录直接离开页面时清除
    const scope2 = effectScope()
    const loginPage2 = scope2.run(() => useLoginPage())!
    loginPage2.handleLoad({ redirect: encodeURIComponent('/subpackages/note/detail?id=9') })
    expect(authStore.pendingRedirect).toBe('/subpackages/note/detail?id=9')
    loginPage2.goToRegister()
    expect(uniMock.redirectTo).toHaveBeenCalledWith(
      expect.objectContaining({
        url: `${REGISTER_PAGE_URL}?redirect=${encodeURIComponent('/subpackages/note/detail?id=9')}`,
      }),
    )
    loginPage2.handleUnload()
    expect(authStore.pendingRedirect).toBe('/subpackages/note/detail?id=9')
    scope2.stop()

    // 放弃认证卸载时清空 pendingRedirect
    const scope3 = effectScope()
    const registerPage = scope3.run(() => useRegisterPage())!
    registerPage.handleLoad()
    expect(registerPage.redirectTarget.value).toBe('/subpackages/note/detail?id=9')
    registerPage.handleUnload()
    expect(authStore.pendingRedirect).toBe('')
    scope3.stop()
  })

  it('guards late login settlement after unload, delays post-toast navigation, and supports handleBackHome escape hatch', async () => {
    const authStore = useAuthStore()

    // 卸载后晚到的登录响应不得写入会话或触发回跳
    let resolveLateLogin: ((res: { statusCode: number; data: unknown }) => void) | undefined
    uniMock.request.mockImplementationOnce((options) => {
      resolveLateLogin = options.success
    })

    const scope1 = effectScope()
    const lateLoginPage = scope1.run(() => useLoginPage())!
    lateLoginPage.handleLoad({ redirect: encodeURIComponent('/pages/mine/index') })
    lateLoginPage.form.username = 'alice'
    lateLoginPage.form.password = 'secret123'
    const latePromise = lateLoginPage.handleLogin()
    lateLoginPage.handleUnload()
    scope1.stop()

    resolveLateLogin?.({
      statusCode: 200,
      data: { code: 1, message: 'ok', data: studentUser },
    })
    await expect(latePromise).resolves.toBe(false)
    expect(authStore.isLoggedIn).toBe(false)
    expect(uniMock.storage.has(AUTH_TOKEN_KEY)).toBe(false)
    expect(uniMock.switchTab).not.toHaveBeenCalled()

    // 正常登录先弹 Toast，延迟 350ms 后再执行安全回跳
    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: studentUser },
      })
    })
    const scope2 = effectScope()
    const loginPage = scope2.run(() => useLoginPage())!
    loginPage.handleLoad({ redirect: encodeURIComponent('/pages/mine/index') })
    loginPage.form.username = 'alice'
    loginPage.form.password = 'secret123'
    await expect(loginPage.handleLogin()).resolves.toBe(true)

    expect(authStore.isLoggedIn).toBe(true)
    expect(uniMock.storage.get(AUTH_TOKEN_KEY)).toBe(studentUser.token)
    expect(uniMock.storage.get(AUTH_USER_KEY)).toContain('alice')
    expect(uniMock.showToast).toHaveBeenCalledWith({ title: '登录成功', icon: 'none' })
    expect(uniMock.switchTab).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(POST_TOAST_NAVIGATION_DELAY_MS)
    expect(uniMock.switchTab).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/pages/mine/index' }),
    )
    scope2.stop()

    // 登录页返回首页兜底入口清除 pendingRedirect 并回到课程广场
    uniMock.switchTab.mockClear()
    const scope3 = effectScope()
    const escapePage = scope3.run(() => useLoginPage())!
    escapePage.handleLoad({ redirect: encodeURIComponent('/subpackages/note/detail?id=3') })
    escapePage.handleBackHome()
    expect(authStore.pendingRedirect).toBe('')
    expect(uniMock.switchTab).toHaveBeenCalledWith(
      expect.objectContaining({ url: DEFAULT_AUTH_REDIRECT }),
    )
    scope3.stop()
  })

  it('keeps username on login failure without duplicate toast, clears stale confirmPassword errors, and handles reset password delayed redirect', async () => {
    // 登录失败保留用户名、展示行内错误、不重复 Toast
    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 0, message: '用户名或密码错误', data: null },
      })
    })
    const loginScope = effectScope()
    const loginPage = loginScope.run(() => useLoginPage())!
    loginPage.form.username = 'alice'
    loginPage.form.password = 'wrongpass'
    await expect(loginPage.handleLogin()).resolves.toBe(false)
    expect(loginPage.form.username).toBe('alice')
    expect(loginPage.submitError.value).toBe('用户名或密码错误')
    expect(uniMock.showToast).toHaveBeenCalledTimes(1)
    loginScope.stop()

    // 注册页修改主密码时清除 confirmPassword 残留校验错误
    const regScope = effectScope()
    const regPage = regScope.run(() => useRegisterPage())!
    regPage.form.password = 'abcdef'
    regPage.form.confirmPassword = '123456'
    regPage.validateConfirmPasswordField()
    expect(regPage.errors.confirmPassword).toBe('两次输入的密码不一致')
    regPage.clearFieldError('password')
    expect(regPage.errors.confirmPassword).toBe('')
    regScope.stop()

    // 重置密码页修改新密码清除 confirmPassword 残留错误，成功后延迟跳转登录页并透传 redirect
    uniMock.showToast.mockClear()
    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: null },
      })
    })
    const resetScope = effectScope()
    const resetPage = resetScope.run(() => useResetPasswordPage())!
    resetPage.handleLoad({ redirect: encodeURIComponent('/pages/notes/index') })
    resetPage.form.email = 'alice@campus.edu'
    resetPage.form.verificationCode = '123456'
    resetPage.form.newPassword = 'newpassword1'
    resetPage.form.confirmPassword = 'mismatch'
    resetPage.validateConfirmPasswordField()
    expect(resetPage.errors.confirmPassword).toBe('两次输入的密码不一致')
    resetPage.clearFieldError('newPassword')
    expect(resetPage.errors.confirmPassword).toBe('')

    resetPage.form.confirmPassword = 'newpassword1'
    await expect(resetPage.handleResetPassword()).resolves.toBe(true)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '密码重置成功，请使用新密码登录',
      icon: 'none',
    })
    expect(uniMock.redirectTo).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(POST_TOAST_NAVIGATION_DELAY_MS)
    expect(uniMock.redirectTo).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/subpackages/auth/login?redirect=%2Fpages%2Fnotes%2Findex',
      }),
    )
    resetScope.stop()
  })
})

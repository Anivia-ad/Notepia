import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import {
  WECHAT_AUTH_CODE_ERROR,
  WECHAT_AUTH_DEFAULT_ERROR,
  WECHAT_AUTH_UNAVAILABLE_ERROR,
  WECHAT_AUTH_VERIFY_ERROR,
} from '@/subpackages/auth/api/miniappAuth'
import {
  POST_TOAST_NAVIGATION_DELAY_MS,
  WECHAT_NEW_USER_TOAST,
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

  it('handles WeChat quick login mutex lock, cancel recovery, sanitized errors, unload guard, and existing user redirect', async () => {
    const authStore = useAuthStore()

    // 1. 用户取消授权静默恢复，不显示红框或 Toast
    uniMock.login.mockImplementationOnce((options) => {
      expect(options.provider).toBe('weixin')
      options.fail?.({ errMsg: 'login:fail auth deny' })
    })
    const scope1 = effectScope()
    const page1 = scope1.run(() => useLoginPage())!
    page1.handleLoad({ redirect: encodeURIComponent('/pages/mine/index') })
    page1.submitError.value = '旧密码错误'
    await expect(page1.handleWechatLogin()).resolves.toBe(false)
    expect(page1.submitError.value).toBe('')
    expect(page1.wechatError.value).toBe('')
    expect(uniMock.showToast).not.toHaveBeenCalled()
    expect(uniMock.request).not.toHaveBeenCalled()

    // 2. uni.login 缺失有效 code 给出脱敏提示，编辑账号字段时互斥清空 wechatError
    uniMock.login.mockImplementationOnce((options) => {
      options.success?.({ code: '   ' })
    })
    await expect(page1.handleWechatLogin()).resolves.toBe(false)
    expect(page1.wechatError.value).toBe(WECHAT_AUTH_CODE_ERROR)
    page1.clearFieldError('username')
    expect(page1.wechatError.value).toBe('')

    // 3. 技术关键字脱敏过滤（errcode / AppSecret / openid / code2Session）
    uniMock.login.mockImplementationOnce((options) => {
      options.success?.({ code: 'valid-code-1' })
    })
    uniMock.request.mockImplementationOnce((options) => {
      expect(options.url).toBe('/api/oauth/miniapp/login')
      expect(options.data).toEqual({ code: 'valid-code-1' })
      options.success?.({
        statusCode: 200,
        data: { code: 0, message: 'jscode2session errcode 40029 invalid openid', data: null },
      })
    })
    await expect(page1.handleWechatLogin()).resolves.toBe(false)
    expect(page1.wechatError.value).toBe(WECHAT_AUTH_VERIFY_ERROR)

    uniMock.login.mockImplementationOnce((options) => {
      options.success?.({ code: 'valid-code-2' })
    })
    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 500,
        data: { code: 0, message: '小程序 AppSecret 未配置', data: null },
      })
    })
    await expect(page1.handleWechatLogin()).resolves.toBe(false)
    expect(page1.wechatError.value).toBe(WECHAT_AUTH_UNAVAILABLE_ERROR)

    uniMock.login.mockImplementationOnce((options) => {
      options.success?.({ code: 'valid-code-3' })
    })
    uniMock.request.mockImplementationOnce((options) => {
      options.fail?.({ errMsg: 'request:fail timeout 10000ms' })
    })
    await expect(page1.handleWechatLogin()).resolves.toBe(false)
    expect(page1.wechatError.value).toBe(WECHAT_AUTH_DEFAULT_ERROR)

    // 4. 在途互斥锁定与卸载后迟到回调保护
    let resolvePendingMiniapp: ((res: { statusCode: number; data: unknown }) => void) | undefined
    uniMock.login.mockImplementationOnce((options) => {
      options.success?.({ code: 'valid-code-4' })
    })
    uniMock.request.mockImplementationOnce((options) => {
      resolvePendingMiniapp = options.success
    })

    const inflightPromise = page1.handleWechatLogin()
    await Promise.resolve()
    expect(page1.wechatLoading.value).toBe(true)
    expect(page1.isSubmitting.value).toBe(true)
    page1.form.username = 'alice'
    page1.form.password = 'secret123'
    await expect(page1.handleLogin()).resolves.toBe(false)
    page1.goToRegister()
    expect(uniMock.redirectTo).not.toHaveBeenCalled()

    page1.handleUnload()
    resolvePendingMiniapp?.({
      statusCode: 200,
      data: { code: 1, message: 'ok', data: { ...studentUser, isNewUser: false } },
    })
    await expect(inflightPromise).resolves.toBe(false)
    expect(authStore.isLoggedIn).toBe(false)
    scope1.stop()

    // 5. 老用户微信登录成功（isNewUser: false）：落盘、Toast 并延迟 350ms 安全回跳，窗口期防二次提交
    uniMock.showToast.mockClear()
    uniMock.switchTab.mockClear()
    uniMock.login.mockImplementationOnce((options) => {
      options.success?.({ code: 'existing-code' })
    })
    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: {
          code: 1,
          message: 'ok',
          data: { ...studentUser, isNewUser: false },
        },
      })
    })
    const scope2 = effectScope()
    const page2 = scope2.run(() => useLoginPage())!
    page2.handleLoad({ redirect: encodeURIComponent('/pages/mine/index') })
    await expect(page2.handleWechatLogin()).resolves.toBe(true)

    expect(authStore.isLoggedIn).toBe(true)
    expect(page2.wechatProfileSetupVisible.value).toBe(false)
    expect(page2.isSubmitting.value).toBe(true)
    await expect(page2.handleWechatLogin()).resolves.toBe(false)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '微信登录成功',
      icon: 'none',
      duration: 1500,
    })
    expect(uniMock.switchTab).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(POST_TOAST_NAVIGATION_DELAY_MS)
    expect(uniMock.switchTab).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/pages/mine/index' }),
    )
    scope2.stop()
  })

  it('switches inline to WechatProfileSetupCard on isNewUser === true, handles skip, and handles avatar + nickname sync retries', async () => {
    const authStore = useAuthStore()
    const noteFilterStore = useNoteFilterStore()

    const newWechatUser: LoginUser = {
      token: 'miniapp-jwt-new',
      userId: 202,
      username: 'wxma_8899',
      email: null,
      role: 0,
      avatar: '/images/default-avatar.png',
      nickname: '微信用户',
      isNewUser: true,
    }

    // 分支 A：新用户跳过设置，温和提示后 350ms 安全回跳
    uniMock.login.mockImplementationOnce((options) => {
      options.success?.({ code: 'new-code-skip' })
    })
    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: newWechatUser },
      })
    })

    const scope1 = effectScope()
    const page1 = scope1.run(() => useLoginPage())!
    page1.handleLoad({ redirect: encodeURIComponent('/pages/notes/index') })
    await expect(page1.handleWechatLogin()).resolves.toBe(true)

    expect(authStore.isLoggedIn).toBe(true)
    expect(page1.wechatProfileSetupVisible.value).toBe(true)
    expect(page1.wechatSetupNickname.value).toBe('')
    expect(uniMock.switchTab).not.toHaveBeenCalled()

    page1.handleSkipWechatProfileSetup()
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: WECHAT_NEW_USER_TOAST,
      icon: 'none',
      duration: 2200,
    })
    await vi.advanceTimersByTimeAsync(POST_TOAST_NAVIGATION_DELAY_MS)
    expect(uniMock.switchTab).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/pages/notes/index' }),
    )
    scope1.stop()

    // 分支 B：新用户选择头像与昵称，头像上传成功但昵称暂失败时不再重复上传头像，重试成功同步并跳转
    authStore.clearLoginUser()
    noteFilterStore.reset()
    uniMock.showToast.mockClear()
    uniMock.switchTab.mockClear()

    uniMock.login.mockImplementationOnce((options) => {
      options.success?.({ code: 'new-code-save' })
    })
    let failProfileUpdateOnce = true
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/oauth/miniapp/login') {
        options.success?.({
          statusCode: 200,
          data: { code: 1, message: 'ok', data: newWechatUser },
        })
        return
      }
      if (options.url === '/api/user/profile' && options.method === 'PUT') {
        if (failProfileUpdateOnce) {
          failProfileUpdateOnce = false
          options.success?.({
            statusCode: 200,
            data: { code: 0, message: '内容包含敏感词', data: null },
          })
          return
        }
        expect(options.data).toEqual({ nickname: '微信林溪' })
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
      }
    })
    uniMock.uploadFile.mockImplementationOnce((options) => {
      expect(options.url).toBe('/api/user/avatar')
      expect(options.filePath).toBe('wxfile://wechat_avatar.png')
      options.success?.({
        statusCode: 200,
        data: JSON.stringify({
          code: 1,
          message: 'success',
          data: { avatar: '/api/files/avatars/u202_wx.png' },
        }),
      })
    })

    const scope2 = effectScope()
    const page2 = scope2.run(() => useLoginPage())!
    page2.handleLoad({ redirect: encodeURIComponent('/pages/mine/index') })
    await expect(page2.handleWechatLogin()).resolves.toBe(true)

    page2.selectWechatSetupAvatar('wxfile://wechat_avatar.png')
    page2.updateWechatSetupNickname('昵'.repeat(51))
    expect(page2.isWechatSetupNicknameOverLimit.value).toBe(true)
    await expect(page2.handleSubmitWechatProfileSetup()).resolves.toBe(false)
    expect(page2.wechatSetupError.value).toBe('昵称长度不能超过 50 个字符')

    page2.handleWechatNicknameReview(false)
    await expect(page2.handleSubmitWechatProfileSetup()).resolves.toBe(false)
    expect(page2.wechatSetupError.value).toBe('该微信昵称暂未通过安全校验，请修改后重试')

    page2.updateWechatSetupNickname('  微信林溪  ')
    await expect(page2.handleSubmitWechatProfileSetup()).resolves.toBe(false)
    expect(uniMock.uploadFile).toHaveBeenCalledTimes(1)
    expect(authStore.loginUser?.avatar).toBe('/api/files/avatars/u202_wx.png')
    expect(page2.hasSelectedWechatSetupAvatar.value).toBe(false)
    expect(page2.wechatSetupError.value).toBe('内容包含敏感词')

    // 重试保存：仅提交昵称，不重复上传头像
    await expect(page2.handleSubmitWechatProfileSetup()).resolves.toBe(true)
    expect(uniMock.uploadFile).toHaveBeenCalledTimes(1)
    expect(authStore.loginUser?.nickname).toBe('微信林溪')
    expect(uniMock.storage.get(AUTH_USER_KEY)).toContain('/api/files/avatars/u202_wx.png')
    expect(noteFilterStore.notesDirty).toBe(true)
    expect(noteFilterStore.mineDirty).toBe(true)

    await vi.advanceTimersByTimeAsync(POST_TOAST_NAVIGATION_DELAY_MS)
    expect(uniMock.switchTab).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/pages/mine/index' }),
    )
    scope2.stop()
  })
})

import { effectScope } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import { installUniMock, type UniMockController } from '@/test/uniMock'
import type { LoginUser } from '@/types/user'
import { AUTH_TOKEN_KEY, AUTH_USER_KEY } from '@/utils/auth'
import { resetAuthRedirectLock } from '@/utils/httpTransport'
import { useSecurityPage } from '../composables/useSecurityPage'

const sampleUser: LoginUser = {
  token: 'jwt-chenyuan',
  userId: 15,
  username: 'chenyuan',
  email: 'old@campus.edu',
  role: 0,
  avatar: null,
  nickname: '陈远',
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe('useSecurityPage', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    setActivePinia(createPinia())
    uniMock = installUniMock()
    vi.useFakeTimers()
  })

  afterEach(() => {
    resetAuthRedirectLock()
    vi.useRealTimers()
  })

  it('guards unauthenticated access with zero requests and initializes onShow after login', async () => {
    const authStore = useAuthStore()
    const scope = effectScope()
    const page = scope.run(() => useSecurityPage())!

    page.handleLoad()
    expect(page.needsLogin.value).toBe(true)
    expect(uniMock.request).not.toHaveBeenCalled()

    page.handleRequestLogin()
    expect(authStore.pendingRedirect).toBe('/subpackages/user/security')

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/user/profile') {
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: {
              userId: 15,
              username: 'chenyuan',
              email: 'old@campus.edu',
              avatar: null,
              nickname: '陈远',
              bio: '',
              role: 0,
            },
          },
        })
      }
    })

    authStore.setLoginUser(sampleUser)
    page.handleShow()
    await flushMicrotasks()

    expect(page.needsLogin.value).toBe(false)
    expect(page.currentEmail.value).toBe('old@campus.edu')

    scope.stop()
  })

  it('runs independent dual 60s countdowns, blocks same-email change, syncs new email without logout, and clears session + redirects on password change', async () => {
    const authStore = useAuthStore()
    authStore.setLoginUser(sampleUser)

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/user/profile' && options.method === 'GET') {
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: {
              userId: 15,
              username: 'chenyuan',
              email: 'old@campus.edu',
              avatar: null,
              nickname: '陈远',
              bio: '',
              role: 0,
            },
          },
        })
        return
      }
      if (options.url === '/api/user/verification/send-code') {
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
        return
      }
      if (options.url === '/api/user/email' && options.method === 'PUT') {
        expect(options.data).toEqual({
          newEmail: 'personal@example.com',
          verificationCode: '654321',
        })
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
        return
      }
      if (options.url === '/api/user/profile' && options.method === 'PUT') {
        expect(options.data).toEqual({
          oldPassword: 'oldPassword1',
          newPassword: 'newPassword2',
          verificationCode: '123456',
        })
        expect(options.data).not.toHaveProperty('email')
        options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
      }
    })

    const scope = effectScope()
    const page = scope.run(() => useSecurityPage())!
    page.handleLoad()
    await flushMicrotasks()

    // 换绑与当前相同的邮箱被拦截
    page.updateEmailField('newEmail', 'OLD@campus.edu')
    await expect(page.handleSendEmailCode()).resolves.toBe(false)
    expect(page.emailErrors.newEmail).toBe('新邮箱不能与当前绑定邮箱相同')

    // 两张卡片发送验证码各自独立 60s 倒计时
    await expect(page.handleSendPasswordCode()).resolves.toBe(true)
    expect(page.passwordIsCountingDown.value).toBe(true)
    expect(page.passwordSendButtonText.value).toBe('60s 后重发')
    expect(page.emailIsCountingDown.value).toBe(false)

    await vi.advanceTimersByTimeAsync(3000)
    page.updateEmailField('newEmail', 'personal@example.com')
    await expect(page.handleSendEmailCode()).resolves.toBe(true)
    expect(page.emailIsCountingDown.value).toBe(true)
    expect(page.passwordCountdown.value).toBe(57)

    // 提交换绑邮箱：实时同步 authStore、notepia:user 与摘要，保留会话
    page.updateEmailField('verificationCode', '654321')
    await expect(page.handleEmailSubmit()).resolves.toBe(true)
    expect(page.currentEmail.value).toBe('personal@example.com')
    expect(authStore.loginUser?.email).toBe('personal@example.com')
    expect(uniMock.storage.get(AUTH_USER_KEY)).toContain('personal@example.com')
    expect(authStore.isLoggedIn).toBe(true)
    expect(page.emailIsCountingDown.value).toBe(false)

    // 提交修改密码：禁传 email、清态、redirectTo 登录页
    page.updatePasswordField('oldPassword', 'oldPassword1')
    page.updatePasswordField('newPassword', 'newPassword2')
    page.updatePasswordField('confirmPassword', 'newPassword2')
    page.updatePasswordField('verificationCode', '123456')
    await expect(page.handlePasswordSubmit()).resolves.toBe(true)

    expect(authStore.isLoggedIn).toBe(false)
    expect(uniMock.storage.has(AUTH_TOKEN_KEY)).toBe(false)
    expect(uniMock.redirectTo).toHaveBeenCalledWith(
      expect.objectContaining({
        url: '/subpackages/auth/login?redirect=%2Fpages%2Fmine%2Findex',
      }),
    )

    page.handleUnload()
    expect(vi.getTimerCount()).toBe(0)
    scope.stop()
  })

  it('implements 3-stage account deletion state machine with JSON body DELETE and full draft cleanup', async () => {
    const authStore = useAuthStore()
    const noteFilterStore = useNoteFilterStore()
    authStore.setLoginUser(sampleUser)
    uniMock.storage.set('notepia:draft:note:create:15', '{"title":"saved"}')
    uniMock.storage.set('notepia:draft:note:create:guest', '{"title":"guest"}')

    let failWrongPassword = true
    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/user/profile' && options.method === 'GET') {
        options.success?.({
          statusCode: 200,
          data: {
            code: 1,
            message: 'ok',
            data: {
              userId: 15,
              username: 'chenyuan',
              email: 'old@campus.edu',
              avatar: null,
              nickname: '陈远',
              bio: '',
              role: 0,
            },
          },
        })
        return
      }
      if (options.url === '/api/user/account' && options.method === 'DELETE') {
        expect(options.url).toBe('/api/user/account')
        expect(options.data).toEqual({ password: failWrongPassword ? 'wrongPass' : 'rightPass' })
        if (failWrongPassword) {
          options.success?.({ statusCode: 200, data: { code: 0, message: '密码错误', data: null } })
        } else {
          options.success?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
        }
      }
    })

    const scope = effectScope()
    const page = scope.run(() => useSecurityPage())!
    page.handleLoad()
    await flushMicrotasks()

    expect(page.deleteExpanded.value).toBe(false)

    // 展开后输入并取消会清空旧密码
    page.openDeletePanel()
    expect(page.deleteExpanded.value).toBe(true)
    page.updateDeletePassword('stalePass')
    page.cancelDeletePanel()
    expect(page.deleteExpanded.value).toBe(false)
    expect(page.deletePassword.value).toBe('')

    // 再次展开为空密码，拦截空密不弹 showModal
    page.openDeletePanel()
    expect(page.deletePassword.value).toBe('')
    await expect(page.handleConfirmDelete()).resolves.toBe(false)
    expect(page.deleteError.value).toBe('请输入当前密码以确认注销')
    expect(uniMock.showModal).not.toHaveBeenCalled()

    // 输入错密后点击弹窗取消：不删草稿，保留展开
    page.updateDeletePassword('wrongPass')
    uniMock.showModal.mockImplementationOnce((options) => {
      expect(options.confirmColor).toBe('#b53333')
      options.success?.({ confirm: false, cancel: true })
    })
    await expect(page.handleConfirmDelete()).resolves.toBe(false)
    expect(uniMock.storage.has('notepia:draft:note:create:15')).toBe(true)

    // 确认错密：后端拒绝后保持展开并保留草稿
    uniMock.showModal.mockImplementationOnce((options) => {
      options.success?.({ confirm: true, cancel: false })
    })
    await expect(page.handleConfirmDelete()).resolves.toBe(false)
    expect(page.deleteExpanded.value).toBe(true)
    expect(page.deleteError.value).toBe('密码错误')
    expect(uniMock.storage.has('notepia:draft:note:create:15')).toBe(true)

    // 正确密码确认：清态、清全部草稿、重置筛选、标脏并 reLaunch 回首页
    noteFilterStore.setSelectedCourseId(5, '操作系统')
    failWrongPassword = false
    page.updateDeletePassword('rightPass')
    uniMock.showModal.mockImplementationOnce((options) => {
      options.success?.({ confirm: true, cancel: false })
    })
    await expect(page.handleConfirmDelete()).resolves.toBe(true)

    expect(authStore.isLoggedIn).toBe(false)
    expect(uniMock.storage.has(AUTH_TOKEN_KEY)).toBe(false)
    expect(uniMock.storage.has(AUTH_USER_KEY)).toBe(false)
    expect(uniMock.storage.has('notepia:draft:note:create:15')).toBe(false)
    expect(uniMock.storage.has('notepia:draft:note:create:guest')).toBe(false)
    expect(noteFilterStore.selectedCourseId).toBeNull()
    expect(noteFilterStore.selectedCourseName).toBeNull()
    expect(noteFilterStore.notesDirty).toBe(true)
    expect(uniMock.reLaunch).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/pages/courses/index' }),
    )

    scope.stop()
  })

  it('validates password/email forms, keeps state on silentError failures, blocks concurrent security mutations, and reloads after 401 re-login', async () => {
    const authStore = useAuthStore()
    uniMock.storage.set(AUTH_TOKEN_KEY, 'token-only-sec')

    let failProfileOnce = true
    let resolvePendingPwd: ((res: { statusCode: number; data: unknown }) => void) | undefined

    uniMock.request.mockImplementation((options) => {
      if (options.url === '/api/user/profile' && options.method === 'GET') {
        if (failProfileOnce) {
          failProfileOnce = false
          options.fail?.({ errMsg: 'request:fail' })
        } else {
          options.success?.({
            statusCode: 200,
            data: {
              code: 1,
              message: 'ok',
              data: {
                userId: 15,
                username: 'chenyuan',
                email: null,
                avatar: null,
                nickname: '陈远',
                bio: '',
                role: 0,
              },
            },
          })
        }
        return
      }
      if (options.url === '/api/user/profile' && options.method === 'PUT') {
        resolvePendingPwd = options.success
        return
      }
      if (options.url === '/api/user/email' && options.method === 'PUT') {
        options.success?.({ statusCode: 200, data: { code: 0, message: '验证码错误', data: null } })
      }
    })

    const scope = effectScope()
    const page = scope.run(() => useSecurityPage())!
    page.handleLoad()
    await flushMicrotasks()

    expect(page.loadError.value).toBe('网络异常，请检查连接后重试')
    page.handleRetryLoad()
    await flushMicrotasks()

    // token-only 会话加载后回填 loginUser，且 profile.email=null 强制转为 ''
    expect(page.loadError.value).toBe('')
    expect(page.currentEmail.value).toBe('')
    expect(authStore.loginUser?.userId).toBe(15)

    // 密码与换绑邮箱校验失败阻断提交并保留输入
    page.updatePasswordField('oldPassword', '')
    page.updatePasswordField('newPassword', '123')
    page.updatePasswordField('confirmPassword', '124')
    page.updatePasswordField('verificationCode', '12a')
    await expect(page.handlePasswordSubmit()).resolves.toBe(false)
    expect(page.passwordErrors.oldPassword).toBeTruthy()
    expect(page.passwordErrors.newPassword).toBeTruthy()
    expect(page.passwordErrors.confirmPassword).toBeTruthy()
    expect(page.passwordErrors.verificationCode).toBeTruthy()

    page.updateEmailField('newEmail', 'fresh@campus.edu')
    page.updateEmailField('verificationCode', '654321')
    await expect(page.handleEmailSubmit()).resolves.toBe(false)
    expect(page.emailSubmitError.value).toBe('验证码错误')
    expect(page.emailForm.newEmail).toBe('fresh@campus.edu')
    expect(authStore.isLoggedIn).toBe(true)

    // 改密请求进行中时，并发屏蔽发码、换绑、展开注销、确认注销
    page.updatePasswordField('oldPassword', 'oldPassword1')
    page.updatePasswordField('newPassword', 'newPassword2')
    page.updatePasswordField('confirmPassword', 'newPassword2')
    page.updatePasswordField('verificationCode', '123456')

    const pendingPwdPromise = page.handlePasswordSubmit()
    expect(page.passwordSubmitting.value).toBe(true)
    await expect(page.handleSendPasswordCode()).resolves.toBe(false)
    await expect(page.handleSendEmailCode()).resolves.toBe(false)
    await expect(page.handleEmailSubmit()).resolves.toBe(false)
    page.openDeletePanel()
    expect(page.deleteExpanded.value).toBe(false)
    await expect(page.handleConfirmDelete()).resolves.toBe(false)

    // 改密成功但重定向失败时降级置 needsLogin = true
    uniMock.redirectTo.mockImplementationOnce((opt) => {
      opt.fail?.({ errMsg: 'fail' })
    })
    uniMock.reLaunch.mockImplementationOnce((opt) => {
      opt.fail?.({ errMsg: 'fail' })
    })
    resolvePendingPwd?.({ statusCode: 200, data: { code: 1, message: 'ok', data: null } })
    await expect(pendingPwdPromise).resolves.toBe(true)
    expect(page.needsLogin.value).toBe(true)

    // 同账号新 token 重登后，handleShow 刷新页面状态
    authStore.setLoginUser({ ...sampleUser, token: 'relogin-sec-2' })
    page.handleShow()
    await flushMicrotasks()
    expect(page.needsLogin.value).toBe(false)
    expect(page.username.value).toBe('chenyuan')

    scope.stop()
  })

  it('clears User A identity and typed security fields immediately on 401 so User B sees no stale secrets', async () => {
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
      options.success?.({
        statusCode: 200,
        data: {
          code: 1,
          message: 'ok',
          data: {
            userId: 15,
            username: 'chenyuan',
            email: 'old@campus.edu',
            avatar: null,
            nickname: '陈远',
            bio: '',
            role: 0,
          },
        },
      })
    })

    const scope = effectScope()
    const page = scope.run(() => useSecurityPage())!
    page.handleLoad()
    await flushMicrotasks()

    page.updatePasswordField('oldPassword', 'secretOldPwd')
    page.updateEmailField('newEmail', 'userA-new@campus.edu')
    page.openDeletePanel()
    page.updateDeletePassword('secretDeletePwd')

    mode = 'fail401'
    page.handleRetryLoad()
    await flushMicrotasks()

    expect(page.needsLogin.value).toBe(true)
    expect(page.username.value).toBe('')
    expect(page.currentEmail.value).toBe('')
    expect(page.passwordForm.oldPassword).toBe('')
    expect(page.emailForm.newEmail).toBe('')
    expect(page.deletePassword.value).toBe('')
    expect(page.deleteExpanded.value).toBe(false)

    mode = 'failB'
    authStore.setLoginUser({
      ...sampleUser,
      token: 'user-b-jwt',
      userId: 66,
      username: 'user_b',
      email: 'b@campus.edu',
    })
    page.handleShow()
    await flushMicrotasks()

    expect(page.username.value).toBe('user_b')
    expect(page.currentEmail.value).toBe('b@campus.edu')
    expect(page.passwordForm.oldPassword).toBe('')
    expect(page.emailForm.newEmail).toBe('')
    expect(page.deletePassword.value).toBe('')

    scope.stop()
  })
})

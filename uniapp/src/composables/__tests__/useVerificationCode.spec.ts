import { effectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useVerificationCode } from '@/composables/useVerificationCode'
import { installUniMock, type UniMockController } from '@/test/uniMock'

describe('useVerificationCode', () => {
  let uniMock: UniMockController

  beforeEach(() => {
    uniMock = installUniMock()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('validates email before sending and reports inline validation callback without calling API', async () => {
    const onValidationError = vi.fn()
    const scope = effectScope()
    const state = scope.run(() =>
      useVerificationCode({
        purpose: 'REGISTER',
        getEmail: () => 'bad-email',
        onValidationError,
      }),
    )!

    await expect(state.sendCode()).resolves.toBe(false)
    expect(onValidationError).toHaveBeenCalledWith('邮箱格式不正确')
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '邮箱格式不正确',
      icon: 'none',
    })
    expect(uniMock.request).not.toHaveBeenCalled()
    expect(state.countdown.value).toBe(0)

    scope.stop()
  })

  it('sends code with 15s timeout, prevents duplicate clicks, runs 60s countdown, and clears timer on scope dispose', async () => {
    let pendingSuccess: ((res: { statusCode: number; data: unknown }) => void) | undefined
    uniMock.request.mockImplementation((options) => {
      expect(options.url).toBe('/api/verification/send-code')
      expect(options.method).toBe('POST')
      expect(options.timeout).toBe(15000)
      expect(options.data).toEqual({
        purpose: 'REGISTER',
        email: 'student@campus.edu',
      })
      pendingSuccess = options.success
    })

    const scope = effectScope()
    const state = scope.run(() =>
      useVerificationCode({
        purpose: 'REGISTER',
        getEmail: () => '  student@campus.edu  ',
      }),
    )!

    const firstSend = state.sendCode()
    expect(state.sendingCode.value).toBe(true)
    expect(state.sendDisabled.value).toBe(true)

    // 请求进行中再次点击被拦截
    await expect(state.sendCode()).resolves.toBe(false)
    expect(uniMock.request).toHaveBeenCalledTimes(1)

    pendingSuccess?.({
      statusCode: 200,
      data: { code: 1, message: '验证码已发送，请查收邮件', data: null },
    })
    await expect(firstSend).resolves.toBe(true)

    expect(state.sendingCode.value).toBe(false)
    expect(state.codeSent.value).toBe(true)
    expect(state.countdown.value).toBe(60)
    expect(state.buttonText.value).toBe('60秒后重试')
    expect(state.sendDisabled.value).toBe(true)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '验证码已发送，请查收邮件',
      icon: 'none',
    })

    // 倒计时期间再次点击被拦截
    await expect(state.sendCode()).resolves.toBe(false)
    expect(uniMock.request).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(3000)
    expect(state.countdown.value).toBe(57)
    expect(state.buttonText.value).toBe('57秒后重试')

    await vi.advanceTimersByTimeAsync(57000)
    expect(state.countdown.value).toBe(0)
    expect(state.isCountingDown.value).toBe(false)
    expect(state.sendDisabled.value).toBe(false)
    expect(state.buttonText.value).toBe('发送验证码')

    // 验证作用域销毁清理定时器、重置 sendingCode 并拦截卸载后的晚到响应
    let lateSuccess: ((res: { statusCode: number; data: unknown }) => void) | undefined
    uniMock.request.mockImplementationOnce((options) => {
      lateSuccess = options.success
    })
    const secondSend = state.sendCode()
    expect(state.sendingCode.value).toBe(true)
    scope.stop()
    expect(state.sendingCode.value).toBe(false)
    lateSuccess?.({
      statusCode: 200,
      data: { code: 1, message: 'ok', data: null },
    })
    await expect(secondSend).resolves.toBe(false)
    expect(state.countdown.value).toBe(0)
    expect(state.sendingCode.value).toBe(false)
  })

  it('guards non-finite cooldownSeconds without leaking timers and catches up countdown using wall-clock timestamp', async () => {
    uniMock.request.mockImplementation((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: null },
      })
    })

    const nanScope = effectScope()
    const nanState = nanScope.run(() =>
      useVerificationCode({
        purpose: 'REGISTER',
        getEmail: () => 'nan@campus.edu',
        cooldownSeconds: Number.NaN,
      }),
    )!
    await expect(nanState.sendCode()).resolves.toBe(true)
    expect(nanState.countdown.value).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
    nanScope.stop()

    const infScope = effectScope()
    const infState = infScope.run(() =>
      useVerificationCode({
        purpose: 'REGISTER',
        getEmail: () => 'inf@campus.edu',
        cooldownSeconds: Number.POSITIVE_INFINITY,
      }),
    )!
    await expect(infState.sendCode()).resolves.toBe(true)
    expect(infState.countdown.value).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
    infScope.stop()

    const scope = effectScope()
    const state = scope.run(() =>
      useVerificationCode({
        purpose: 'REGISTER',
        getEmail: () => 'bg@campus.edu',
      }),
    )!
    await expect(state.sendCode()).resolves.toBe(true)
    expect(state.countdown.value).toBe(60)

    // 模拟切到邮件客户端挂起 25 秒后回到页面，下一次同步立即追平真实剩余时间
    vi.setSystemTime(Date.now() + 25000)
    state.syncCountdown()
    expect(state.countdown.value).toBe(35)

    vi.setSystemTime(Date.now() + 35000)
    await vi.advanceTimersByTimeAsync(1000)
    expect(state.countdown.value).toBe(0)
    expect(state.isCountingDown.value).toBe(false)
    expect(vi.getTimerCount()).toBe(0)

    scope.stop()
  })

  it('does not start countdown when backend returns error and routes authenticated purposes to /user/verification/send-code', async () => {
    uniMock.request.mockImplementationOnce((options) => {
      expect(options.url).toBe('/api/verification/send-code')
      options.success?.({
        statusCode: 200,
        data: { code: 0, message: '该邮箱未注册', data: null },
      })
    })

    const scope = effectScope()
    const resetState = scope.run(() =>
      useVerificationCode({
        purpose: 'PASSWORD_RESET',
        getEmail: () => 'missing@campus.edu',
      }),
    )!

    await expect(resetState.sendCode()).resolves.toBe(false)
    expect(resetState.countdown.value).toBe(0)
    expect(resetState.sendDisabled.value).toBe(false)
    expect(uniMock.showToast).toHaveBeenCalledTimes(1)
    expect(uniMock.showToast).toHaveBeenCalledWith({
      title: '该邮箱未注册',
      icon: 'none',
    })

    uniMock.request.mockImplementationOnce((options) => {
      expect(options.url).toBe('/api/user/verification/send-code')
      expect(options.timeout).toBe(15000)
      expect(options.data).toEqual({ purpose: 'PASSWORD_CHANGE' })
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: null },
      })
    })

    const changePwdState = scope.run(() =>
      useVerificationCode({
        purpose: 'PASSWORD_CHANGE',
      }),
    )!
    await expect(changePwdState.sendCode()).resolves.toBe(true)
    expect(changePwdState.countdown.value).toBe(60)

    scope.stop()
  })

  it('supports validateBeforeSend, custom countdown formatter, and independent dual scopes without blocking each other', async () => {
    const scope = effectScope()
    const currentBoundEmail = 'old@campus.edu'
    let newEmailInput = 'old@campus.edu'
    const onValidationError = vi.fn()
    const onSendSuccess = vi.fn()

    const pwdState = scope.run(() =>
      useVerificationCode({
        purpose: 'PASSWORD_CHANGE',
        getEmail: () => currentBoundEmail,
        formatCountdownText: (seconds) => `${seconds}s 后重发`,
      }),
    )!

    const emailState = scope.run(() =>
      useVerificationCode({
        purpose: 'EMAIL_CHANGE',
        getEmail: () => newEmailInput,
        validateBeforeSend: (email) =>
          email?.toLowerCase() === currentBoundEmail.toLowerCase()
            ? '新邮箱不能与当前绑定邮箱相同'
            : null,
        formatCountdownText: (seconds) => `${seconds}s 后重发`,
        onValidationError,
        onSendSuccess,
      }),
    )!

    await expect(emailState.sendCode()).resolves.toBe(false)
    expect(onValidationError).toHaveBeenCalledWith('新邮箱不能与当前绑定邮箱相同')
    expect(uniMock.request).not.toHaveBeenCalled()

    uniMock.request.mockImplementation((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 1, message: 'ok', data: null },
      })
    })

    await expect(pwdState.sendCode()).resolves.toBe(true)
    expect(pwdState.buttonText.value).toBe('60s 后重发')
    expect(emailState.isCountingDown.value).toBe(false)
    expect(emailState.sendDisabled.value).toBe(false)

    newEmailInput = 'fresh@campus.edu'
    await vi.advanceTimersByTimeAsync(5000)
    expect(pwdState.countdown.value).toBe(55)

    await expect(emailState.sendCode()).resolves.toBe(true)
    expect(onSendSuccess).toHaveBeenCalledTimes(1)
    expect(emailState.countdown.value).toBe(60)
    expect(emailState.buttonText.value).toBe('60s 后重发')
    expect(pwdState.countdown.value).toBe(55)

    scope.stop()
  })

  it('invokes onSendError hook without triggering countdown or onSendSuccess on API/network failure', async () => {
    const onSendError = vi.fn()
    const onSendSuccess = vi.fn()

    uniMock.request.mockImplementationOnce((options) => {
      options.success?.({
        statusCode: 200,
        data: { code: 0, message: '发送频繁，请稍后再试', data: null },
      })
    })

    const scope = effectScope()
    const state = scope.run(() =>
      useVerificationCode({
        purpose: 'EMAIL_CHANGE',
        getEmail: () => 'new@campus.edu',
        onSendSuccess,
        onSendError,
      }),
    )!

    await expect(state.sendCode()).resolves.toBe(false)
    expect(onSendError).toHaveBeenCalledWith('发送频繁，请稍后再试')
    expect(onSendSuccess).not.toHaveBeenCalled()
    expect(state.countdown.value).toBe(0)

    uniMock.request.mockImplementationOnce((options) => {
      options.fail?.({ errMsg: 'request:fail' })
    })
    await expect(state.sendCode()).resolves.toBe(false)
    expect(onSendError).toHaveBeenLastCalledWith('网络异常，请检查连接后重试')
    expect(state.countdown.value).toBe(0)

    scope.stop()
  })
})

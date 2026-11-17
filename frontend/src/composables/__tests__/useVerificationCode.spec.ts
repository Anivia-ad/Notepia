import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent } from 'vue'
import { ElMessage } from 'element-plus'
import { sendVerificationCode } from '@/api/user'
import { useVerificationCode, type UseVerificationCodeOptions } from '../useVerificationCode'

vi.mock('@/api/user', () => ({
  sendVerificationCode: vi.fn(),
}))

vi.mock('element-plus', () => ({
  ElMessage: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

const mockedSendVerificationCode = vi.mocked(sendVerificationCode)
const mockedElMessageSuccess = vi.mocked(ElMessage.success)
const mockedElMessageError = vi.mocked(ElMessage.error)

function mountComposable(options: UseVerificationCodeOptions) {
  let result!: ReturnType<typeof useVerificationCode>
  const container = document.createElement('div')
  document.body.appendChild(container)

  const Host = defineComponent({
    setup() {
      result = useVerificationCode(options)
      return () => null
    },
  })

  const app = createApp(Host)
  app.mount(container)

  return {
    result,
    unmount: () => {
      app.unmount()
      container.remove()
    },
  }
}

function createDeferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('useVerificationCode', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('exposes expected initial state', () => {
    const { result, unmount } = mountComposable({
      purpose: 'REGISTER',
      getEmail: () => 'alice@example.com',
    })

    expect(result.sendingCode.value).toBe(false)
    expect(result.codeSent.value).toBe(false)
    expect(result.countdown.value).toBe(0)
    expect(result.isCountingDown.value).toBe(false)
    expect(result.sendDisabled.value).toBe(false)
    expect(result.buttonText.value).toBe('发送验证码')

    unmount()
  })

  it('validates email before calling API for email-based purposes', async () => {
    let email = '   '
    const { result, unmount } = mountComposable({
      purpose: 'REGISTER',
      getEmail: () => email,
    })

    expect(await result.sendCode()).toBe(false)
    expect(mockedElMessageError).toHaveBeenCalledWith('请输入邮箱')
    expect(mockedSendVerificationCode).not.toHaveBeenCalled()

    vi.clearAllMocks()
    email = 'invalid-email'
    expect(await result.sendCode()).toBe(false)
    expect(mockedElMessageError).toHaveBeenCalledWith('邮箱格式不正确')
    expect(mockedSendVerificationCode).not.toHaveBeenCalled()

    vi.clearAllMocks()
    email = `${'a'.repeat(185)}@test.com`
    expect(await result.sendCode()).toBe(false)
    expect(mockedElMessageError).toHaveBeenCalledWith('邮箱长度不能超过191个字符')
    expect(mockedSendVerificationCode).not.toHaveBeenCalled()

    unmount()
  })

  it('checks bound email before sending for PASSWORD_CHANGE and omits email in API payload', async () => {
    let email = ''
    const { result, unmount } = mountComposable({
      purpose: 'PASSWORD_CHANGE',
      getEmail: () => email,
      missingEmailMessage: '当前账号未绑定邮箱',
    })

    expect(await result.sendCode()).toBe(false)
    expect(mockedElMessageError).toHaveBeenCalledWith('当前账号未绑定邮箱')
    expect(mockedSendVerificationCode).not.toHaveBeenCalled()

    vi.clearAllMocks()
    email = 'alice@example.com'
    mockedSendVerificationCode.mockResolvedValueOnce(undefined)

    expect(await result.sendCode()).toBe(true)
    expect(mockedSendVerificationCode).toHaveBeenCalledTimes(1)
    expect(mockedSendVerificationCode).toHaveBeenCalledWith('PASSWORD_CHANGE')

    unmount()
  })

  it('trims email, sends code, and runs 60-second countdown to completion', async () => {
    mockedSendVerificationCode.mockResolvedValueOnce(undefined)

    const { result, unmount } = mountComposable({
      purpose: 'PASSWORD_RESET',
      getEmail: () => '  alice@example.com  ',
    })

    const sent = await result.sendCode()

    expect(sent).toBe(true)
    expect(mockedSendVerificationCode).toHaveBeenCalledWith('PASSWORD_RESET', 'alice@example.com')
    expect(mockedElMessageSuccess).toHaveBeenCalledWith('验证码已发送，请查收邮件')
    expect(result.codeSent.value).toBe(true)
    expect(result.countdown.value).toBe(60)
    expect(result.isCountingDown.value).toBe(true)
    expect(result.sendDisabled.value).toBe(true)
    expect(result.buttonText.value).toBe('60秒后重试')

    await vi.advanceTimersByTimeAsync(1000)
    expect(result.countdown.value).toBe(59)
    expect(result.buttonText.value).toBe('59秒后重试')

    // 倒计时期间重复触发不会发请求
    expect(await result.sendCode()).toBe(false)
    expect(mockedSendVerificationCode).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(59000)
    expect(result.countdown.value).toBe(0)
    expect(result.isCountingDown.value).toBe(false)
    expect(result.sendDisabled.value).toBe(false)
    expect(result.buttonText.value).toBe('发送验证码')
    // 保留 codeSent=true，与原组件行为一致（提示已发送过验证码）
    expect(result.codeSent.value).toBe(true)

    unmount()
  })

  it('prevents duplicate requests while sending is in flight', async () => {
    const deferred = createDeferred<void>()
    mockedSendVerificationCode.mockReturnValueOnce(deferred.promise)

    const { result, unmount } = mountComposable({
      purpose: 'REGISTER',
      getEmail: () => 'alice@example.com',
    })

    const firstCall = result.sendCode()
    expect(result.sendingCode.value).toBe(true)
    expect(result.sendDisabled.value).toBe(true)

    expect(await result.sendCode()).toBe(false)
    expect(mockedSendVerificationCode).toHaveBeenCalledTimes(1)

    deferred.resolve(undefined)
    expect(await firstCall).toBe(true)
    expect(result.sendingCode.value).toBe(false)

    unmount()
  })

  it('does not start countdown or show duplicate error toast when API fails', async () => {
    mockedSendVerificationCode.mockRejectedValueOnce(new Error('发送频率过快'))

    const { result, unmount } = mountComposable({
      purpose: 'REGISTER',
      getEmail: () => 'alice@example.com',
    })

    expect(await result.sendCode()).toBe(false)
    expect(result.sendingCode.value).toBe(false)
    expect(result.codeSent.value).toBe(false)
    expect(result.countdown.value).toBe(0)
    expect(mockedElMessageError).not.toHaveBeenCalled()
    expect(mockedElMessageSuccess).not.toHaveBeenCalled()

    unmount()
  })

  it('stops active timer and resets state idempotently on reset()', async () => {
    mockedSendVerificationCode.mockResolvedValueOnce(undefined)

    const { result, unmount } = mountComposable({
      purpose: 'REGISTER',
      getEmail: () => 'alice@example.com',
    })

    await result.sendCode()
    expect(result.countdown.value).toBe(60)

    result.reset()
    result.reset()

    expect(result.codeSent.value).toBe(false)
    expect(result.countdown.value).toBe(0)
    expect(result.sendingCode.value).toBe(false)
    expect(result.sendDisabled.value).toBe(false)

    await vi.advanceTimersByTimeAsync(5000)
    expect(result.countdown.value).toBe(0)

    unmount()
  })

  it('ignores stale in-flight resolution and preserves newer send state after reset()', async () => {
    const first = createDeferred<void>()
    const second = createDeferred<void>()
    mockedSendVerificationCode
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)

    const { result, unmount } = mountComposable({
      purpose: 'REGISTER',
      getEmail: () => 'alice@example.com',
    })

    const firstSend = result.sendCode()
    expect(result.sendingCode.value).toBe(true)

    result.reset()
    expect(result.sendingCode.value).toBe(false)
    expect(result.codeSent.value).toBe(false)
    expect(result.countdown.value).toBe(0)

    const secondSend = result.sendCode()
    expect(result.sendingCode.value).toBe(true)

    // 第一次请求晚于 reset 和第二次发起才完成，不应污染状态或提前清掉第二次的 sendingCode
    first.resolve(undefined)
    expect(await firstSend).toBe(false)
    expect(result.sendingCode.value).toBe(true)
    expect(result.codeSent.value).toBe(false)
    expect(result.countdown.value).toBe(0)
    expect(mockedElMessageSuccess).not.toHaveBeenCalled()

    second.resolve(undefined)
    expect(await secondSend).toBe(true)
    expect(result.sendingCode.value).toBe(false)
    expect(result.codeSent.value).toBe(true)
    expect(result.countdown.value).toBe(60)
    expect(mockedElMessageSuccess).toHaveBeenCalledTimes(1)

    unmount()
  })

  it('clears active timer on unmount and ignores late resolution after unmount', async () => {
    const clearIntervalSpy = vi.spyOn(window, 'clearInterval')
    mockedSendVerificationCode.mockResolvedValueOnce(undefined)

    const mounted1 = mountComposable({
      purpose: 'REGISTER',
      getEmail: () => 'alice@example.com',
    })
    await mounted1.result.sendCode()
    mounted1.unmount()

    expect(clearIntervalSpy).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(5000)
    expect(mounted1.result.countdown.value).toBe(60)

    const deferred = createDeferred<void>()
    mockedSendVerificationCode.mockReturnValueOnce(deferred.promise)

    const mounted2 = mountComposable({
      purpose: 'REGISTER',
      getEmail: () => 'alice@example.com',
    })
    const pendingSend = mounted2.result.sendCode()
    mounted2.unmount()

    deferred.resolve(undefined)
    expect(await pendingSend).toBe(false)
    expect(mounted2.result.countdown.value).toBe(0)
  })
})

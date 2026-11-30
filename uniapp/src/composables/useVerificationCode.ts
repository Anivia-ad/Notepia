import { computed, onScopeDispose, ref } from 'vue'
import { sendVerificationCode } from '@/api/user'
import { validateEmailAddress } from '@/utils/validation'

const DEFAULT_COOLDOWN_SECONDS = 60

interface VerificationCodeHooks {
  cooldownSeconds?: number
  validateBeforeSend?: (email?: string) => string | null | undefined
  onValidationError?: (message: string) => void
  onSendSuccess?: () => void
  onSendError?: (message: string) => void
  formatCountdownText?: (seconds: number) => string
}

export type UseVerificationCodeOptions =
  | ({
      purpose: 'PASSWORD_CHANGE'
      getEmail?: () => string | undefined
      missingEmailMessage?: string
    } & VerificationCodeHooks)
  | ({
      purpose: 'REGISTER' | 'PASSWORD_RESET' | 'EMAIL_CHANGE'
      getEmail: () => string | undefined
    } & VerificationCodeHooks)

type ResolvedTarget = { ok: true; email?: string } | { ok: false }

function showToastMessage(title: string): void {
  uni.showToast({
    title,
    icon: 'none',
  })
}

function resolveTargetEmail(options: UseVerificationCodeOptions): ResolvedTarget {
  if (options.purpose === 'PASSWORD_CHANGE') {
    const boundEmail = options.getEmail ? (options.getEmail() ?? '').trim() : undefined
    if (options.getEmail && !boundEmail) {
      const message = options.missingEmailMessage ?? '当前账号未绑定邮箱'
      options.onValidationError?.(message)
      showToastMessage(message)
      return { ok: false }
    }

    const customError = options.validateBeforeSend?.(boundEmail)
    if (customError) {
      options.onValidationError?.(customError)
      showToastMessage(customError)
      return { ok: false }
    }

    return { ok: true }
  }

  const email = (options.getEmail() ?? '').trim()
  const errorMessage = validateEmailAddress(email)
  if (errorMessage) {
    options.onValidationError?.(errorMessage)
    showToastMessage(errorMessage)
    return { ok: false }
  }

  const customError = options.validateBeforeSend?.(email)
  if (customError) {
    options.onValidationError?.(customError)
    showToastMessage(customError)
    return { ok: false }
  }

  return { ok: true, email }
}

/**
 * 封装邮箱验证码发送、60s 冷却倒计时、防连点防竞态及作用域销毁清理逻辑。
 */
export function useVerificationCode(options: UseVerificationCodeOptions) {
  const rawCooldown = options.cooldownSeconds ?? DEFAULT_COOLDOWN_SECONDS
  const cooldownDuration = Number.isFinite(rawCooldown) ? Math.max(0, Math.floor(rawCooldown)) : 0
  const formatCountdownText =
    options.formatCountdownText ?? ((seconds: number) => `${seconds}秒后重试`)

  const sendingCode = ref(false)
  const codeSent = ref(false)
  const countdown = ref(0)

  let timer: ReturnType<typeof setInterval> | undefined
  let expiresAt = 0
  let isDisposed = false
  let requestSeq = 0

  const isCountingDown = computed(() => countdown.value > 0)
  const sendDisabled = computed(() => sendingCode.value || isCountingDown.value)
  const buttonText = computed(() =>
    isCountingDown.value ? formatCountdownText(countdown.value) : '发送验证码',
  )

  function clearTimer(): void {
    if (timer !== undefined) {
      clearInterval(timer)
      timer = undefined
    }
  }

  function syncCountdown(): void {
    if (expiresAt <= 0) {
      countdown.value = 0
      clearTimer()
      return
    }

    const remainingMs = expiresAt - Date.now()
    if (remainingMs <= 0) {
      expiresAt = 0
      countdown.value = 0
      clearTimer()
      return
    }

    countdown.value = Math.ceil(remainingMs / 1000)
  }

  function startCountdown(): void {
    clearTimer()

    if (cooldownDuration <= 0) {
      expiresAt = 0
      countdown.value = 0
      return
    }

    expiresAt = Date.now() + cooldownDuration * 1000
    countdown.value = cooldownDuration
    timer = setInterval(() => {
      syncCountdown()
    }, 1000)
  }

  async function sendCode(): Promise<boolean> {
    if (isDisposed || sendingCode.value || isCountingDown.value) {
      return false
    }

    const target = resolveTargetEmail(options)
    if (!target.ok) {
      return false
    }

    const seq = ++requestSeq
    sendingCode.value = true
    try {
      await (options.purpose === 'PASSWORD_CHANGE'
        ? sendVerificationCode(options.purpose)
        : sendVerificationCode(options.purpose, target.email))

      if (isDisposed || seq !== requestSeq) {
        return false
      }

      showToastMessage('验证码已发送，请查收邮件')
      codeSent.value = true
      startCountdown()
      options.onSendSuccess?.()
      return true
    } catch (error) {
      if (!isDisposed && seq === requestSeq) {
        const message =
          error instanceof Error && error.message.trim().length > 0
            ? error.message
            : '验证码发送失败，请稍后重试'
        options.onSendError?.(message)
      }
      // 错误提示已由 request.ts 统一处理，此处避免重复 Toast
      return false
    } finally {
      if (seq === requestSeq) {
        sendingCode.value = false
      }
    }
  }

  function reset(): void {
    requestSeq += 1
    expiresAt = 0
    clearTimer()
    sendingCode.value = false
    codeSent.value = false
    countdown.value = 0
  }

  onScopeDispose(() => {
    isDisposed = true
    requestSeq += 1
    expiresAt = 0
    clearTimer()
    sendingCode.value = false
  })

  return {
    sendingCode,
    codeSent,
    countdown,
    isCountingDown,
    sendDisabled,
    buttonText,
    sendCode,
    syncCountdown,
    reset,
  }
}

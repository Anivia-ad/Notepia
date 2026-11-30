import { computed, getCurrentScope, onScopeDispose, ref, type ComputedRef, type Ref } from 'vue'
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

interface VerificationCodeContext {
  options: UseVerificationCodeOptions
  cooldownDuration: number
  sendingCode: Ref<boolean>
  codeSent: Ref<boolean>
  countdown: Ref<number>
  isCountingDown: ComputedRef<boolean>
  timer: ReturnType<typeof setInterval> | undefined
  expiresAt: number
  isDisposed: boolean
  requestSeq: number
}

function showToastMessage(title: string): void {
  uni.showToast({
    title,
    icon: 'none',
  })
}

function notifyValidationFailure(options: UseVerificationCodeOptions, message: string): ResolvedTarget {
  options.onValidationError?.(message)
  showToastMessage(message)
  return { ok: false }
}

function resolvePasswordChangeTarget(
  options: Extract<UseVerificationCodeOptions, { purpose: 'PASSWORD_CHANGE' }>,
): ResolvedTarget {
  const boundEmail = options.getEmail ? (options.getEmail() ?? '').trim() : undefined
  if (options.getEmail && !boundEmail) {
    return notifyValidationFailure(options, options.missingEmailMessage ?? '当前账号未绑定邮箱')
  }

  const customError = options.validateBeforeSend?.(boundEmail)
  return customError ? notifyValidationFailure(options, customError) : { ok: true }
}

function resolveEmailTarget(
  options: Exclude<UseVerificationCodeOptions, { purpose: 'PASSWORD_CHANGE' }>,
): ResolvedTarget {
  const email = (options.getEmail() ?? '').trim()
  const errorMessage = validateEmailAddress(email)
  if (errorMessage) {
    return notifyValidationFailure(options, errorMessage)
  }

  const customError = options.validateBeforeSend?.(email)
  return customError ? notifyValidationFailure(options, customError) : { ok: true, email }
}

function resolveTargetEmail(options: UseVerificationCodeOptions): ResolvedTarget {
  return options.purpose === 'PASSWORD_CHANGE'
    ? resolvePasswordChangeTarget(options)
    : resolveEmailTarget(options)
}

function resolveCooldownDuration(rawCooldown?: number): number {
  const candidate = rawCooldown ?? DEFAULT_COOLDOWN_SECONDS
  return Number.isFinite(candidate) ? Math.max(0, Math.floor(candidate)) : 0
}

function clearCountdownTimer(ctx: VerificationCodeContext): void {
  if (ctx.timer !== undefined) {
    clearInterval(ctx.timer)
    ctx.timer = undefined
  }
}

function syncVerificationCountdown(ctx: VerificationCodeContext): void {
  if (ctx.expiresAt <= 0) {
    ctx.countdown.value = 0
    clearCountdownTimer(ctx)
    return
  }

  const remainingMs = ctx.expiresAt - Date.now()
  if (remainingMs <= 0) {
    ctx.expiresAt = 0
    ctx.countdown.value = 0
    clearCountdownTimer(ctx)
    return
  }

  ctx.countdown.value = Math.ceil(remainingMs / 1000)
}

function startVerificationCountdown(ctx: VerificationCodeContext): void {
  clearCountdownTimer(ctx)

  if (ctx.cooldownDuration <= 0) {
    ctx.expiresAt = 0
    ctx.countdown.value = 0
    return
  }

  ctx.expiresAt = Date.now() + ctx.cooldownDuration * 1000
  ctx.countdown.value = ctx.cooldownDuration
  ctx.timer = setInterval(() => syncVerificationCountdown(ctx), 1000)
}

function handleSendCodeFailure(ctx: VerificationCodeContext, seq: number, error: unknown): void {
  if (ctx.isDisposed || seq !== ctx.requestSeq) {
    return
  }
  const fallback = '验证码发送失败，请稍后重试'
  const message =
    error instanceof Error && error.message.trim().length > 0 ? error.message : fallback
  ctx.options.onSendError?.(message)
}

function sendCodeByPurpose(
  options: UseVerificationCodeOptions,
  email?: string,
): Promise<void> {
  return options.purpose === 'PASSWORD_CHANGE'
    ? sendVerificationCode(options.purpose)
    : sendVerificationCode(options.purpose, email)
}

async function executeSendVerificationCode(ctx: VerificationCodeContext): Promise<boolean> {
  if (ctx.isDisposed || ctx.sendingCode.value || ctx.isCountingDown.value) {
    return false
  }

  const target = resolveTargetEmail(ctx.options)
  if (!target.ok) {
    return false
  }

  const seq = ++ctx.requestSeq
  ctx.sendingCode.value = true
  try {
    await sendCodeByPurpose(ctx.options, target.email)
    if (ctx.isDisposed || seq !== ctx.requestSeq) {
      return false
    }
    showToastMessage('验证码已发送，请查收邮件')
    ctx.codeSent.value = true
    startVerificationCountdown(ctx)
    ctx.options.onSendSuccess?.()
    return true
  } catch (error) {
    handleSendCodeFailure(ctx, seq, error)
    // 错误提示已由 request.ts 统一处理，此处避免重复 Toast
    return false
  } finally {
    if (seq === ctx.requestSeq) {
      ctx.sendingCode.value = false
    }
  }
}

function resetVerificationCodeState(ctx: VerificationCodeContext): void {
  ctx.requestSeq += 1
  ctx.expiresAt = 0
  clearCountdownTimer(ctx)
  ctx.sendingCode.value = false
  ctx.codeSent.value = false
  ctx.countdown.value = 0
}

function disposeVerificationCode(ctx: VerificationCodeContext): void {
  ctx.isDisposed = true
  ctx.requestSeq += 1
  ctx.expiresAt = 0
  clearCountdownTimer(ctx)
  ctx.sendingCode.value = false
}

/**
 * 封装邮箱验证码发送、60s 冷却倒计时、防连点防竞态及作用域销毁清理逻辑。
 */
export function useVerificationCode(options: UseVerificationCodeOptions) {
  const formatCountdownText =
    options.formatCountdownText ?? ((seconds: number) => `${seconds}秒后重试`)

  const sendingCode = ref(false)
  const codeSent = ref(false)
  const countdown = ref(0)
  const isCountingDown = computed(() => countdown.value > 0)

  const ctx: VerificationCodeContext = {
    options,
    cooldownDuration: resolveCooldownDuration(options.cooldownSeconds),
    sendingCode,
    codeSent,
    countdown,
    isCountingDown,
    timer: undefined,
    expiresAt: 0,
    isDisposed: false,
    requestSeq: 0,
  }

  const sendDisabled = computed(() => sendingCode.value || isCountingDown.value)
  const buttonText = computed(() =>
    isCountingDown.value ? formatCountdownText(countdown.value) : '发送验证码',
  )

  if (getCurrentScope()) {
    onScopeDispose(() => disposeVerificationCode(ctx))
  }

  return {
    sendingCode,
    codeSent,
    countdown,
    isCountingDown,
    sendDisabled,
    buttonText,
    sendCode: () => executeSendVerificationCode(ctx),
    syncCountdown: () => syncVerificationCountdown(ctx),
    reset: () => resetVerificationCodeState(ctx),
  }
}

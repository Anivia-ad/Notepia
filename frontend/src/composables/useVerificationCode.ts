import { computed, onUnmounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { sendVerificationCode } from '@/api/user'
import { validateEmailAddress } from '@/utils/validation'

const DEFAULT_COOLDOWN_SECONDS = 60

export type UseVerificationCodeOptions =
  | {
      purpose: 'PASSWORD_CHANGE'
      cooldownSeconds?: number
      getEmail?: () => string | undefined
      missingEmailMessage?: string
    }
  | {
      purpose: 'REGISTER' | 'PASSWORD_RESET' | 'EMAIL_CHANGE'
      cooldownSeconds?: number
      getEmail: () => string | undefined
    }

type ResolvedTarget = { ok: true; email?: string } | { ok: false }

function resolveTargetEmail(options: UseVerificationCodeOptions): ResolvedTarget {
  if (options.purpose === 'PASSWORD_CHANGE') {
    if (options.getEmail) {
      const boundEmail = (options.getEmail() ?? '').trim()
      if (!boundEmail) {
        ElMessage.error(options.missingEmailMessage ?? '当前账号未绑定邮箱')
        return { ok: false }
      }
    }
    return { ok: true }
  }

  const email = (options.getEmail() ?? '').trim()
  const errorMessage = validateEmailAddress(email)
  if (errorMessage) {
    ElMessage.error(errorMessage)
    return { ok: false }
  }

  return { ok: true, email }
}

/**
 * 封装邮箱验证码发送、冷却倒计时、防重入控制及组件卸载清理逻辑。
 */
export function useVerificationCode(options: UseVerificationCodeOptions) {
  const cooldownDuration = Math.max(
    0,
    Math.floor(options.cooldownSeconds ?? DEFAULT_COOLDOWN_SECONDS),
  )

  const sendingCode = ref(false)
  const codeSent = ref(false)
  const countdown = ref(0)

  let timer: ReturnType<typeof window.setInterval> | undefined
  let isUnmounted = false
  let requestSeq = 0

  const isCountingDown = computed(() => countdown.value > 0)
  const sendDisabled = computed(() => sendingCode.value || isCountingDown.value)
  const buttonText = computed(() =>
    isCountingDown.value ? `${countdown.value}秒后重试` : '发送验证码',
  )

  function clearTimer() {
    if (timer !== undefined) {
      window.clearInterval(timer)
      timer = undefined
    }
  }

  function startCountdown() {
    clearTimer()

    if (cooldownDuration <= 0) {
      countdown.value = 0
      return
    }

    countdown.value = cooldownDuration
    timer = window.setInterval(() => {
      countdown.value -= 1
      if (countdown.value <= 0) {
        countdown.value = 0
        clearTimer()
      }
    }, 1000)
  }

  async function sendCode(): Promise<boolean> {
    if (isUnmounted || sendingCode.value || isCountingDown.value) {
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

      if (isUnmounted || seq !== requestSeq) {
        return false
      }

      ElMessage.success('验证码已发送，请查收邮件')
      codeSent.value = true
      startCountdown()
      return true
    } catch {
      // 错误提示已由 request.ts 统一处理，此处避免重复弹窗或未捕获异常
      return false
    } finally {
      if (seq === requestSeq) {
        sendingCode.value = false
      }
    }
  }

  function reset() {
    requestSeq += 1
    clearTimer()
    sendingCode.value = false
    codeSent.value = false
    countdown.value = 0
  }

  onUnmounted(() => {
    isUnmounted = true
    clearTimer()
  })

  return {
    sendingCode,
    codeSent,
    countdown,
    isCountingDown,
    sendDisabled,
    buttonText,
    sendCode,
    reset,
  }
}

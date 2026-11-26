import { getCurrentScope, onScopeDispose, reactive, ref } from 'vue'
import { login, register, resetPassword } from '@/api/user'
import { useVerificationCode } from '@/composables/useVerificationCode'
import { useAuthStore } from '@/stores/auth'
import type { LoginRequest, RegisterRequest, ResetPasswordRequest } from '@/types/user'
import {
  DEFAULT_AUTH_REDIRECT,
  LOGIN_PAGE_URL,
  REGISTER_PAGE_URL,
  RESET_PASSWORD_PAGE_URL,
  navigateAfterAuth,
  resolveAuthRedirectOption,
  switchAuthPage,
} from '@/utils/authRedirect'
import {
  validateConfirmPassword,
  validateEmailAddress,
  validateLoginPassword,
  validateLoginUsername,
  validatePassword,
  validateRegisterUsername,
  validateVerificationCode,
} from '@/utils/validation'

export const POST_TOAST_NAVIGATION_DELAY_MS = 350

function switchToHomeTab(): void {
  try {
    uni.switchTab({
      url: DEFAULT_AUTH_REDIRECT,
      fail: () => {
        try {
          uni.reLaunch({ url: DEFAULT_AUTH_REDIRECT })
        } catch {
          // 忽略宿主导航异常
        }
      },
    })
  } catch {
    try {
      uni.reLaunch({ url: DEFAULT_AUTH_REDIRECT })
    } catch {
      // 忽略宿主导航异常
    }
  }
}

function createAuthPageLifecycle() {
  const authStore = useAuthStore()
  const loading = ref(false)
  const redirectTarget = ref('')
  const submitError = ref('')

  let disposed = false
  let preservePendingOnUnload = false
  let navTimer: ReturnType<typeof setTimeout> | undefined

  function clearNavTimer(): void {
    if (navTimer !== undefined) {
      clearTimeout(navTimer)
      navTimer = undefined
    }
  }

  function handleLoad(options?: Record<string, unknown>): void {
    const rawRedirect = typeof options?.redirect === 'string' ? options.redirect.trim() : ''
    if (rawRedirect.length > 0) {
      const optionRedirect = resolveAuthRedirectOption(rawRedirect)
      if (optionRedirect) {
        redirectTarget.value = optionRedirect
        authStore.setPendingRedirect(optionRedirect)
      } else {
        redirectTarget.value = ''
        authStore.clearPendingRedirect()
      }
      return
    }

    if (authStore.pendingRedirect) {
      redirectTarget.value = authStore.setPendingRedirect(authStore.pendingRedirect)
    } else {
      redirectTarget.value = ''
    }
  }

  function schedulePostToastNavigation(action: () => void): void {
    clearNavTimer()
    navTimer = setTimeout(() => {
      navTimer = undefined
      if (disposed) {
        return
      }
      action()
    }, POST_TOAST_NAVIGATION_DELAY_MS)
  }

  function navigateToAuthSibling(pagePath: string): void {
    preservePendingOnUnload = true
    clearNavTimer()
    switchAuthPage(pagePath, redirectTarget.value)
  }

  function handleBackHome(): void {
    preservePendingOnUnload = false
    clearNavTimer()
    authStore.clearPendingRedirect()
    switchToHomeTab()
  }

  function dispose(): void {
    if (disposed) {
      return
    }
    disposed = true
    clearNavTimer()
    loading.value = false
    if (!preservePendingOnUnload) {
      authStore.clearPendingRedirect()
    }
  }

  if (getCurrentScope()) {
    onScopeDispose(dispose)
  }

  return {
    authStore,
    loading,
    redirectTarget,
    submitError,
    isDisposed: () => disposed,
    handleLoad,
    schedulePostToastNavigation,
    navigateToAuthSibling,
    handleBackHome,
    handleUnload: dispose,
  }
}

export function useLoginPage() {
  const lifecycle = createAuthPageLifecycle()

  const form = reactive<LoginRequest>({
    username: '',
    password: '',
  })

  const errors = reactive({
    username: '',
    password: '',
  })

  function clearFieldError(field: 'username' | 'password'): void {
    errors[field] = ''
    lifecycle.submitError.value = ''
  }

  function validateUsernameField(): boolean {
    const message = validateLoginUsername(form.username)
    errors.username = message ?? ''
    return !message
  }

  function validatePasswordField(): boolean {
    const message = validateLoginPassword(form.password)
    errors.password = message ?? ''
    return !message
  }

  async function handleLogin(): Promise<boolean> {
    if (lifecycle.loading.value || lifecycle.isDisposed()) {
      return false
    }

    const usernameValid = validateUsernameField()
    const passwordValid = validatePasswordField()
    if (!usernameValid || !passwordValid) {
      return false
    }

    lifecycle.submitError.value = ''
    lifecycle.loading.value = true
    try {
      const loginUser = await login({
        username: form.username.trim(),
        password: form.password,
      })
      if (lifecycle.isDisposed()) {
        return false
      }
      lifecycle.authStore.setLoginUser(loginUser)
      const finalRedirect =
        lifecycle.redirectTarget.value || lifecycle.authStore.consumePendingRedirect()
      lifecycle.authStore.clearPendingRedirect()
      uni.showToast({
        title: '登录成功',
        icon: 'none',
      })
      lifecycle.schedulePostToastNavigation(() => {
        navigateAfterAuth(finalRedirect)
      })
      return true
    } catch (error) {
      if (!lifecycle.isDisposed()) {
        lifecycle.submitError.value =
          error instanceof Error && error.message.trim().length > 0
            ? error.message
            : '登录失败，请检查账号或密码'
      }
      return false
    } finally {
      if (!lifecycle.isDisposed()) {
        lifecycle.loading.value = false
      }
    }
  }

  function goToRegister(): void {
    lifecycle.navigateToAuthSibling(REGISTER_PAGE_URL)
  }

  function goToResetPassword(): void {
    lifecycle.navigateToAuthSibling(RESET_PASSWORD_PAGE_URL)
  }

  return {
    loading: lifecycle.loading,
    redirectTarget: lifecycle.redirectTarget,
    submitError: lifecycle.submitError,
    form,
    errors,
    handleLoad: lifecycle.handleLoad,
    handleUnload: lifecycle.handleUnload,
    clearFieldError,
    validateUsernameField,
    validatePasswordField,
    handleLogin,
    goToRegister,
    goToResetPassword,
    handleBackHome: lifecycle.handleBackHome,
  }
}

export interface RegisterForm extends RegisterRequest {
  confirmPassword: string
}

export function useRegisterPage() {
  const lifecycle = createAuthPageLifecycle()

  const form = reactive<RegisterForm>({
    username: '',
    email: '',
    password: '',
    verificationCode: '',
    confirmPassword: '',
  })

  const errors = reactive({
    username: '',
    email: '',
    verificationCode: '',
    password: '',
    confirmPassword: '',
  })

  const { sendingCode, sendDisabled, buttonText, sendCode } = useVerificationCode({
    purpose: 'REGISTER',
    getEmail: () => form.email,
    onValidationError: (message) => {
      errors.email = message
    },
  })

  function clearFieldError(
    field: 'username' | 'email' | 'verificationCode' | 'password' | 'confirmPassword',
  ): void {
    errors[field] = ''
    if (field === 'password') {
      errors.confirmPassword = ''
    }
    lifecycle.submitError.value = ''
  }

  function validateUsernameField(): boolean {
    const message = validateRegisterUsername(form.username)
    errors.username = message ?? ''
    return !message
  }

  function validateEmailField(): boolean {
    const message = validateEmailAddress(form.email)
    errors.email = message ?? ''
    return !message
  }

  function validateCodeField(): boolean {
    const message = validateVerificationCode(form.verificationCode)
    errors.verificationCode = message ?? ''
    return !message
  }

  function validatePasswordField(): boolean {
    const message = validatePassword(form.password)
    errors.password = message ?? ''
    if (form.confirmPassword) {
      validateConfirmPasswordField()
    }
    return !message
  }

  function validateConfirmPasswordField(): boolean {
    const message = validateConfirmPassword(form.password, form.confirmPassword)
    errors.confirmPassword = message ?? ''
    return !message
  }

  async function handleRegister(): Promise<boolean> {
    if (lifecycle.loading.value || lifecycle.isDisposed()) {
      return false
    }

    const validList = [
      validateUsernameField(),
      validateEmailField(),
      validateCodeField(),
      validatePasswordField(),
      validateConfirmPasswordField(),
    ]
    if (validList.some((valid) => !valid)) {
      return false
    }

    lifecycle.submitError.value = ''
    lifecycle.loading.value = true
    try {
      const loginUser = await register({
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password,
        verificationCode: form.verificationCode.trim(),
      })
      if (lifecycle.isDisposed()) {
        return false
      }
      lifecycle.authStore.setLoginUser(loginUser)
      const finalRedirect =
        lifecycle.redirectTarget.value || lifecycle.authStore.consumePendingRedirect()
      lifecycle.authStore.clearPendingRedirect()
      uni.showToast({
        title: '注册成功',
        icon: 'none',
      })
      lifecycle.schedulePostToastNavigation(() => {
        navigateAfterAuth(finalRedirect)
      })
      return true
    } catch (error) {
      if (!lifecycle.isDisposed()) {
        lifecycle.submitError.value =
          error instanceof Error && error.message.trim().length > 0
            ? error.message
            : '注册失败，请核对信息后重试'
      }
      return false
    } finally {
      if (!lifecycle.isDisposed()) {
        lifecycle.loading.value = false
      }
    }
  }

  function goToLogin(): void {
    lifecycle.navigateToAuthSibling(LOGIN_PAGE_URL)
  }

  return {
    loading: lifecycle.loading,
    redirectTarget: lifecycle.redirectTarget,
    submitError: lifecycle.submitError,
    form,
    errors,
    sendingCode,
    sendDisabled,
    buttonText,
    handleSendCode: sendCode,
    handleLoad: lifecycle.handleLoad,
    handleUnload: lifecycle.handleUnload,
    clearFieldError,
    validateUsernameField,
    validateEmailField,
    validateCodeField,
    validatePasswordField,
    validateConfirmPasswordField,
    handleRegister,
    goToLogin,
    handleBackHome: lifecycle.handleBackHome,
  }
}

export interface ResetPasswordForm extends ResetPasswordRequest {
  confirmPassword: string
}

export function useResetPasswordPage() {
  const lifecycle = createAuthPageLifecycle()

  const form = reactive<ResetPasswordForm>({
    email: '',
    verificationCode: '',
    newPassword: '',
    confirmPassword: '',
  })

  const errors = reactive({
    email: '',
    verificationCode: '',
    newPassword: '',
    confirmPassword: '',
  })

  const { sendingCode, sendDisabled, buttonText, sendCode } = useVerificationCode({
    purpose: 'PASSWORD_RESET',
    getEmail: () => form.email,
    onValidationError: (message) => {
      errors.email = message
    },
  })

  function clearFieldError(
    field: 'email' | 'verificationCode' | 'newPassword' | 'confirmPassword',
  ): void {
    errors[field] = ''
    if (field === 'newPassword') {
      errors.confirmPassword = ''
    }
    lifecycle.submitError.value = ''
  }

  function validateEmailField(): boolean {
    const message = validateEmailAddress(form.email)
    errors.email = message ?? ''
    return !message
  }

  function validateCodeField(): boolean {
    const message = validateVerificationCode(form.verificationCode)
    errors.verificationCode = message ?? ''
    return !message
  }

  function validateNewPasswordField(): boolean {
    const message = validatePassword(form.newPassword, '请输入新密码')
    errors.newPassword = message ?? ''
    if (form.confirmPassword) {
      validateConfirmPasswordField()
    }
    return !message
  }

  function validateConfirmPasswordField(): boolean {
    const message = validateConfirmPassword(
      form.newPassword,
      form.confirmPassword,
      '请再次输入新密码',
    )
    errors.confirmPassword = message ?? ''
    return !message
  }

  async function handleResetPassword(): Promise<boolean> {
    if (lifecycle.loading.value || lifecycle.isDisposed()) {
      return false
    }

    const validList = [
      validateEmailField(),
      validateCodeField(),
      validateNewPasswordField(),
      validateConfirmPasswordField(),
    ]
    if (validList.some((valid) => !valid)) {
      return false
    }

    lifecycle.submitError.value = ''
    lifecycle.loading.value = true
    try {
      await resetPassword({
        email: form.email.trim(),
        verificationCode: form.verificationCode.trim(),
        newPassword: form.newPassword,
      })
      if (lifecycle.isDisposed()) {
        return false
      }
      uni.showToast({
        title: '密码重置成功，请使用新密码登录',
        icon: 'none',
      })
      lifecycle.schedulePostToastNavigation(() => {
        lifecycle.navigateToAuthSibling(LOGIN_PAGE_URL)
      })
      return true
    } catch (error) {
      if (!lifecycle.isDisposed()) {
        lifecycle.submitError.value =
          error instanceof Error && error.message.trim().length > 0
            ? error.message
            : '密码重置失败，请重试'
      }
      return false
    } finally {
      if (!lifecycle.isDisposed()) {
        lifecycle.loading.value = false
      }
    }
  }

  function goToLogin(): void {
    lifecycle.navigateToAuthSibling(LOGIN_PAGE_URL)
  }

  return {
    loading: lifecycle.loading,
    redirectTarget: lifecycle.redirectTarget,
    submitError: lifecycle.submitError,
    form,
    errors,
    sendingCode,
    sendDisabled,
    buttonText,
    handleSendCode: sendCode,
    handleLoad: lifecycle.handleLoad,
    handleUnload: lifecycle.handleUnload,
    clearFieldError,
    validateEmailField,
    validateCodeField,
    validateNewPasswordField,
    validateConfirmPasswordField,
    handleResetPassword,
    goToLogin,
    handleBackHome: lifecycle.handleBackHome,
  }
}

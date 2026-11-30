import { computed, getCurrentScope, onScopeDispose, reactive, ref } from 'vue'
import { login, register, resetPassword } from '@/api/user'
import { updateUserProfile, uploadUserAvatar } from '@/api/userSettings'
import { useVerificationCode } from '@/composables/useVerificationCode'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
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
import { resolveAvatarUrl } from '@/utils/avatar'
import {
  validateConfirmPassword,
  validateEmailAddress,
  validateLoginPassword,
  validateLoginUsername,
  validatePassword,
  validateRegisterUsername,
  validateVerificationCode,
} from '@/utils/validation'
import {
  miniappWechatLogin,
  requestWechatLoginCode,
  sanitizeWechatAuthError,
  sanitizeWechatProfileSetupError,
} from '../api/miniappAuth'

export const POST_TOAST_NAVIGATION_DELAY_MS = 350
export const WECHAT_SETUP_NICKNAME_MAX_LENGTH = 50
export const WECHAT_NEW_USER_TOAST = '登录成功，可在「我的」完善昵称或绑定邮箱'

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
  const noteFilterStore = useNoteFilterStore()

  const wechatLoading = ref(false)
  const wechatError = ref('')
  const isRedirectingAfterLogin = ref(false)

  const wechatProfileSetupVisible = ref(false)
  const wechatPendingRedirect = ref('')
  const wechatSetupAvatarTempPath = ref('')
  const wechatSetupNickname = ref('')
  const wechatSetupSubmitting = ref(false)
  const wechatSetupError = ref('')
  const wechatNicknameReviewFailed = ref(false)

  const isSubmitting = computed(
    () => lifecycle.loading.value || wechatLoading.value || isRedirectingAfterLogin.value,
  )

  const wechatSetupAvatarPreviewUrl = computed(() => {
    const raw =
      wechatSetupAvatarTempPath.value.trim() || lifecycle.authStore.loginUser?.avatar || ''
    return resolveAvatarUrl(raw)
  })

  const wechatSetupAvatarInitial = computed(() => {
    const source = wechatSetupNickname.value.trim() || lifecycle.authStore.displayName.trim()
    const first = Array.from(source)[0] ?? ''
    return first ? first.toUpperCase() : '微'
  })

  const wechatSetupNicknameLength = computed(() => wechatSetupNickname.value.trim().length)
  const isWechatSetupNicknameOverLimit = computed(
    () => wechatSetupNicknameLength.value > WECHAT_SETUP_NICKNAME_MAX_LENGTH,
  )
  const hasSelectedWechatSetupAvatar = computed(
    () => wechatSetupAvatarTempPath.value.trim().length > 0,
  )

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
    wechatError.value = ''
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
    if (isSubmitting.value || wechatProfileSetupVisible.value || lifecycle.isDisposed()) {
      return false
    }

    wechatError.value = ''
    lifecycle.submitError.value = ''

    const usernameValid = validateUsernameField()
    const passwordValid = validatePasswordField()
    if (!usernameValid || !passwordValid) {
      return false
    }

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
      isRedirectingAfterLogin.value = true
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

  async function handleWechatLogin(): Promise<boolean> {
    if (isSubmitting.value || wechatProfileSetupVisible.value || lifecycle.isDisposed()) {
      return false
    }

    wechatError.value = ''
    lifecycle.submitError.value = ''
    errors.username = ''
    errors.password = ''
    wechatLoading.value = true

    try {
      const codeResult = await requestWechatLoginCode()
      if (lifecycle.isDisposed()) {
        return false
      }

      if (codeResult.status === 'cancelled') {
        return false
      }

      if (codeResult.status === 'error') {
        wechatError.value = sanitizeWechatAuthError(codeResult.message)
        return false
      }

      const loginUser = await miniappWechatLogin(codeResult.code)
      if (lifecycle.isDisposed()) {
        return false
      }

      lifecycle.authStore.setLoginUser(loginUser)
      const finalRedirect =
        lifecycle.redirectTarget.value || lifecycle.authStore.consumePendingRedirect()
      lifecycle.authStore.clearPendingRedirect()

      if (loginUser.isNewUser === true) {
        wechatPendingRedirect.value = finalRedirect
        const existingNickname = loginUser.nickname?.trim() ?? ''
        wechatSetupNickname.value =
          existingNickname && existingNickname !== '微信用户' ? existingNickname : ''
        wechatSetupAvatarTempPath.value = ''
        wechatSetupError.value = ''
        wechatNicknameReviewFailed.value = false
        wechatProfileSetupVisible.value = true
        return true
      }

      isRedirectingAfterLogin.value = true
      uni.showToast({
        title: '微信登录成功',
        icon: 'none',
        duration: 1500,
      })
      lifecycle.schedulePostToastNavigation(() => {
        navigateAfterAuth(finalRedirect)
      })
      return true
    } catch (error) {
      if (!lifecycle.isDisposed()) {
        wechatError.value = sanitizeWechatAuthError(error)
      }
      return false
    } finally {
      if (!lifecycle.isDisposed()) {
        wechatLoading.value = false
      }
    }
  }

  function selectWechatSetupAvatar(filePath: string): void {
    if (wechatSetupSubmitting.value || isRedirectingAfterLogin.value || lifecycle.isDisposed()) {
      return
    }
    const trimmed = typeof filePath === 'string' ? filePath.trim() : ''
    if (!trimmed) {
      return
    }
    wechatSetupAvatarTempPath.value = trimmed
    wechatSetupError.value = ''
  }

  function updateWechatSetupNickname(value: string): void {
    if (wechatSetupSubmitting.value || isRedirectingAfterLogin.value || lifecycle.isDisposed()) {
      return
    }
    wechatSetupNickname.value = value
    wechatNicknameReviewFailed.value = false
    wechatSetupError.value = ''
  }

  function handleWechatNicknameReview(passed: boolean): void {
    wechatNicknameReviewFailed.value = !passed
    if (!passed) {
      wechatSetupError.value = '该微信昵称暂未通过安全校验，请修改后重试'
    } else if (wechatSetupError.value === '该微信昵称暂未通过安全校验，请修改后重试') {
      wechatSetupError.value = ''
    }
  }

  function finishSetupNavigation(toastTitle: string, duration = 1500): void {
    const finalRedirect = wechatPendingRedirect.value
    isRedirectingAfterLogin.value = true
    uni.showToast({
      title: toastTitle,
      icon: 'none',
      duration,
    })
    lifecycle.schedulePostToastNavigation(() => {
      navigateAfterAuth(finalRedirect)
    })
  }

  async function handleSubmitWechatProfileSetup(): Promise<boolean> {
    if (
      !wechatProfileSetupVisible.value ||
      wechatSetupSubmitting.value ||
      isRedirectingAfterLogin.value ||
      lifecycle.isDisposed()
    ) {
      return false
    }

    if (wechatNicknameReviewFailed.value) {
      wechatSetupError.value = '该微信昵称暂未通过安全校验，请修改后重试'
      return false
    }

    const trimmedNickname = wechatSetupNickname.value.trim()
    if (trimmedNickname.length > WECHAT_SETUP_NICKNAME_MAX_LENGTH) {
      wechatSetupError.value = `昵称长度不能超过 ${WECHAT_SETUP_NICKNAME_MAX_LENGTH} 个字符`
      return false
    }

    const avatarTempPath = wechatSetupAvatarTempPath.value.trim()
    const hasAvatar = avatarTempPath.length > 0
    const hasNickname = trimmedNickname.length > 0

    if (!hasAvatar && !hasNickname) {
      finishSetupNavigation(WECHAT_NEW_USER_TOAST, 2200)
      return true
    }

    wechatSetupSubmitting.value = true
    wechatSetupError.value = ''

    try {
      let currentUser = lifecycle.authStore.loginUser

      if (hasAvatar) {
        const uploadResult = await uploadUserAvatar(avatarTempPath, { silentError: true })
        if (lifecycle.isDisposed()) {
          return false
        }
        wechatSetupAvatarTempPath.value = ''
        if (currentUser) {
          currentUser = {
            ...currentUser,
            avatar: uploadResult.avatar,
          }
          lifecycle.authStore.setLoginUser(currentUser)
        }
        noteFilterStore.markNotesDirty()
      }

      if (hasNickname) {
        await updateUserProfile({ nickname: trimmedNickname }, { silentError: true })
        if (lifecycle.isDisposed()) {
          return false
        }
        if (currentUser) {
          currentUser = {
            ...currentUser,
            nickname: trimmedNickname,
          }
          lifecycle.authStore.setLoginUser(currentUser)
        }
        noteFilterStore.markNotesDirty()
      }

      finishSetupNavigation('资料已同步', 1500)
      return true
    } catch (error) {
      if (!lifecycle.isDisposed()) {
        wechatSetupError.value = sanitizeWechatProfileSetupError(error)
      }
      return false
    } finally {
      if (!lifecycle.isDisposed()) {
        wechatSetupSubmitting.value = false
      }
    }
  }

  function handleSkipWechatProfileSetup(): void {
    if (
      !wechatProfileSetupVisible.value ||
      wechatSetupSubmitting.value ||
      isRedirectingAfterLogin.value ||
      lifecycle.isDisposed()
    ) {
      return
    }
    finishSetupNavigation(WECHAT_NEW_USER_TOAST, 2200)
  }

  function goToRegister(): void {
    if (isSubmitting.value || wechatSetupSubmitting.value) {
      return
    }
    lifecycle.navigateToAuthSibling(REGISTER_PAGE_URL)
  }

  function goToResetPassword(): void {
    if (isSubmitting.value || wechatSetupSubmitting.value) {
      return
    }
    lifecycle.navigateToAuthSibling(RESET_PASSWORD_PAGE_URL)
  }

  function handleBackHome(): void {
    if (isSubmitting.value || wechatSetupSubmitting.value) {
      return
    }
    lifecycle.handleBackHome()
  }

  function handleUnload(): void {
    wechatLoading.value = false
    wechatSetupSubmitting.value = false
    isRedirectingAfterLogin.value = false
    lifecycle.handleUnload()
  }

  return {
    loading: lifecycle.loading,
    wechatLoading,
    isSubmitting,
    redirectTarget: lifecycle.redirectTarget,
    submitError: lifecycle.submitError,
    wechatError,
    wechatProfileSetupVisible,
    wechatSetupAvatarPreviewUrl,
    wechatSetupAvatarInitial,
    hasSelectedWechatSetupAvatar,
    wechatSetupNickname,
    wechatSetupNicknameLength,
    isWechatSetupNicknameOverLimit,
    wechatSetupSubmitting,
    wechatSetupError,
    form,
    errors,
    handleLoad: lifecycle.handleLoad,
    handleUnload,
    clearFieldError,
    validateUsernameField,
    validatePasswordField,
    handleLogin,
    handleWechatLogin,
    selectWechatSetupAvatar,
    updateWechatSetupNickname,
    handleWechatNicknameReview,
    handleSubmitWechatProfileSetup,
    handleSkipWechatProfileSetup,
    goToRegister,
    goToResetPassword,
    handleBackHome,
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

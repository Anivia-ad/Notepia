import {
  computed,
  getCurrentScope,
  onScopeDispose,
  reactive,
  ref,
  type ComputedRef,
  type Ref,
} from 'vue'
import { login, register, resetPassword } from '@/api/user'
import { updateUserProfile, uploadUserAvatar } from '@/api/userSettings'
import { useVerificationCode } from '@/composables/useVerificationCode'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import type { LoginRequest, LoginUser, RegisterRequest, ResetPasswordRequest } from '@/types/user'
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
const WECHAT_NICKNAME_REVIEW_ERR = '该微信昵称暂未通过安全校验，请修改后重试'

interface AuthLifecycleState {
  authStore: ReturnType<typeof useAuthStore>
  loading: Ref<boolean>
  redirectTarget: Ref<string>
  submitError: Ref<string>
  disposed: boolean
  preservePendingOnUnload: boolean
  navTimer: ReturnType<typeof setTimeout> | undefined
}

function switchToHomeTab(): void {
  const fallbackRelaunch = () => {
    try {
      uni.reLaunch({ url: DEFAULT_AUTH_REDIRECT })
    } catch {
      // 忽略宿主导航异常
    }
  }
  try {
    uni.switchTab({ url: DEFAULT_AUTH_REDIRECT, fail: fallbackRelaunch })
  } catch {
    fallbackRelaunch()
  }
}

function clearAuthNavTimer(state: AuthLifecycleState): void {
  if (state.navTimer !== undefined) {
    clearTimeout(state.navTimer)
    state.navTimer = undefined
  }
}

function applyAuthLoadRedirect(state: AuthLifecycleState, options?: Record<string, unknown>): void {
  const rawRedirect = typeof options?.redirect === 'string' ? options.redirect.trim() : ''
  if (rawRedirect.length > 0) {
    const optionRedirect = resolveAuthRedirectOption(rawRedirect)
    state.redirectTarget.value = optionRedirect
    if (optionRedirect) {
      state.authStore.setPendingRedirect(optionRedirect)
    } else {
      state.authStore.clearPendingRedirect()
    }
    return
  }

  state.redirectTarget.value = state.authStore.pendingRedirect
    ? state.authStore.setPendingRedirect(state.authStore.pendingRedirect)
    : ''
}

function scheduleAuthPostToastNavigation(state: AuthLifecycleState, action: () => void): void {
  clearAuthNavTimer(state)
  state.navTimer = setTimeout(() => {
    state.navTimer = undefined
    if (!state.disposed) {
      action()
    }
  }, POST_TOAST_NAVIGATION_DELAY_MS)
}

function disposeAuthLifecycle(state: AuthLifecycleState): void {
  if (state.disposed) {
    return
  }
  state.disposed = true
  clearAuthNavTimer(state)
  state.loading.value = false
  if (!state.preservePendingOnUnload) {
    state.authStore.clearPendingRedirect()
  }
}

function createAuthPageLifecycle() {
  const state: AuthLifecycleState = {
    authStore: useAuthStore(),
    loading: ref(false),
    redirectTarget: ref(''),
    submitError: ref(''),
    disposed: false,
    preservePendingOnUnload: false,
    navTimer: undefined,
  }

  if (getCurrentScope()) {
    onScopeDispose(() => disposeAuthLifecycle(state))
  }

  return {
    authStore: state.authStore,
    loading: state.loading,
    redirectTarget: state.redirectTarget,
    submitError: state.submitError,
    isDisposed: () => state.disposed,
    handleLoad: (options?: Record<string, unknown>) => applyAuthLoadRedirect(state, options),
    schedulePostToastNavigation: (action: () => void) =>
      scheduleAuthPostToastNavigation(state, action),
    navigateToAuthSibling: (pagePath: string) => {
      state.preservePendingOnUnload = true
      clearAuthNavTimer(state)
      switchAuthPage(pagePath, state.redirectTarget.value)
    },
    handleBackHome: () => {
      state.preservePendingOnUnload = false
      clearAuthNavTimer(state)
      state.authStore.clearPendingRedirect()
      switchToHomeTab()
    },
    handleUnload: () => disposeAuthLifecycle(state),
  }
}

type AuthPageLifecycle = ReturnType<typeof createAuthPageLifecycle>

interface LoginPageContext {
  lifecycle: AuthPageLifecycle
  noteFilterStore: ReturnType<typeof useNoteFilterStore>
  wechatLoading: Ref<boolean>
  wechatError: Ref<string>
  isRedirectingAfterLogin: Ref<boolean>
  wechatProfileSetupVisible: Ref<boolean>
  wechatPendingRedirect: Ref<string>
  wechatSetupAvatarTempPath: Ref<string>
  wechatSetupNickname: Ref<string>
  wechatSetupSubmitting: Ref<boolean>
  wechatSetupError: Ref<string>
  wechatNicknameReviewFailed: Ref<boolean>
  isSubmitting: ComputedRef<boolean>
  form: LoginRequest
  errors: { username: string; password: string }
  validateUsernameField: () => boolean
  validatePasswordField: () => boolean
}

function resolveAuthErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim().length > 0 ? error.message : fallback
}

function consumeFinalAuthRedirect(lifecycle: AuthPageLifecycle): string {
  const finalRedirect =
    lifecycle.redirectTarget.value || lifecycle.authStore.consumePendingRedirect()
  lifecycle.authStore.clearPendingRedirect()
  return finalRedirect
}

function resolveWechatAvatarPreview(ctx: LoginPageContext): string {
  const raw =
    ctx.wechatSetupAvatarTempPath.value.trim() || ctx.lifecycle.authStore.loginUser?.avatar || ''
  return resolveAvatarUrl(raw)
}

function resolveWechatAvatarInitial(ctx: LoginPageContext): string {
  const source =
    ctx.wechatSetupNickname.value.trim() || ctx.lifecycle.authStore.displayName.trim()
  const first = Array.from(source)[0] ?? ''
  return first ? first.toUpperCase() : '微'
}

async function executePasswordLogin(ctx: LoginPageContext): Promise<boolean> {
  if (ctx.isSubmitting.value || ctx.wechatProfileSetupVisible.value || ctx.lifecycle.isDisposed()) {
    return false
  }

  ctx.wechatError.value = ''
  ctx.lifecycle.submitError.value = ''
  const usernameValid = ctx.validateUsernameField()
  const passwordValid = ctx.validatePasswordField()
  if (!usernameValid || !passwordValid) {
    return false
  }

  ctx.lifecycle.loading.value = true
  try {
    const loginUser = await login({
      username: ctx.form.username.trim(),
      password: ctx.form.password,
    })
    if (ctx.lifecycle.isDisposed()) {
      return false
    }
    ctx.lifecycle.authStore.setLoginUser(loginUser)
    const finalRedirect = consumeFinalAuthRedirect(ctx.lifecycle)
    ctx.isRedirectingAfterLogin.value = true
    uni.showToast({ title: '登录成功', icon: 'none' })
    ctx.lifecycle.schedulePostToastNavigation(() => navigateAfterAuth(finalRedirect))
    return true
  } catch (error) {
    if (!ctx.lifecycle.isDisposed()) {
      ctx.lifecycle.submitError.value = resolveAuthErrorMessage(error, '登录失败，请检查账号或密码')
    }
    return false
  } finally {
    if (!ctx.lifecycle.isDisposed()) {
      ctx.lifecycle.loading.value = false
    }
  }
}

function enterWechatProfileSetup(
  ctx: LoginPageContext,
  loginUser: LoginUser,
  finalRedirect: string,
): void {
  ctx.wechatPendingRedirect.value = finalRedirect
  const existingNickname = loginUser.nickname?.trim() ?? ''
  ctx.wechatSetupNickname.value =
    existingNickname && existingNickname !== '微信用户' ? existingNickname : ''
  ctx.wechatSetupAvatarTempPath.value = ''
  ctx.wechatSetupError.value = ''
  ctx.wechatNicknameReviewFailed.value = false
  ctx.wechatProfileSetupVisible.value = true
}

function finishWechatSetupNavigation(
  ctx: LoginPageContext,
  toastTitle: string,
  duration = 1500,
): void {
  const finalRedirect = ctx.wechatPendingRedirect.value
  ctx.isRedirectingAfterLogin.value = true
  uni.showToast({ title: toastTitle, icon: 'none', duration })
  ctx.lifecycle.schedulePostToastNavigation(() => navigateAfterAuth(finalRedirect))
}

function completeWechatLoginResult(ctx: LoginPageContext, loginUser: LoginUser): boolean {
  ctx.lifecycle.authStore.setLoginUser(loginUser)
  const finalRedirect = consumeFinalAuthRedirect(ctx.lifecycle)
  if (loginUser.isNewUser === true) {
    enterWechatProfileSetup(ctx, loginUser, finalRedirect)
    return true
  }

  ctx.isRedirectingAfterLogin.value = true
  uni.showToast({ title: '微信登录成功', icon: 'none', duration: 1500 })
  ctx.lifecycle.schedulePostToastNavigation(() => navigateAfterAuth(finalRedirect))
  return true
}

function resetErrorsBeforeWechatLogin(ctx: LoginPageContext): void {
  ctx.wechatError.value = ''
  ctx.lifecycle.submitError.value = ''
  ctx.errors.username = ''
  ctx.errors.password = ''
  ctx.wechatLoading.value = true
}

async function resolveWechatLoginCode(ctx: LoginPageContext): Promise<string | null> {
  const codeResult = await requestWechatLoginCode()
  if (ctx.lifecycle.isDisposed() || codeResult.status === 'cancelled') {
    return null
  }
  if (codeResult.status === 'error') {
    ctx.wechatError.value = sanitizeWechatAuthError(codeResult.message)
    return null
  }
  return codeResult.code
}

async function executeWechatLogin(ctx: LoginPageContext): Promise<boolean> {
  if (ctx.isSubmitting.value || ctx.wechatProfileSetupVisible.value || ctx.lifecycle.isDisposed()) {
    return false
  }

  resetErrorsBeforeWechatLogin(ctx)
  try {
    const code = await resolveWechatLoginCode(ctx)
    if (!code) {
      return false
    }
    const loginUser = await miniappWechatLogin(code)
    return ctx.lifecycle.isDisposed() ? false : completeWechatLoginResult(ctx, loginUser)
  } catch (error) {
    if (!ctx.lifecycle.isDisposed()) {
      ctx.wechatError.value = sanitizeWechatAuthError(error)
    }
    return false
  } finally {
    if (!ctx.lifecycle.isDisposed()) {
      ctx.wechatLoading.value = false
    }
  }
}

function isWechatSetupLocked(ctx: LoginPageContext): boolean {
  return (
    !ctx.wechatProfileSetupVisible.value ||
    ctx.wechatSetupSubmitting.value ||
    ctx.isRedirectingAfterLogin.value ||
    ctx.lifecycle.isDisposed()
  )
}

function isWechatSetupFieldEditable(ctx: LoginPageContext): boolean {
  return !ctx.wechatSetupSubmitting.value && !ctx.isRedirectingAfterLogin.value && !ctx.lifecycle.isDisposed()
}

function validateWechatSetupInput(ctx: LoginPageContext): string | null {
  if (ctx.wechatNicknameReviewFailed.value) {
    return WECHAT_NICKNAME_REVIEW_ERR
  }
  const trimmedNickname = ctx.wechatSetupNickname.value.trim()
  if (trimmedNickname.length > WECHAT_SETUP_NICKNAME_MAX_LENGTH) {
    return `昵称长度不能超过 ${WECHAT_SETUP_NICKNAME_MAX_LENGTH} 个字符`
  }
  return null
}

async function syncWechatAvatarIfSelected(
  ctx: LoginPageContext,
  currentUser: LoginUser | null,
  avatarTempPath: string,
): Promise<LoginUser | null> {
  if (!avatarTempPath) {
    return currentUser
  }
  const uploadResult = await uploadUserAvatar(avatarTempPath, { silentError: true })
  if (ctx.lifecycle.isDisposed()) {
    return currentUser
  }
  ctx.wechatSetupAvatarTempPath.value = ''
  const nextUser = currentUser ? { ...currentUser, avatar: uploadResult.avatar } : null
  if (nextUser) {
    ctx.lifecycle.authStore.setLoginUser(nextUser)
  }
  ctx.noteFilterStore.markNotesDirty()
  return nextUser
}

async function syncWechatNicknameIfEntered(
  ctx: LoginPageContext,
  currentUser: LoginUser | null,
  trimmedNickname: string,
): Promise<void> {
  if (!trimmedNickname) {
    return
  }
  await updateUserProfile({ nickname: trimmedNickname }, { silentError: true })
  if (ctx.lifecycle.isDisposed()) {
    return
  }
  if (currentUser) {
    ctx.lifecycle.authStore.setLoginUser({ ...currentUser, nickname: trimmedNickname })
  }
  ctx.noteFilterStore.markNotesDirty()
}

async function executeWechatProfileSetup(ctx: LoginPageContext): Promise<boolean> {
  if (isWechatSetupLocked(ctx)) {
    return false
  }

  const validationError = validateWechatSetupInput(ctx)
  if (validationError) {
    ctx.wechatSetupError.value = validationError
    return false
  }

  const avatarTempPath = ctx.wechatSetupAvatarTempPath.value.trim()
  const trimmedNickname = ctx.wechatSetupNickname.value.trim()
  if (!avatarTempPath && !trimmedNickname) {
    finishWechatSetupNavigation(ctx, WECHAT_NEW_USER_TOAST, 2200)
    return true
  }

  ctx.wechatSetupSubmitting.value = true
  ctx.wechatSetupError.value = ''
  try {
    let currentUser = ctx.lifecycle.authStore.loginUser
    currentUser = await syncWechatAvatarIfSelected(ctx, currentUser, avatarTempPath)
    if (ctx.lifecycle.isDisposed()) {
      return false
    }
    await syncWechatNicknameIfEntered(ctx, currentUser, trimmedNickname)
    if (ctx.lifecycle.isDisposed()) {
      return false
    }
    finishWechatSetupNavigation(ctx, '资料已同步', 1500)
    return true
  } catch (error) {
    if (!ctx.lifecycle.isDisposed()) {
      ctx.wechatSetupError.value = sanitizeWechatProfileSetupError(error)
    }
    return false
  } finally {
    if (!ctx.lifecycle.isDisposed()) {
      ctx.wechatSetupSubmitting.value = false
    }
  }
}

function applyWechatNicknameReview(ctx: LoginPageContext, passed: boolean): void {
  ctx.wechatNicknameReviewFailed.value = !passed
  if (!passed) {
    ctx.wechatSetupError.value = WECHAT_NICKNAME_REVIEW_ERR
  } else if (ctx.wechatSetupError.value === WECHAT_NICKNAME_REVIEW_ERR) {
    ctx.wechatSetupError.value = ''
  }
}

function applySelectedWechatAvatar(ctx: LoginPageContext, filePath: string): void {
  const trimmed = typeof filePath === 'string' ? filePath.trim() : ''
  if (isWechatSetupFieldEditable(ctx) && trimmed) {
    ctx.wechatSetupAvatarTempPath.value = trimmed
    ctx.wechatSetupError.value = ''
  }
}

function applyUpdatedWechatNickname(ctx: LoginPageContext, value: string): void {
  if (isWechatSetupFieldEditable(ctx)) {
    ctx.wechatSetupNickname.value = value
    ctx.wechatNicknameReviewFailed.value = false
    ctx.wechatSetupError.value = ''
  }
}

function navigateToAuthSiblingIfIdle(ctx: LoginPageContext, pagePath: string): void {
  if (!ctx.isSubmitting.value && !ctx.wechatProfileSetupVisible.value) {
    ctx.lifecycle.navigateToAuthSibling(pagePath)
  }
}

function navigateHomeIfIdle(ctx: LoginPageContext): void {
  if (!ctx.isSubmitting.value && !ctx.wechatSetupSubmitting.value) {
    ctx.lifecycle.handleBackHome()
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
  const form = reactive<LoginRequest>({ username: '', password: '' })
  const errors = reactive({ username: '', password: '' })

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

  const ctx: LoginPageContext = {
    lifecycle,
    noteFilterStore,
    wechatLoading,
    wechatError,
    isRedirectingAfterLogin,
    wechatProfileSetupVisible,
    wechatPendingRedirect,
    wechatSetupAvatarTempPath,
    wechatSetupNickname,
    wechatSetupSubmitting,
    wechatSetupError,
    wechatNicknameReviewFailed,
    isSubmitting,
    form,
    errors,
    validateUsernameField,
    validatePasswordField,
  }

  const wechatSetupAvatarPreviewUrl = computed(() => resolveWechatAvatarPreview(ctx))
  const wechatSetupAvatarInitial = computed(() => resolveWechatAvatarInitial(ctx))
  const wechatSetupNicknameLength = computed(() => wechatSetupNickname.value.trim().length)
  const isWechatSetupNicknameOverLimit = computed(
    () => wechatSetupNicknameLength.value > WECHAT_SETUP_NICKNAME_MAX_LENGTH,
  )
  const hasSelectedWechatSetupAvatar = computed(
    () => wechatSetupAvatarTempPath.value.trim().length > 0,
  )

  return {
    loading: lifecycle.loading,
    wechatLoading,
    wechatError,
    isSubmitting,
    wechatProfileSetupVisible,
    wechatSetupAvatarPreviewUrl,
    wechatSetupAvatarInitial,
    wechatSetupNickname,
    wechatSetupNicknameLength,
    isWechatSetupNicknameOverLimit,
    hasSelectedWechatSetupAvatar,
    wechatSetupSubmitting,
    wechatSetupError,
    redirectTarget: lifecycle.redirectTarget,
    submitError: lifecycle.submitError,
    form,
    errors,
    handleLoad: lifecycle.handleLoad,
    handleUnload: lifecycle.handleUnload,
    clearFieldError: (field: 'username' | 'password') => {
      errors[field] = ''
      lifecycle.submitError.value = ''
      wechatError.value = ''
    },
    validateUsernameField,
    validatePasswordField,
    handleLogin: () => executePasswordLogin(ctx),
    handleWechatLogin: () => executeWechatLogin(ctx),
    selectWechatSetupAvatar: (filePath: string) => applySelectedWechatAvatar(ctx, filePath),
    updateWechatSetupNickname: (value: string) => applyUpdatedWechatNickname(ctx, value),
    handleWechatNicknameReview: (passed: boolean) => applyWechatNicknameReview(ctx, passed),
    handleSubmitWechatProfileSetup: () => executeWechatProfileSetup(ctx),
    handleSkipWechatProfileSetup: () => {
      if (!isWechatSetupLocked(ctx)) {
        finishWechatSetupNavigation(ctx, WECHAT_NEW_USER_TOAST, 2200)
      }
    },
    goToRegister: () => navigateToAuthSiblingIfIdle(ctx, REGISTER_PAGE_URL),
    goToResetPassword: () => navigateToAuthSiblingIfIdle(ctx, RESET_PASSWORD_PAGE_URL),
    handleBackHome: () => navigateHomeIfIdle(ctx),
  }
}

export interface RegisterForm extends RegisterRequest {
  confirmPassword: string
}

async function executeRegisterSubmit(
  lifecycle: AuthPageLifecycle,
  form: RegisterForm,
  validateAll: () => boolean,
): Promise<boolean> {
  if (lifecycle.loading.value || lifecycle.isDisposed() || !validateAll()) {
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
    const finalRedirect = consumeFinalAuthRedirect(lifecycle)
    uni.showToast({ title: '注册成功', icon: 'none' })
    lifecycle.schedulePostToastNavigation(() => navigateAfterAuth(finalRedirect))
    return true
  } catch (error) {
    if (!lifecycle.isDisposed()) {
      lifecycle.submitError.value = resolveAuthErrorMessage(error, '注册失败，请核对信息后重试')
    }
    return false
  } finally {
    if (!lifecycle.isDisposed()) {
      lifecycle.loading.value = false
    }
  }
}

export function useRegisterPage() {
  const lifecycle = createAuthPageLifecycle()

  const form = reactive<RegisterForm>({
    username: '',
    email: '',
    verificationCode: '',
    password: '',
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

  const validateAll = () =>
    ![
      validateUsernameField(),
      validateEmailField(),
      validateCodeField(),
      validatePasswordField(),
      validateConfirmPasswordField(),
    ].some((valid) => !valid)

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
    clearFieldError: (
      field: 'username' | 'email' | 'verificationCode' | 'password' | 'confirmPassword',
    ) => {
      errors[field] = ''
      if (field === 'password') {
        errors.confirmPassword = ''
      }
      lifecycle.submitError.value = ''
    },
    validateUsernameField,
    validateEmailField,
    validateCodeField,
    validatePasswordField,
    validateConfirmPasswordField,
    handleRegister: () => executeRegisterSubmit(lifecycle, form, validateAll),
    goToLogin: () => lifecycle.navigateToAuthSibling(LOGIN_PAGE_URL),
    handleBackHome: lifecycle.handleBackHome,
  }
}

export interface ResetPasswordForm extends ResetPasswordRequest {
  confirmPassword: string
}

async function executeResetPasswordSubmit(
  lifecycle: AuthPageLifecycle,
  form: ResetPasswordForm,
  validateAll: () => boolean,
): Promise<boolean> {
  if (lifecycle.loading.value || lifecycle.isDisposed() || !validateAll()) {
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
    uni.showToast({ title: '密码重置成功，请使用新密码登录', icon: 'none' })
    lifecycle.schedulePostToastNavigation(() => lifecycle.navigateToAuthSibling(LOGIN_PAGE_URL))
    return true
  } catch (error) {
    if (!lifecycle.isDisposed()) {
      lifecycle.submitError.value = resolveAuthErrorMessage(error, '密码重置失败，请重试')
    }
    return false
  } finally {
    if (!lifecycle.isDisposed()) {
      lifecycle.loading.value = false
    }
  }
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

  const validateAll = () =>
    ![
      validateEmailField(),
      validateCodeField(),
      validateNewPasswordField(),
      validateConfirmPasswordField(),
    ].some((valid) => !valid)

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
    clearFieldError: (field: 'email' | 'verificationCode' | 'newPassword' | 'confirmPassword') => {
      errors[field] = ''
      if (field === 'newPassword') {
        errors.confirmPassword = ''
      }
      lifecycle.submitError.value = ''
    },
    validateEmailField,
    validateCodeField,
    validateNewPasswordField,
    validateConfirmPasswordField,
    handleResetPassword: () => executeResetPasswordSubmit(lifecycle, form, validateAll),
    goToLogin: () => lifecycle.navigateToAuthSibling(LOGIN_PAGE_URL),
    handleBackHome: lifecycle.handleBackHome,
  }
}

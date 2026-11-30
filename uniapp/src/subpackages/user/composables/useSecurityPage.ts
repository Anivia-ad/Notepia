import { computed, getCurrentScope, onScopeDispose, reactive, ref, type ComputedRef, type Ref } from 'vue'
import { getUserProfile } from '@/api/user'
import { changeUserEmail, deleteAccount, updateUserProfile } from '@/api/userSettings'
import { useVerificationCode } from '@/composables/useVerificationCode'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import type { UserProfile } from '@/types/user'
import { clearAccountLocalState } from '@/utils/auth'
import { DEFAULT_AUTH_REDIRECT, LOGIN_PAGE_URL, buildAuthPageUrl } from '@/utils/authRedirect'
import {
  sanitizeUserSettingsError,
  validateConfirmNewPassword,
  validateDeleteAccountPassword,
  validateNewEmailForChange,
  validateNewPassword,
  validateOldPassword,
  validateSecurityVerificationCode,
} from '../utils/userValidation'

export const SECURITY_PAGE_URL = '/subpackages/user/security'
const MINE_TAB_URL = '/pages/mine/index'

interface SessionSnapshot {
  token: string
  userId: number | null
}

type VerificationCodeController = ReturnType<typeof useVerificationCode>

interface SecurityPageContext {
  authStore: ReturnType<typeof useAuthStore>
  noteFilterStore: ReturnType<typeof useNoteFilterStore>
  needsLogin: Ref<boolean>
  loading: Ref<boolean>
  loadError: Ref<string>
  username: Ref<string>
  currentEmail: Ref<string>
  hasSummaryIdentity: ComputedRef<boolean>
  passwordForm: {
    oldPassword: string
    newPassword: string
    confirmPassword: string
    verificationCode: string
  }
  passwordErrors: {
    oldPassword: string
    newPassword: string
    confirmPassword: string
    verificationCode: string
  }
  passwordSubmitting: Ref<boolean>
  passwordSubmitError: Ref<string>
  emailForm: { newEmail: string; verificationCode: string }
  emailErrors: { newEmail: string; verificationCode: string }
  emailSubmitting: Ref<boolean>
  emailSubmitError: Ref<string>
  deleteExpanded: Ref<boolean>
  deletePassword: Ref<string>
  deleteError: Ref<string>
  deleting: Ref<boolean>
  passwordCode: VerificationCodeController
  emailCode: VerificationCodeController
  disposed: boolean
  initialized: boolean
  deleteModalOpen: boolean
  activeSession: SessionSnapshot | null
  loadedUserId: number | null
  loadedRole: number
  profileSeq: number
  passwordSeq: number
  emailSeq: number
  deleteSeq: number
}

function getSecuritySessionSnapshot(ctx: SecurityPageContext): SessionSnapshot | null {
  if (!ctx.authStore.isLoggedIn) {
    return null
  }
  const uid = ctx.authStore.loginUser?.userId
  return {
    token: ctx.authStore.token.trim(),
    userId: typeof uid === 'number' && Number.isFinite(uid) ? uid : null,
  }
}

function isSameSecuritySession(a: SessionSnapshot | null, b: SessionSnapshot | null): boolean {
  if (!a || !b) {
    return false
  }
  return a.token === b.token && (a.userId === null || b.userId === null || a.userId === b.userId)
}

function isSecurityActionBusy(ctx: SecurityPageContext): boolean {
  return (
    ctx.passwordSubmitting.value ||
    ctx.emailSubmitting.value ||
    ctx.deleting.value ||
    ctx.deleteModalOpen
  )
}

function clearPasswordFormState(ctx: SecurityPageContext): void {
  ctx.passwordForm.oldPassword = ''
  ctx.passwordForm.newPassword = ''
  ctx.passwordForm.confirmPassword = ''
  ctx.passwordForm.verificationCode = ''
  ctx.passwordErrors.oldPassword = ''
  ctx.passwordErrors.newPassword = ''
  ctx.passwordErrors.confirmPassword = ''
  ctx.passwordErrors.verificationCode = ''
  ctx.passwordSubmitError.value = ''
  ctx.passwordCode.reset()
}

function clearEmailFormState(ctx: SecurityPageContext): void {
  ctx.emailForm.newEmail = ''
  ctx.emailForm.verificationCode = ''
  ctx.emailErrors.newEmail = ''
  ctx.emailErrors.verificationCode = ''
  ctx.emailSubmitError.value = ''
  ctx.emailCode.reset()
}

function resetAllSecurityState(ctx: SecurityPageContext): void {
  ctx.profileSeq += 1
  ctx.passwordSeq += 1
  ctx.emailSeq += 1
  ctx.deleteSeq += 1
  ctx.initialized = false
  ctx.loadedUserId = null
  ctx.loadedRole = 0
  ctx.loading.value = false
  ctx.loadError.value = ''
  ctx.username.value = ''
  ctx.currentEmail.value = ''
  ctx.passwordSubmitting.value = false
  ctx.emailSubmitting.value = false
  ctx.deleting.value = false
  ctx.deleteModalOpen = false
  ctx.deleteExpanded.value = false
  ctx.deletePassword.value = ''
  ctx.deleteError.value = ''
  clearPasswordFormState(ctx)
  clearEmailFormState(ctx)
}

function applyLoadedSecurityProfile(ctx: SecurityPageContext, profile: UserProfile): void {
  const safeEmail = profile.email ?? ''
  ctx.loadedUserId = profile.userId
  ctx.loadedRole = profile.role
  ctx.username.value = profile.username
  ctx.currentEmail.value = safeEmail

  const token = ctx.authStore.token.trim()
  const canBackfill = !ctx.authStore.loginUser || ctx.authStore.loginUser.userId === profile.userId
  if (token && canBackfill) {
    ctx.authStore.setLoginUser({
      token,
      userId: profile.userId,
      username: profile.username,
      email: safeEmail,
      avatar: profile.avatar ?? ctx.authStore.loginUser?.avatar ?? null,
      nickname: profile.nickname ?? null,
      bio: profile.bio ?? null,
      role: profile.role,
    })
  }
}

function isActiveSecurityMutation(
  ctx: SecurityPageContext,
  reqSeq: number,
  currentSeq: number,
  sessionAtStart: SessionSnapshot | null,
): boolean {
  return (
    !ctx.disposed &&
    reqSeq === currentSeq &&
    isSameSecuritySession(sessionAtStart, getSecuritySessionSnapshot(ctx))
  )
}

function handleSecurityProfileLoadError(
  ctx: SecurityPageContext,
  reqSeq: number,
  error: unknown,
): void {
  if (ctx.disposed) {
    return
  }
  if (!ctx.authStore.isLoggedIn) {
    resetAllSecurityState(ctx)
    ctx.activeSession = null
    ctx.needsLogin.value = true
    return
  }
  if (reqSeq === ctx.profileSeq && !ctx.hasSummaryIdentity.value) {
    ctx.loadError.value = sanitizeUserSettingsError(error, '安全设置信息加载失败，请重试')
  }
}

async function loadSecurityProfile(ctx: SecurityPageContext): Promise<boolean> {
  const sessionAtStart = getSecuritySessionSnapshot(ctx)
  if (ctx.disposed || !sessionAtStart) {
    return false
  }
  const reqSeq = ++ctx.profileSeq
  ctx.loading.value = true
  ctx.loadError.value = ''

  try {
    const profile = await getUserProfile({ silentError: true })
    if (!isActiveSecurityMutation(ctx, reqSeq, ctx.profileSeq, sessionAtStart)) {
      return false
    }
    applyLoadedSecurityProfile(ctx, profile)
    return true
  } catch (error) {
    handleSecurityProfileLoadError(ctx, reqSeq, error)
    return false
  } finally {
    if (!ctx.disposed && reqSeq === ctx.profileSeq) {
      ctx.loading.value = false
    }
  }
}

function initAuthenticatedSecurity(ctx: SecurityPageContext): void {
  if (ctx.disposed || ctx.initialized || !ctx.authStore.isLoggedIn) {
    return
  }
  ctx.initialized = true
  ctx.activeSession = getSecuritySessionSnapshot(ctx)
  if (ctx.authStore.loginUser) {
    ctx.username.value = ctx.authStore.loginUser.username
    ctx.currentEmail.value = ctx.authStore.loginUser.email ?? ''
  }
  void loadSecurityProfile(ctx)
}

function handleSecurityLoad(ctx: SecurityPageContext): void {
  ctx.disposed = false
  resetAllSecurityState(ctx)
  ctx.authStore.hydrate()

  if (!ctx.authStore.isLoggedIn) {
    ctx.needsLogin.value = true
    ctx.activeSession = null
    return
  }
  ctx.needsLogin.value = false
  initAuthenticatedSecurity(ctx)
}

function syncSecurityActiveSession(
  ctx: SecurityPageContext,
  currentSession: SessionSnapshot | null,
): void {
  if (ctx.initialized && !isSameSecuritySession(ctx.activeSession, currentSession)) {
    resetAllSecurityState(ctx)
    return
  }
  const canFillUid =
    ctx.initialized &&
    ctx.activeSession &&
    currentSession &&
    ctx.activeSession.userId === null &&
    currentSession.userId !== null
  if (canFillUid) {
    ctx.activeSession = currentSession
  }
}

function handleSecurityShow(ctx: SecurityPageContext): void {
  if (ctx.disposed) {
    return
  }
  ctx.authStore.hydrate()

  if (!ctx.authStore.isLoggedIn) {
    ctx.needsLogin.value = true
    resetAllSecurityState(ctx)
    ctx.activeSession = null
    return
  }

  ctx.needsLogin.value = false
  syncSecurityActiveSession(ctx, getSecuritySessionSnapshot(ctx))
  if (!ctx.initialized) {
    initAuthenticatedSecurity(ctx)
    return
  }
  ctx.passwordCode.syncCountdown()
  ctx.emailCode.syncCountdown()
}

function requestSecurityLogin(ctx: SecurityPageContext): void {
  ctx.authStore.setPendingRedirect(SECURITY_PAGE_URL)
  const onFail = () => {
    ctx.authStore.clearPendingRedirect()
    uni.showToast({ title: '暂时无法打开登录页，请稍后重试', icon: 'none' })
  }
  try {
    uni.navigateTo({ url: buildAuthPageUrl(LOGIN_PAGE_URL, SECURITY_PAGE_URL), fail: onFail })
  } catch {
    onFail()
  }
}

function navigateSecurityBackToMine(): void {
  const fallbackSwitch = () => {
    try {
      uni.switchTab({ url: MINE_TAB_URL })
    } catch {
      // 忽略宿主导航异常
    }
  }
  if (typeof getCurrentPages !== 'function') {
    fallbackSwitch()
    return
  }
  try {
    if (getCurrentPages().length > 1) {
      uni.navigateBack({ delta: 1, fail: fallbackSwitch })
      return
    }
  } catch {
    // 回退至 switchTab
  }
  fallbackSwitch()
}

function validatePasswordChangeFields(ctx: SecurityPageContext): boolean {
  ctx.passwordErrors.oldPassword = validateOldPassword(ctx.passwordForm.oldPassword) ?? ''
  ctx.passwordErrors.newPassword = validateNewPassword(ctx.passwordForm.newPassword) ?? ''
  ctx.passwordErrors.confirmPassword =
    validateConfirmNewPassword(ctx.passwordForm.newPassword, ctx.passwordForm.confirmPassword) ?? ''
  ctx.passwordErrors.verificationCode =
    validateSecurityVerificationCode(ctx.passwordForm.verificationCode) ?? ''

  const firstError =
    ctx.passwordErrors.oldPassword ||
    ctx.passwordErrors.newPassword ||
    ctx.passwordErrors.confirmPassword ||
    ctx.passwordErrors.verificationCode
  if (firstError) {
    uni.showToast({ title: firstError, icon: 'none' })
    return false
  }
  return true
}

function redirectToLoginAfterPasswordChange(ctx: SecurityPageContext): void {
  const markNeedsLoginFallback = () => {
    if (!ctx.disposed) {
      ctx.needsLogin.value = true
    }
  }
  const targetLoginUrl = buildAuthPageUrl(LOGIN_PAGE_URL, MINE_TAB_URL)
  const tryRelaunch = () => {
    try {
      uni.reLaunch({ url: targetLoginUrl, fail: markNeedsLoginFallback })
    } catch {
      markNeedsLoginFallback()
    }
  }
  try {
    uni.redirectTo({ url: targetLoginUrl, fail: tryRelaunch })
  } catch {
    tryRelaunch()
  }
}

function handleSecurityMutationError(
  ctx: SecurityPageContext,
  error: unknown,
  fallback: string,
  setError: (msg: string) => void,
): void {
  if (!ctx.authStore.isLoggedIn) {
    resetAllSecurityState(ctx)
    ctx.activeSession = null
    ctx.needsLogin.value = true
    return
  }
  const message = sanitizeUserSettingsError(error, fallback)
  setError(message)
  uni.showToast({ title: message, icon: 'none' })
}

function canStartSecuritySubmit(ctx: SecurityPageContext): boolean {
  return !ctx.disposed && !ctx.needsLogin.value && !isSecurityActionBusy(ctx) && ctx.authStore.isLoggedIn
}

function finishPasswordChangeSuccess(ctx: SecurityPageContext): boolean {
  clearPasswordFormState(ctx)
  ctx.authStore.logout()
  uni.showToast({ title: '密码已修改，请使用新密码重新登录', icon: 'none' })
  redirectToLoginAfterPasswordChange(ctx)
  return true
}

async function executePasswordChangeSubmit(ctx: SecurityPageContext): Promise<boolean> {
  if (!canStartSecuritySubmit(ctx) || !validatePasswordChangeFields(ctx)) {
    return false
  }

  const sessionAtStart = getSecuritySessionSnapshot(ctx)
  const reqSeq = ++ctx.passwordSeq
  ctx.passwordSubmitting.value = true
  ctx.passwordSubmitError.value = ''

  try {
    await updateUserProfile(
      {
        oldPassword: ctx.passwordForm.oldPassword,
        newPassword: ctx.passwordForm.newPassword,
        verificationCode: ctx.passwordForm.verificationCode.trim(),
      },
      { silentError: true },
    )
    if (!isActiveSecurityMutation(ctx, reqSeq, ctx.passwordSeq, sessionAtStart)) {
      return false
    }
    return finishPasswordChangeSuccess(ctx)
  } catch (error) {
    if (!ctx.disposed && reqSeq === ctx.passwordSeq) {
      handleSecurityMutationError(ctx, error, '密码修改失败，请核对后重试', (msg) => {
        ctx.passwordSubmitError.value = msg
      })
    }
    return false
  } finally {
    if (!ctx.disposed && reqSeq === ctx.passwordSeq) {
      ctx.passwordSubmitting.value = false
    }
  }
}

function syncEmailChangeToSession(ctx: SecurityPageContext, nextEmail: string): void {
  ctx.currentEmail.value = nextEmail
  const token = ctx.authStore.token.trim()
  if (ctx.authStore.loginUser) {
    ctx.authStore.setLoginUser({
      ...ctx.authStore.loginUser,
      token: token || ctx.authStore.loginUser.token,
      email: nextEmail,
    })
    return
  }
  if (token && ctx.loadedUserId !== null) {
    ctx.authStore.setLoginUser({
      token,
      userId: ctx.loadedUserId,
      username: ctx.username.value,
      email: nextEmail,
      avatar: null,
      nickname: null,
      bio: null,
      role: ctx.loadedRole,
    })
  }
}

function validateEmailChangeFields(ctx: SecurityPageContext): boolean {
  ctx.emailErrors.newEmail =
    validateNewEmailForChange(ctx.emailForm.newEmail, ctx.currentEmail.value) ?? ''
  ctx.emailErrors.verificationCode =
    validateSecurityVerificationCode(ctx.emailForm.verificationCode) ?? ''
  const firstError = ctx.emailErrors.newEmail || ctx.emailErrors.verificationCode
  if (firstError) {
    uni.showToast({ title: firstError, icon: 'none' })
    return false
  }
  return true
}

function finishEmailChangeSuccess(ctx: SecurityPageContext, nextEmail: string): boolean {
  syncEmailChangeToSession(ctx, nextEmail)
  clearEmailFormState(ctx)
  uni.showToast({ title: `已换绑为 ${nextEmail}`, icon: 'none' })
  return true
}

async function executeEmailChangeSubmit(ctx: SecurityPageContext): Promise<boolean> {
  if (!canStartSecuritySubmit(ctx) || !validateEmailChangeFields(ctx)) {
    return false
  }

  const sessionAtStart = getSecuritySessionSnapshot(ctx)
  const reqSeq = ++ctx.emailSeq
  ctx.emailSubmitting.value = true
  ctx.emailSubmitError.value = ''
  const nextEmail = ctx.emailForm.newEmail.trim()

  try {
    await changeUserEmail(
      { newEmail: nextEmail, verificationCode: ctx.emailForm.verificationCode.trim() },
      { silentError: true },
    )
    if (!isActiveSecurityMutation(ctx, reqSeq, ctx.emailSeq, sessionAtStart)) {
      return false
    }
    return finishEmailChangeSuccess(ctx, nextEmail)
  } catch (error) {
    if (!ctx.disposed && reqSeq === ctx.emailSeq) {
      handleSecurityMutationError(ctx, error, '换绑邮箱失败，请核对后重试', (msg) => {
        ctx.emailSubmitError.value = msg
      })
    }
    return false
  } finally {
    if (!ctx.disposed && reqSeq === ctx.emailSeq) {
      ctx.emailSubmitting.value = false
    }
  }
}

function relaunchAfterAccountDeletion(ctx: SecurityPageContext): void {
  const markNeedsLoginFallback = () => {
    if (!ctx.disposed) {
      ctx.needsLogin.value = true
    }
  }
  try {
    uni.reLaunch({ url: DEFAULT_AUTH_REDIRECT, fail: markNeedsLoginFallback })
  } catch {
    markNeedsLoginFallback()
  }
}

function finishAccountDeletionSuccess(
  ctx: SecurityPageContext,
  targetUserId: number | null,
): boolean {
  ctx.authStore.logout()
  clearAccountLocalState(targetUserId)
  ctx.noteFilterStore.reset()
  ctx.noteFilterStore.markNotesDirty()
  uni.showToast({ title: '账号已注销', icon: 'none' })
  relaunchAfterAccountDeletion(ctx)
  return true
}

function handleAccountDeletionError(
  ctx: SecurityPageContext,
  reqSeq: number,
  error: unknown,
): void {
  if (ctx.disposed || reqSeq !== ctx.deleteSeq) {
    return
  }
  handleSecurityMutationError(ctx, error, '注销失败，请核对密码后重试', (msg) => {
    ctx.deleteError.value = msg
    ctx.deleteExpanded.value = true
  })
}

async function executeAccountDeletionRequest(ctx: SecurityPageContext): Promise<boolean> {
  const sessionAtStart = getSecuritySessionSnapshot(ctx)
  if (ctx.disposed || !sessionAtStart) {
    return false
  }
  const reqSeq = ++ctx.deleteSeq
  const targetUserId = ctx.authStore.loginUser?.userId ?? ctx.loadedUserId ?? null
  ctx.deleting.value = true
  ctx.deleteError.value = ''

  try {
    await deleteAccount(ctx.deletePassword.value, { silentError: true })
    return isActiveSecurityMutation(ctx, reqSeq, ctx.deleteSeq, sessionAtStart)
      ? finishAccountDeletionSuccess(ctx, targetUserId)
      : false
  } catch (error) {
    handleAccountDeletionError(ctx, reqSeq, error)
    return false
  } finally {
    if (!ctx.disposed && reqSeq === ctx.deleteSeq) {
      ctx.deleting.value = false
    }
  }
}

function openAccountDeletionModal(ctx: SecurityPageContext): Promise<boolean> {
  if (ctx.disposed || ctx.needsLogin.value || isSecurityActionBusy(ctx) || !ctx.authStore.isLoggedIn) {
    return Promise.resolve(false)
  }
  const validationError = validateDeleteAccountPassword(ctx.deletePassword.value)
  if (validationError) {
    ctx.deleteExpanded.value = true
    ctx.deleteError.value = validationError
    uni.showToast({ title: validationError, icon: 'none' })
    return Promise.resolve(false)
  }

  ctx.deleteModalOpen = true
  return new Promise<boolean>((resolve) => {
    let settled = false
    const finish = (result: boolean) => {
      if (!settled) {
        settled = true
        resolve(result)
      }
    }
    const release = () => {
      ctx.deleteModalOpen = false
    }

    try {
      uni.showModal({
        title: '确认注销账号',
        content: '该操作不可恢复，确认立即永久注销当前账号吗？',
        confirmText: '永久注销',
        cancelText: '取消',
        confirmColor: '#b53333',
        success: (res) => {
          release()
          if (!res.confirm || ctx.disposed) {
            finish(false)
            return
          }
          void executeAccountDeletionRequest(ctx).then(finish)
        },
        fail: () => {
          release()
          finish(false)
        },
        complete: release,
      })
    } catch {
      release()
      finish(false)
    }
  })
}

function handleSecurityUnload(ctx: SecurityPageContext): void {
  if (ctx.disposed) {
    return
  }
  ctx.disposed = true
  ctx.deleteModalOpen = false
  ctx.profileSeq += 1
  ctx.passwordSeq += 1
  ctx.emailSeq += 1
  ctx.deleteSeq += 1
  ctx.passwordSubmitting.value = false
  ctx.emailSubmitting.value = false
  ctx.deleting.value = false
  ctx.passwordCode.reset()
  ctx.emailCode.reset()
}

function formatSecurityCountdown(seconds: number): string {
  return `${seconds}s 后重发`
}

function checkHasSecurityIdentity(username: string, email: string): boolean {
  return username.trim().length > 0 || email.trim().length > 0
}

function retrySecurityProfileLoad(ctx: SecurityPageContext): void {
  if (!ctx.loading.value && ctx.authStore.isLoggedIn) {
    void loadSecurityProfile(ctx)
  }
}

function updateSecurityPasswordField(
  ctx: SecurityPageContext,
  field: 'oldPassword' | 'newPassword' | 'confirmPassword' | 'verificationCode',
  value: string,
): void {
  ctx.passwordForm[field] = value
  ctx.passwordErrors[field] = ''
  if (field === 'newPassword' && ctx.passwordErrors.confirmPassword) {
    ctx.passwordErrors.confirmPassword = ''
  }
  ctx.passwordSubmitError.value = ''
}

function updateSecurityEmailField(
  ctx: SecurityPageContext,
  field: 'newEmail' | 'verificationCode',
  value: string,
): void {
  ctx.emailForm[field] = value
  ctx.emailErrors[field] = ''
  ctx.emailSubmitError.value = ''
}

function sendSecurityPasswordCode(ctx: SecurityPageContext): Promise<boolean> {
  if (isSecurityActionBusy(ctx)) {
    return Promise.resolve(false)
  }
  ctx.passwordSubmitError.value = ''
  return ctx.passwordCode.sendCode()
}

function sendSecurityEmailCode(ctx: SecurityPageContext): Promise<boolean> {
  if (isSecurityActionBusy(ctx)) {
    return Promise.resolve(false)
  }
  ctx.emailSubmitError.value = ''
  return ctx.emailCode.sendCode()
}

function openSecurityDeletePanel(ctx: SecurityPageContext): void {
  if (!isSecurityActionBusy(ctx)) {
    ctx.deletePassword.value = ''
    ctx.deleteError.value = ''
    ctx.deleteExpanded.value = true
  }
}

function cancelSecurityDeletePanel(ctx: SecurityPageContext): void {
  if (!ctx.deleting.value) {
    ctx.deleteExpanded.value = false
    ctx.deletePassword.value = ''
    ctx.deleteError.value = ''
  }
}

function updateSecurityDeletePassword(ctx: SecurityPageContext, value: string): void {
  ctx.deletePassword.value = value
  ctx.deleteError.value = ''
}

function buildSecurityPageBindings(ctx: SecurityPageContext) {
  if (getCurrentScope()) {
    onScopeDispose(() => handleSecurityUnload(ctx))
  }

  return {
    needsLogin: ctx.needsLogin,
    loading: ctx.loading,
    loadError: ctx.loadError,
    username: ctx.username,
    currentEmail: ctx.currentEmail,
    hasSummaryIdentity: ctx.hasSummaryIdentity,
    passwordForm: ctx.passwordForm,
    passwordErrors: ctx.passwordErrors,
    passwordSubmitting: ctx.passwordSubmitting,
    passwordSubmitError: ctx.passwordSubmitError,
    passwordSendingCode: ctx.passwordCode.sendingCode,
    passwordCodeSent: ctx.passwordCode.codeSent,
    passwordCountdown: ctx.passwordCode.countdown,
    passwordIsCountingDown: ctx.passwordCode.isCountingDown,
    passwordSendDisabled: ctx.passwordCode.sendDisabled,
    passwordSendButtonText: ctx.passwordCode.buttonText,
    emailForm: ctx.emailForm,
    emailErrors: ctx.emailErrors,
    emailSubmitting: ctx.emailSubmitting,
    emailSubmitError: ctx.emailSubmitError,
    emailSendingCode: ctx.emailCode.sendingCode,
    emailCodeSent: ctx.emailCode.codeSent,
    emailCountdown: ctx.emailCode.countdown,
    emailIsCountingDown: ctx.emailCode.isCountingDown,
    emailSendDisabled: ctx.emailCode.sendDisabled,
    emailSendButtonText: ctx.emailCode.buttonText,
    deleteExpanded: ctx.deleteExpanded,
    deletePassword: ctx.deletePassword,
    deleteError: ctx.deleteError,
    deleting: ctx.deleting,
    handleLoad: () => handleSecurityLoad(ctx),
    handleShow: () => handleSecurityShow(ctx),
    handleUnload: () => handleSecurityUnload(ctx),
    handleRequestLogin: () => requestSecurityLogin(ctx),
    handleGoBack: navigateSecurityBackToMine,
    handleRetryLoad: () => retrySecurityProfileLoad(ctx),
    updatePasswordField: (
      field: 'oldPassword' | 'newPassword' | 'confirmPassword' | 'verificationCode',
      value: string,
    ) => updateSecurityPasswordField(ctx, field, value),
    updateEmailField: (field: 'newEmail' | 'verificationCode', value: string) =>
      updateSecurityEmailField(ctx, field, value),
    handleSendPasswordCode: () => sendSecurityPasswordCode(ctx),
    handleSendEmailCode: () => sendSecurityEmailCode(ctx),
    handlePasswordSubmit: () => executePasswordChangeSubmit(ctx),
    handleEmailSubmit: () => executeEmailChangeSubmit(ctx),
    openDeletePanel: () => openSecurityDeletePanel(ctx),
    cancelDeletePanel: () => cancelSecurityDeletePanel(ctx),
    updateDeletePassword: (value: string) => updateSecurityDeletePassword(ctx, value),
    handleConfirmDelete: () => openAccountDeletionModal(ctx),
  }
}

export function useSecurityPage() {
  const username = ref('')
  const currentEmail = ref('')
  const passwordForm = reactive({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
    verificationCode: '',
  })
  const passwordErrors = reactive({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
    verificationCode: '',
  })
  const passwordSubmitError = ref('')
  const emailForm = reactive({ newEmail: '', verificationCode: '' })
  const emailErrors = reactive({ newEmail: '', verificationCode: '' })
  const emailSubmitError = ref('')

  const passwordCode = useVerificationCode({
    purpose: 'PASSWORD_CHANGE',
    getEmail: () => currentEmail.value,
    missingEmailMessage: '当前账号未绑定邮箱',
    formatCountdownText: formatSecurityCountdown,
    onValidationError: (message) => {
      passwordSubmitError.value = message
    },
    onSendError: (message) => {
      passwordSubmitError.value = sanitizeUserSettingsError(message, '验证码发送失败，请稍后重试')
    },
  })

  const emailCode = useVerificationCode({
    purpose: 'EMAIL_CHANGE',
    getEmail: () => emailForm.newEmail,
    validateBeforeSend: (email) => validateNewEmailForChange(email ?? '', currentEmail.value),
    formatCountdownText: formatSecurityCountdown,
    onValidationError: (message) => {
      emailErrors.newEmail = message
    },
    onSendError: (message) => {
      emailSubmitError.value = sanitizeUserSettingsError(message, '验证码发送失败，请稍后重试')
    },
  })

  const hasSummaryIdentity = computed(() =>
    checkHasSecurityIdentity(username.value, currentEmail.value),
  )

  const ctx: SecurityPageContext = {
    authStore: useAuthStore(),
    noteFilterStore: useNoteFilterStore(),
    needsLogin: ref(false),
    loading: ref(false),
    loadError: ref(''),
    username,
    currentEmail,
    hasSummaryIdentity,
    passwordForm,
    passwordErrors,
    passwordSubmitting: ref(false),
    passwordSubmitError,
    emailForm,
    emailErrors,
    emailSubmitting: ref(false),
    emailSubmitError,
    deleteExpanded: ref(false),
    deletePassword: ref(''),
    deleteError: ref(''),
    deleting: ref(false),
    passwordCode,
    emailCode,
    disposed: false,
    initialized: false,
    deleteModalOpen: false,
    activeSession: null,
    loadedUserId: null,
    loadedRole: 0,
    profileSeq: 0,
    passwordSeq: 0,
    emailSeq: 0,
    deleteSeq: 0,
  }

  return buildSecurityPageBindings(ctx)
}

import { computed, getCurrentScope, onScopeDispose, reactive, ref } from 'vue'
import { getUserProfile } from '@/api/user'
import { changeUserEmail, deleteAccount, updateUserProfile } from '@/api/userSettings'
import { useVerificationCode } from '@/composables/useVerificationCode'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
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

export function useSecurityPage() {
  const authStore = useAuthStore()
  const noteFilterStore = useNoteFilterStore()

  const needsLogin = ref(false)
  const loading = ref(false)
  const loadError = ref('')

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
  const passwordSubmitting = ref(false)
  const passwordSubmitError = ref('')

  const emailForm = reactive({
    newEmail: '',
    verificationCode: '',
  })
  const emailErrors = reactive({
    newEmail: '',
    verificationCode: '',
  })
  const emailSubmitting = ref(false)
  const emailSubmitError = ref('')

  const deleteExpanded = ref(false)
  const deletePassword = ref('')
  const deleteError = ref('')
  const deleting = ref(false)

  let disposed = false
  let initialized = false
  let deleteModalOpen = false
  let activeSession: SessionSnapshot | null = null
  let loadedUserId: number | null = null
  let loadedRole = 0
  let profileSeq = 0
  let passwordSeq = 0
  let emailSeq = 0
  let deleteSeq = 0

  const passwordCode = useVerificationCode({
    purpose: 'PASSWORD_CHANGE',
    getEmail: () => currentEmail.value,
    missingEmailMessage: '当前账号未绑定邮箱',
    formatCountdownText: (seconds) => `${seconds}s 后重发`,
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
    formatCountdownText: (seconds) => `${seconds}s 后重发`,
    onValidationError: (message) => {
      emailErrors.newEmail = message
    },
    onSendError: (message) => {
      emailSubmitError.value = sanitizeUserSettingsError(message, '验证码发送失败，请稍后重试')
    },
  })

  const hasSummaryIdentity = computed(
    () => username.value.trim().length > 0 || currentEmail.value.trim().length > 0,
  )

  function getSessionSnapshot(): SessionSnapshot | null {
    if (!authStore.isLoggedIn) {
      return null
    }
    const uid = authStore.loginUser?.userId
    return {
      token: authStore.token.trim(),
      userId: typeof uid === 'number' && Number.isFinite(uid) ? uid : null,
    }
  }

  function isSameSession(a: SessionSnapshot | null, b: SessionSnapshot | null): boolean {
    if (!a || !b) {
      return false
    }
    return a.token === b.token && (a.userId === null || b.userId === null || a.userId === b.userId)
  }

  function isSecurityActionBusy(): boolean {
    return passwordSubmitting.value || emailSubmitting.value || deleting.value || deleteModalOpen
  }

  function clearPasswordFormState(): void {
    passwordForm.oldPassword = ''
    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
    passwordForm.verificationCode = ''
    passwordErrors.oldPassword = ''
    passwordErrors.newPassword = ''
    passwordErrors.confirmPassword = ''
    passwordErrors.verificationCode = ''
    passwordSubmitError.value = ''
    passwordCode.reset()
  }

  function clearEmailFormState(): void {
    emailForm.newEmail = ''
    emailForm.verificationCode = ''
    emailErrors.newEmail = ''
    emailErrors.verificationCode = ''
    emailSubmitError.value = ''
    emailCode.reset()
  }

  function resetAllState(): void {
    profileSeq += 1
    passwordSeq += 1
    emailSeq += 1
    deleteSeq += 1
    initialized = false
    loadedUserId = null
    loadedRole = 0
    loading.value = false
    loadError.value = ''
    username.value = ''
    currentEmail.value = ''
    passwordSubmitting.value = false
    emailSubmitting.value = false
    deleting.value = false
    deleteModalOpen = false
    deleteExpanded.value = false
    deletePassword.value = ''
    deleteError.value = ''
    clearPasswordFormState()
    clearEmailFormState()
  }

  async function loadProfile(): Promise<boolean> {
    const sessionAtStart = getSessionSnapshot()
    if (disposed || !sessionAtStart) {
      return false
    }

    const reqSeq = ++profileSeq
    loading.value = true
    loadError.value = ''

    try {
      const profile = await getUserProfile({ silentError: true })
      if (
        disposed ||
        reqSeq !== profileSeq ||
        !isSameSession(sessionAtStart, getSessionSnapshot())
      ) {
        return false
      }

      const safeEmail = profile.email ?? ''
      loadedUserId = profile.userId
      loadedRole = profile.role
      username.value = profile.username
      currentEmail.value = safeEmail

      const token = authStore.token.trim()
      if (token && (!authStore.loginUser || authStore.loginUser.userId === profile.userId)) {
        authStore.setLoginUser({
          token,
          userId: profile.userId,
          username: profile.username,
          email: safeEmail,
          avatar: profile.avatar ?? authStore.loginUser?.avatar ?? null,
          nickname: profile.nickname ?? null,
          bio: profile.bio ?? null,
          role: profile.role,
        })
      }
      return true
    } catch (error) {
      if (disposed) {
        return false
      }
      if (!authStore.isLoggedIn) {
        initialized = false
        activeSession = null
        return false
      }
      if (reqSeq !== profileSeq) {
        return false
      }
      if (!hasSummaryIdentity.value) {
        loadError.value = sanitizeUserSettingsError(error, '安全设置信息加载失败，请重试')
      }
      return false
    } finally {
      if (!disposed && reqSeq === profileSeq) {
        loading.value = false
      }
    }
  }

  function initializeAuthenticated(): void {
    if (disposed || initialized || !authStore.isLoggedIn) {
      return
    }
    initialized = true
    activeSession = getSessionSnapshot()
    if (authStore.loginUser) {
      username.value = authStore.loginUser.username
      currentEmail.value = authStore.loginUser.email ?? ''
    }
    void loadProfile()
  }

  function handleLoad(): void {
    disposed = false
    resetAllState()
    authStore.hydrate()

    if (!authStore.isLoggedIn) {
      needsLogin.value = true
      activeSession = null
      return
    }

    needsLogin.value = false
    initializeAuthenticated()
  }

  function handleShow(): void {
    if (disposed) {
      return
    }
    authStore.hydrate()

    if (!authStore.isLoggedIn) {
      needsLogin.value = true
      resetAllState()
      activeSession = null
      return
    }

    needsLogin.value = false
    const currentSession = getSessionSnapshot()
    if (initialized && !isSameSession(activeSession, currentSession)) {
      resetAllState()
    } else if (
      initialized &&
      activeSession &&
      currentSession &&
      activeSession.userId === null &&
      currentSession.userId !== null
    ) {
      activeSession = currentSession
    }
    if (!initialized) {
      initializeAuthenticated()
      return
    }

    passwordCode.syncCountdown()
    emailCode.syncCountdown()
  }

  function handleRequestLogin(): void {
    authStore.setPendingRedirect(SECURITY_PAGE_URL)
    try {
      uni.navigateTo({
        url: buildAuthPageUrl(LOGIN_PAGE_URL, SECURITY_PAGE_URL),
        fail: () => {
          authStore.clearPendingRedirect()
          uni.showToast({ title: '暂时无法打开登录页，请稍后重试', icon: 'none' })
        },
      })
    } catch {
      authStore.clearPendingRedirect()
      uni.showToast({ title: '暂时无法打开登录页，请稍后重试', icon: 'none' })
    }
  }

  function handleGoBack(): void {
    const fallbackSwitch = () => {
      try {
        uni.switchTab({ url: MINE_TAB_URL })
      } catch {
        // 忽略宿主导航异常
      }
    }

    if (typeof getCurrentPages === 'function') {
      try {
        if (getCurrentPages().length > 1) {
          uni.navigateBack({
            delta: 1,
            fail: fallbackSwitch,
          })
          return
        }
      } catch {
        // 回退至 switchTab
      }
    }
    fallbackSwitch()
  }

  function handleRetryLoad(): void {
    if (loading.value || !authStore.isLoggedIn) {
      return
    }
    void loadProfile()
  }

  function updatePasswordField(
    field: 'oldPassword' | 'newPassword' | 'confirmPassword' | 'verificationCode',
    value: string,
  ): void {
    passwordForm[field] = value
    passwordErrors[field] = ''
    if (field === 'newPassword' && passwordErrors.confirmPassword) {
      passwordErrors.confirmPassword = ''
    }
    passwordSubmitError.value = ''
  }

  function updateEmailField(field: 'newEmail' | 'verificationCode', value: string): void {
    emailForm[field] = value
    emailErrors[field] = ''
    emailSubmitError.value = ''
  }

  function handleSendPasswordCode(): Promise<boolean> {
    if (isSecurityActionBusy()) {
      return Promise.resolve(false)
    }
    passwordSubmitError.value = ''
    return passwordCode.sendCode()
  }

  function handleSendEmailCode(): Promise<boolean> {
    if (isSecurityActionBusy()) {
      return Promise.resolve(false)
    }
    emailSubmitError.value = ''
    return emailCode.sendCode()
  }

  async function handlePasswordSubmit(): Promise<boolean> {
    if (disposed || needsLogin.value || isSecurityActionBusy() || !authStore.isLoggedIn) {
      return false
    }

    passwordErrors.oldPassword = validateOldPassword(passwordForm.oldPassword) ?? ''
    passwordErrors.newPassword = validateNewPassword(passwordForm.newPassword) ?? ''
    passwordErrors.confirmPassword =
      validateConfirmNewPassword(passwordForm.newPassword, passwordForm.confirmPassword) ?? ''
    passwordErrors.verificationCode =
      validateSecurityVerificationCode(passwordForm.verificationCode) ?? ''

    const firstError =
      passwordErrors.oldPassword ||
      passwordErrors.newPassword ||
      passwordErrors.confirmPassword ||
      passwordErrors.verificationCode

    if (firstError) {
      uni.showToast({ title: firstError, icon: 'none' })
      return false
    }

    const sessionAtStart = getSessionSnapshot()
    const reqSeq = ++passwordSeq
    passwordSubmitting.value = true
    passwordSubmitError.value = ''

    try {
      await updateUserProfile(
        {
          oldPassword: passwordForm.oldPassword,
          newPassword: passwordForm.newPassword,
          verificationCode: passwordForm.verificationCode.trim(),
        },
        { silentError: true },
      )

      if (
        disposed ||
        reqSeq !== passwordSeq ||
        !isSameSession(sessionAtStart, getSessionSnapshot())
      ) {
        return false
      }

      clearPasswordFormState()
      authStore.logout()
      uni.showToast({
        title: '密码已修改，请使用新密码重新登录',
        icon: 'none',
      })

      const markNeedsLoginFallback = () => {
        if (!disposed) {
          needsLogin.value = true
        }
      }

      const targetLoginUrl = buildAuthPageUrl(LOGIN_PAGE_URL, MINE_TAB_URL)
      try {
        uni.redirectTo({
          url: targetLoginUrl,
          fail: () => {
            try {
              uni.reLaunch({
                url: targetLoginUrl,
                fail: markNeedsLoginFallback,
              })
            } catch {
              markNeedsLoginFallback()
            }
          },
        })
      } catch {
        try {
          uni.reLaunch({
            url: targetLoginUrl,
            fail: markNeedsLoginFallback,
          })
        } catch {
          markNeedsLoginFallback()
        }
      }
      return true
    } catch (error) {
      if (disposed || reqSeq !== passwordSeq || !authStore.isLoggedIn) {
        return false
      }
      const message = sanitizeUserSettingsError(error, '密码修改失败，请核对后重试')
      passwordSubmitError.value = message
      uni.showToast({ title: message, icon: 'none' })
      return false
    } finally {
      if (!disposed && reqSeq === passwordSeq) {
        passwordSubmitting.value = false
      }
    }
  }

  async function handleEmailSubmit(): Promise<boolean> {
    if (disposed || needsLogin.value || isSecurityActionBusy() || !authStore.isLoggedIn) {
      return false
    }

    emailErrors.newEmail = validateNewEmailForChange(emailForm.newEmail, currentEmail.value) ?? ''
    emailErrors.verificationCode =
      validateSecurityVerificationCode(emailForm.verificationCode) ?? ''

    const firstError = emailErrors.newEmail || emailErrors.verificationCode
    if (firstError) {
      uni.showToast({ title: firstError, icon: 'none' })
      return false
    }

    const sessionAtStart = getSessionSnapshot()
    const reqSeq = ++emailSeq
    emailSubmitting.value = true
    emailSubmitError.value = ''

    const nextEmail = emailForm.newEmail.trim()
    const code = emailForm.verificationCode.trim()

    try {
      await changeUserEmail(
        {
          newEmail: nextEmail,
          verificationCode: code,
        },
        { silentError: true },
      )

      if (disposed || reqSeq !== emailSeq || !isSameSession(sessionAtStart, getSessionSnapshot())) {
        return false
      }

      currentEmail.value = nextEmail
      const token = authStore.token.trim()
      if (authStore.loginUser) {
        authStore.setLoginUser({
          ...authStore.loginUser,
          token: token || authStore.loginUser.token,
          email: nextEmail,
        })
      } else if (token && loadedUserId !== null) {
        authStore.setLoginUser({
          token,
          userId: loadedUserId,
          username: username.value,
          email: nextEmail,
          avatar: null,
          nickname: null,
          bio: null,
          role: loadedRole,
        })
      }
      clearEmailFormState()
      uni.showToast({
        title: `已换绑为 ${nextEmail}`,
        icon: 'none',
      })
      return true
    } catch (error) {
      if (disposed || reqSeq !== emailSeq || !authStore.isLoggedIn) {
        return false
      }
      const message = sanitizeUserSettingsError(error, '换绑邮箱失败，请核对后重试')
      emailSubmitError.value = message
      uni.showToast({ title: message, icon: 'none' })
      return false
    } finally {
      if (!disposed && reqSeq === emailSeq) {
        emailSubmitting.value = false
      }
    }
  }

  function openDeletePanel(): void {
    if (isSecurityActionBusy()) {
      return
    }
    deletePassword.value = ''
    deleteError.value = ''
    deleteExpanded.value = true
  }

  function cancelDeletePanel(): void {
    if (deleting.value) {
      return
    }
    deleteExpanded.value = false
    deletePassword.value = ''
    deleteError.value = ''
  }

  function updateDeletePassword(value: string): void {
    deletePassword.value = value
    deleteError.value = ''
  }

  async function executeAccountDeletion(): Promise<boolean> {
    const sessionAtStart = getSessionSnapshot()
    if (disposed || !sessionAtStart) {
      return false
    }

    const reqSeq = ++deleteSeq
    const targetUserId = authStore.loginUser?.userId ?? loadedUserId ?? null
    deleting.value = true
    deleteError.value = ''

    try {
      await deleteAccount(deletePassword.value, { silentError: true })
      if (
        disposed ||
        reqSeq !== deleteSeq ||
        !isSameSession(sessionAtStart, getSessionSnapshot())
      ) {
        return false
      }

      authStore.logout()
      clearAccountLocalState(targetUserId)
      noteFilterStore.reset()
      noteFilterStore.markNotesDirty()

      uni.showToast({
        title: '账号已注销',
        icon: 'none',
      })

      const markNeedsLoginFallback = () => {
        if (!disposed) {
          needsLogin.value = true
        }
      }

      try {
        uni.reLaunch({
          url: DEFAULT_AUTH_REDIRECT,
          fail: markNeedsLoginFallback,
        })
      } catch {
        markNeedsLoginFallback()
      }
      return true
    } catch (error) {
      if (disposed || reqSeq !== deleteSeq || !authStore.isLoggedIn) {
        return false
      }
      const message = sanitizeUserSettingsError(error, '注销失败，请核对密码后重试')
      deleteError.value = message
      deleteExpanded.value = true
      uni.showToast({ title: message, icon: 'none' })
      return false
    } finally {
      if (!disposed && reqSeq === deleteSeq) {
        deleting.value = false
      }
    }
  }

  function handleConfirmDelete(): Promise<boolean> {
    if (disposed || needsLogin.value || isSecurityActionBusy() || !authStore.isLoggedIn) {
      return Promise.resolve(false)
    }

    const validationError = validateDeleteAccountPassword(deletePassword.value)
    if (validationError) {
      deleteExpanded.value = true
      deleteError.value = validationError
      uni.showToast({ title: validationError, icon: 'none' })
      return Promise.resolve(false)
    }

    deleteModalOpen = true
    return new Promise<boolean>((resolve) => {
      let settled = false
      const finish = (result: boolean) => {
        if (!settled) {
          settled = true
          resolve(result)
        }
      }

      try {
        uni.showModal({
          title: '确认注销账号',
          content: '该操作不可恢复，确认立即永久注销当前账号吗？',
          confirmText: '永久注销',
          cancelText: '取消',
          confirmColor: '#b53333',
          success: (res) => {
            deleteModalOpen = false
            if (!res.confirm || disposed) {
              finish(false)
              return
            }
            void executeAccountDeletion().then(finish)
          },
          fail: () => {
            deleteModalOpen = false
            finish(false)
          },
          complete: () => {
            deleteModalOpen = false
          },
        })
      } catch {
        deleteModalOpen = false
        finish(false)
      }
    })
  }

  function handleUnload(): void {
    if (disposed) {
      return
    }
    disposed = true
    deleteModalOpen = false
    profileSeq += 1
    passwordSeq += 1
    emailSeq += 1
    deleteSeq += 1
    passwordSubmitting.value = false
    emailSubmitting.value = false
    deleting.value = false
    passwordCode.reset()
    emailCode.reset()
  }

  if (getCurrentScope()) {
    onScopeDispose(handleUnload)
  }

  return {
    needsLogin,
    loading,
    loadError,
    username,
    currentEmail,
    hasSummaryIdentity,
    passwordForm,
    passwordErrors,
    passwordSubmitting,
    passwordSubmitError,
    passwordSendingCode: passwordCode.sendingCode,
    passwordCodeSent: passwordCode.codeSent,
    passwordCountdown: passwordCode.countdown,
    passwordIsCountingDown: passwordCode.isCountingDown,
    passwordSendDisabled: passwordCode.sendDisabled,
    passwordSendButtonText: passwordCode.buttonText,
    emailForm,
    emailErrors,
    emailSubmitting,
    emailSubmitError,
    emailSendingCode: emailCode.sendingCode,
    emailCodeSent: emailCode.codeSent,
    emailCountdown: emailCode.countdown,
    emailIsCountingDown: emailCode.isCountingDown,
    emailSendDisabled: emailCode.sendDisabled,
    emailSendButtonText: emailCode.buttonText,
    deleteExpanded,
    deletePassword,
    deleteError,
    deleting,
    handleLoad,
    handleShow,
    handleUnload,
    handleRequestLogin,
    handleGoBack,
    handleRetryLoad,
    updatePasswordField,
    updateEmailField,
    handleSendPasswordCode,
    handleSendEmailCode,
    handlePasswordSubmit,
    handleEmailSubmit,
    openDeletePanel,
    cancelDeletePanel,
    updateDeletePassword,
    handleConfirmDelete,
  }
}

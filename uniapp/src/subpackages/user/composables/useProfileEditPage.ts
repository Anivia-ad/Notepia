import { computed, getCurrentScope, onScopeDispose, reactive, ref } from 'vue'
import { getUserProfile } from '@/api/user'
import { updateUserProfile, uploadUserAvatar } from '@/api/userSettings'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import { LOGIN_PAGE_URL, buildAuthPageUrl } from '@/utils/authRedirect'
import { resolveAvatarUrl } from '@/utils/avatar'
import {
  BIO_MAX_LENGTH,
  NICKNAME_MAX_LENGTH,
  type ProfileFormSnapshot,
  getTrimmedLength,
  isProfileFormDirty,
  sanitizeUserSettingsError,
  validateBio,
  validateNickname,
} from '../utils/userValidation'

export const PROFILE_EDIT_PAGE_URL = '/subpackages/user/profile-edit'
const MINE_TAB_URL = '/pages/mine/index'
const NICKNAME_REVIEW_ERROR = '该微信昵称暂未通过安全校验，请修改后重试'

interface SessionSnapshot {
  token: string
  userId: number | null
}

export function useProfileEditPage() {
  const authStore = useAuthStore()
  const noteFilterStore = useNoteFilterStore()

  const needsLogin = ref(false)
  const loading = ref(false)
  const loadError = ref('')
  const submitting = ref(false)
  const submitError = ref('')

  const username = ref('')
  const email = ref('')
  const savedAvatarRaw = ref<string | null>(null)
  const pendingAvatarTempPath = ref('')
  const nicknameReviewFailed = ref(false)

  const form = reactive<ProfileFormSnapshot>({
    nickname: '',
    bio: '',
  })

  const fieldErrors = reactive<ProfileFormSnapshot>({
    nickname: '',
    bio: '',
  })

  const initialSnapshot = ref<ProfileFormSnapshot>({
    nickname: '',
    bio: '',
  })

  let disposed = false
  let initialized = false
  let modalOpen = false
  let activeSession: SessionSnapshot | null = null
  let loadedUserId: number | null = null
  let loadedRole = 0
  let loadSeq = 0
  let submitSeq = 0

  const nicknameLength = computed(() => getTrimmedLength(form.nickname))
  const bioLength = computed(() => getTrimmedLength(form.bio))
  const isNicknameOverLimit = computed(() => nicknameLength.value > NICKNAME_MAX_LENGTH)
  const isBioOverLimit = computed(() => bioLength.value > BIO_MAX_LENGTH)
  const hasPendingAvatar = computed(() => pendingAvatarTempPath.value.trim().length > 0)
  const avatarPreviewUrl = computed(() =>
    resolveAvatarUrl(
      pendingAvatarTempPath.value.trim() ||
        savedAvatarRaw.value ||
        authStore.loginUser?.avatar ||
        null,
    ),
  )
  const avatarInitial = computed(() => {
    const source = form.nickname.trim() || username.value.trim()
    const first = Array.from(source)[0] ?? ''
    return first ? first.toUpperCase() : '学'
  })
  const isDirty = computed(
    () => hasPendingAvatar.value || isProfileFormDirty(form, initialSnapshot.value),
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

  function resetState(): void {
    loadSeq += 1
    submitSeq += 1
    initialized = false
    loadedUserId = null
    loadedRole = 0
    loading.value = false
    loadError.value = ''
    submitting.value = false
    submitError.value = ''
    username.value = ''
    email.value = ''
    savedAvatarRaw.value = null
    pendingAvatarTempPath.value = ''
    nicknameReviewFailed.value = false
    form.nickname = ''
    form.bio = ''
    fieldErrors.nickname = ''
    fieldErrors.bio = ''
    initialSnapshot.value = { nickname: '', bio: '' }
    modalOpen = false
  }

  function navigateBackToMine(): void {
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

  async function loadProfile(): Promise<boolean> {
    const sessionAtStart = getSessionSnapshot()
    if (disposed || !sessionAtStart) {
      return false
    }

    const reqSeq = ++loadSeq
    loading.value = true
    loadError.value = ''

    try {
      const profile = await getUserProfile({ silentError: true })
      if (disposed || reqSeq !== loadSeq || !isSameSession(sessionAtStart, getSessionSnapshot())) {
        return false
      }

      const safeEmail = profile.email ?? ''
      loadedUserId = profile.userId
      loadedRole = profile.role
      username.value = profile.username
      email.value = safeEmail
      savedAvatarRaw.value = profile.avatar ?? authStore.loginUser?.avatar ?? null
      pendingAvatarTempPath.value = ''
      nicknameReviewFailed.value = false
      form.nickname = profile.nickname ?? ''
      form.bio = profile.bio ?? ''
      initialSnapshot.value = {
        nickname: form.nickname,
        bio: form.bio,
      }
      fieldErrors.nickname = ''
      fieldErrors.bio = ''
      submitError.value = ''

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
      if (reqSeq !== loadSeq) {
        return false
      }
      loadError.value = sanitizeUserSettingsError(error, '个人资料加载失败，请检查网络后重试')
      return false
    } finally {
      if (!disposed && reqSeq === loadSeq) {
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
      email.value = authStore.loginUser.email ?? ''
      savedAvatarRaw.value = authStore.loginUser.avatar ?? null
    }
    void loadProfile()
  }

  function handleLoad(): void {
    disposed = false
    resetState()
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
      resetState()
      activeSession = null
      return
    }

    needsLogin.value = false
    const currentSession = getSessionSnapshot()
    if (initialized && !isSameSession(activeSession, currentSession)) {
      resetState()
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
    }
  }

  function handleRequestLogin(): void {
    authStore.setPendingRedirect(PROFILE_EDIT_PAGE_URL)
    try {
      uni.navigateTo({
        url: buildAuthPageUrl(LOGIN_PAGE_URL, PROFILE_EDIT_PAGE_URL),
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

  function handleRetryLoad(): void {
    if (loading.value || !authStore.isLoggedIn) {
      return
    }
    void loadProfile()
  }

  function selectAvatar(filePath: string): void {
    if (disposed || loading.value || submitting.value) {
      return
    }
    const trimmed = typeof filePath === 'string' ? filePath.trim() : ''
    if (!trimmed) {
      return
    }
    pendingAvatarTempPath.value = trimmed
    submitError.value = ''
  }

  function updateNickname(value: string): void {
    if (submitting.value) {
      return
    }
    form.nickname = value
    nicknameReviewFailed.value = false
    fieldErrors.nickname = ''
    submitError.value = ''
  }

  function handleNicknameReview(passed: boolean): void {
    nicknameReviewFailed.value = !passed
    if (!passed) {
      fieldErrors.nickname = NICKNAME_REVIEW_ERROR
    } else if (fieldErrors.nickname === NICKNAME_REVIEW_ERROR) {
      fieldErrors.nickname = ''
    }
  }

  function updateBio(value: string): void {
    if (submitting.value) {
      return
    }
    form.bio = value
    fieldErrors.bio = ''
    submitError.value = ''
  }

  function validateForm(): boolean {
    if (nicknameReviewFailed.value) {
      fieldErrors.nickname = NICKNAME_REVIEW_ERROR
      uni.showToast({ title: NICKNAME_REVIEW_ERROR, icon: 'none' })
      return false
    }
    const nicknameError = validateNickname(form.nickname)
    const bioError = validateBio(form.bio)
    fieldErrors.nickname = nicknameError ?? ''
    fieldErrors.bio = bioError ?? ''
    const firstError = fieldErrors.nickname || fieldErrors.bio
    if (firstError) {
      uni.showToast({ title: firstError, icon: 'none' })
      return false
    }
    return true
  }

  function syncSessionUser(
    avatarValue: string | null,
    nicknameValue: string | null,
    bioValue: string | null,
  ): void {
    const token = authStore.token.trim()
    if (!token) {
      return
    }
    const existingUser = authStore.loginUser
    const resolvedUserId = existingUser?.userId ?? loadedUserId ?? 0
    authStore.setLoginUser({
      token,
      userId: resolvedUserId,
      username: existingUser?.username || username.value,
      email: existingUser?.email || email.value,
      avatar: avatarValue,
      nickname: nicknameValue,
      bio: bioValue,
      role: existingUser?.role ?? loadedRole,
    })
  }

  async function handleSubmit(): Promise<boolean> {
    if (
      disposed ||
      needsLogin.value ||
      loading.value ||
      Boolean(loadError.value) ||
      submitting.value ||
      modalOpen ||
      !authStore.isLoggedIn
    ) {
      return false
    }

    if (!validateForm()) {
      return false
    }

    const sessionAtStart = getSessionSnapshot()
    const reqSeq = ++submitSeq
    submitting.value = true
    submitError.value = ''

    const avatarTempPath = pendingAvatarTempPath.value.trim()
    const hasAvatarUpload = avatarTempPath.length > 0
    const trimmedNickname = form.nickname.trim()
    const trimmedBio = form.bio.trim()
    const hasProfileTextChanged = isProfileFormDirty(form, initialSnapshot.value)

    try {
      let latestAvatar = savedAvatarRaw.value ?? authStore.loginUser?.avatar ?? null

      if (hasAvatarUpload) {
        const uploaded = await uploadUserAvatar(avatarTempPath, { silentError: true })
        if (
          disposed ||
          reqSeq !== submitSeq ||
          !isSameSession(sessionAtStart, getSessionSnapshot())
        ) {
          return false
        }
        latestAvatar = uploaded.avatar
        savedAvatarRaw.value = uploaded.avatar
        pendingAvatarTempPath.value = ''
        syncSessionUser(
          uploaded.avatar,
          authStore.loginUser?.nickname ?? (initialSnapshot.value.nickname.trim() || null),
          authStore.loginUser?.bio ?? (initialSnapshot.value.bio.trim() || null),
        )
        noteFilterStore.markNotesDirty()
      }

      if (hasProfileTextChanged || !hasAvatarUpload) {
        await updateUserProfile(
          {
            nickname: trimmedNickname,
            bio: trimmedBio,
          },
          { silentError: true },
        )

        if (
          disposed ||
          reqSeq !== submitSeq ||
          !isSameSession(sessionAtStart, getSessionSnapshot())
        ) {
          return false
        }

        syncSessionUser(latestAvatar, trimmedNickname || null, trimmedBio || null)
        form.nickname = trimmedNickname
        form.bio = trimmedBio
        initialSnapshot.value = {
          nickname: trimmedNickname,
          bio: trimmedBio,
        }
        noteFilterStore.markNotesDirty()
      }

      uni.showToast({
        title: hasAvatarUpload && !hasProfileTextChanged ? '头像已更新' : '个人资料已更新',
        icon: 'none',
      })
      navigateBackToMine()
      return true
    } catch (error) {
      if (disposed || reqSeq !== submitSeq || !authStore.isLoggedIn) {
        return false
      }
      const message = sanitizeUserSettingsError(error, '个人资料更新失败，请稍后重试')
      submitError.value = message
      uni.showToast({ title: message, icon: 'none' })
      return false
    } finally {
      if (!disposed && reqSeq === submitSeq) {
        submitting.value = false
      }
    }
  }

  function handleCancel(): Promise<boolean> {
    if (disposed || submitting.value || modalOpen) {
      return Promise.resolve(false)
    }

    if (needsLogin.value || Boolean(loadError.value) || !isDirty.value) {
      navigateBackToMine()
      return Promise.resolve(true)
    }

    modalOpen = true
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
          title: '放弃修改',
          content: '当前有未保存的资料修改，确认放弃并返回吗？',
          confirmText: '放弃修改',
          cancelText: '继续编辑',
          confirmColor: '#b53333',
          success: (res) => {
            modalOpen = false
            if (!res.confirm || disposed) {
              finish(false)
              return
            }
            navigateBackToMine()
            finish(true)
          },
          fail: () => {
            modalOpen = false
            finish(false)
          },
          complete: () => {
            modalOpen = false
          },
        })
      } catch {
        modalOpen = false
        finish(false)
      }
    })
  }

  function handleUnload(): void {
    if (disposed) {
      return
    }
    disposed = true
    modalOpen = false
    loadSeq += 1
    submitSeq += 1
    submitting.value = false
    loading.value = false
  }

  if (getCurrentScope()) {
    onScopeDispose(handleUnload)
  }

  return {
    needsLogin,
    loading,
    loadError,
    submitting,
    submitError,
    username,
    email,
    avatarPreviewUrl,
    avatarInitial,
    hasPendingAvatar,
    form,
    fieldErrors,
    nicknameLength,
    bioLength,
    isNicknameOverLimit,
    isBioOverLimit,
    isDirty,
    handleLoad,
    handleShow,
    handleUnload,
    handleRequestLogin,
    handleRetryLoad,
    handleGoBack: navigateBackToMine,
    selectAvatar,
    updateNickname,
    handleNicknameReview,
    updateBio,
    handleSubmit,
    handleCancel,
  }
}

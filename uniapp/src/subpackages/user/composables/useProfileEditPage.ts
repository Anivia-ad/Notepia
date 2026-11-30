import { computed, getCurrentScope, onScopeDispose, reactive, ref, type ComputedRef, type Ref } from 'vue'
import { getUserProfile } from '@/api/user'
import { updateUserProfile, uploadUserAvatar } from '@/api/userSettings'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import type { UserProfile } from '@/types/user'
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

interface ProfileEditContext {
  authStore: ReturnType<typeof useAuthStore>
  noteFilterStore: ReturnType<typeof useNoteFilterStore>
  needsLogin: Ref<boolean>
  loading: Ref<boolean>
  loadError: Ref<string>
  submitting: Ref<boolean>
  submitError: Ref<string>
  username: Ref<string>
  email: Ref<string>
  savedAvatarRaw: Ref<string | null>
  pendingAvatarTempPath: Ref<string>
  nicknameReviewFailed: Ref<boolean>
  form: ProfileFormSnapshot
  fieldErrors: ProfileFormSnapshot
  initialSnapshot: Ref<ProfileFormSnapshot>
  loadErrorRef: Ref<string>
  isDirty: ComputedRef<boolean>
  disposed: boolean
  initialized: boolean
  modalOpen: boolean
  activeSession: SessionSnapshot | null
  loadedUserId: number | null
  loadedRole: number
  loadSeq: number
  submitSeq: number
}

function getProfileSessionSnapshot(ctx: ProfileEditContext): SessionSnapshot | null {
  if (!ctx.authStore.isLoggedIn) {
    return null
  }
  const uid = ctx.authStore.loginUser?.userId
  return {
    token: ctx.authStore.token.trim(),
    userId: typeof uid === 'number' && Number.isFinite(uid) ? uid : null,
  }
}

function isSameProfileSession(a: SessionSnapshot | null, b: SessionSnapshot | null): boolean {
  if (!a || !b) {
    return false
  }
  return a.token === b.token && (a.userId === null || b.userId === null || a.userId === b.userId)
}

function resetProfileEditState(ctx: ProfileEditContext): void {
  ctx.loadSeq += 1
  ctx.submitSeq += 1
  ctx.initialized = false
  ctx.loadedUserId = null
  ctx.loadedRole = 0
  ctx.loading.value = false
  ctx.loadError.value = ''
  ctx.submitting.value = false
  ctx.submitError.value = ''
  ctx.username.value = ''
  ctx.email.value = ''
  ctx.savedAvatarRaw.value = null
  ctx.pendingAvatarTempPath.value = ''
  ctx.nicknameReviewFailed.value = false
  ctx.form.nickname = ''
  ctx.form.bio = ''
  ctx.fieldErrors.nickname = ''
  ctx.fieldErrors.bio = ''
  ctx.initialSnapshot.value = { nickname: '', bio: '' }
  ctx.modalOpen = false
}

function navigateBackToMine(): void {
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

function backfillProfileToStore(
  ctx: ProfileEditContext,
  profile: UserProfile,
  safeEmail: string,
): void {
  const token = ctx.authStore.token.trim()
  const existingUser = ctx.authStore.loginUser
  const canBackfill = !existingUser || existingUser.userId === profile.userId
  if (!token || !canBackfill) {
    return
  }
  ctx.authStore.setLoginUser({
    token,
    userId: profile.userId,
    username: profile.username,
    email: safeEmail,
    avatar: profile.avatar ?? existingUser?.avatar ?? null,
    nickname: profile.nickname ?? null,
    bio: profile.bio ?? null,
    role: profile.role,
  })
}

function applyLoadedProfileData(ctx: ProfileEditContext, profile: UserProfile): void {
  const safeEmail = profile.email ?? ''
  ctx.loadedUserId = profile.userId
  ctx.loadedRole = profile.role
  ctx.username.value = profile.username
  ctx.email.value = safeEmail
  ctx.savedAvatarRaw.value = profile.avatar ?? ctx.authStore.loginUser?.avatar ?? null
  ctx.pendingAvatarTempPath.value = ''
  ctx.nicknameReviewFailed.value = false
  ctx.form.nickname = profile.nickname ?? ''
  ctx.form.bio = profile.bio ?? ''
  ctx.initialSnapshot.value = { nickname: ctx.form.nickname, bio: ctx.form.bio }
  ctx.fieldErrors.nickname = ''
  ctx.fieldErrors.bio = ''
  ctx.submitError.value = ''
  backfillProfileToStore(ctx, profile, safeEmail)
}

function isActiveProfileLoad(
  ctx: ProfileEditContext,
  reqSeq: number,
  sessionAtStart: SessionSnapshot,
): boolean {
  return (
    !ctx.disposed &&
    reqSeq === ctx.loadSeq &&
    isSameProfileSession(sessionAtStart, getProfileSessionSnapshot(ctx))
  )
}

function handleProfileLoadFailure(ctx: ProfileEditContext, reqSeq: number, error: unknown): void {
  if (ctx.disposed) {
    return
  }
  if (!ctx.authStore.isLoggedIn) {
    resetProfileEditState(ctx)
    ctx.activeSession = null
    ctx.needsLogin.value = true
    return
  }
  if (reqSeq === ctx.loadSeq) {
    ctx.loadError.value = sanitizeUserSettingsError(error, '个人资料加载失败，请检查网络后重试')
  }
}

async function loadProfileForEdit(ctx: ProfileEditContext): Promise<boolean> {
  const sessionAtStart = getProfileSessionSnapshot(ctx)
  if (ctx.disposed || !sessionAtStart) {
    return false
  }
  const reqSeq = ++ctx.loadSeq
  ctx.loading.value = true
  ctx.loadError.value = ''

  try {
    const profile = await getUserProfile({ silentError: true })
    if (!isActiveProfileLoad(ctx, reqSeq, sessionAtStart)) {
      return false
    }
    applyLoadedProfileData(ctx, profile)
    return true
  } catch (error) {
    handleProfileLoadFailure(ctx, reqSeq, error)
    return false
  } finally {
    if (!ctx.disposed && reqSeq === ctx.loadSeq) {
      ctx.loading.value = false
    }
  }
}

function initAuthenticatedProfileEdit(ctx: ProfileEditContext): void {
  if (ctx.disposed || ctx.initialized || !ctx.authStore.isLoggedIn) {
    return
  }
  ctx.initialized = true
  ctx.activeSession = getProfileSessionSnapshot(ctx)
  if (ctx.authStore.loginUser) {
    ctx.username.value = ctx.authStore.loginUser.username
    ctx.email.value = ctx.authStore.loginUser.email ?? ''
    ctx.savedAvatarRaw.value = ctx.authStore.loginUser.avatar ?? null
  }
  void loadProfileForEdit(ctx)
}

function handleProfileEditLoad(ctx: ProfileEditContext): void {
  ctx.disposed = false
  resetProfileEditState(ctx)
  ctx.authStore.hydrate()

  if (!ctx.authStore.isLoggedIn) {
    ctx.needsLogin.value = true
    ctx.activeSession = null
    return
  }
  ctx.needsLogin.value = false
  initAuthenticatedProfileEdit(ctx)
}

function syncProfileActiveSession(
  ctx: ProfileEditContext,
  currentSession: SessionSnapshot | null,
): void {
  if (ctx.initialized && !isSameProfileSession(ctx.activeSession, currentSession)) {
    resetProfileEditState(ctx)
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

function handleProfileEditShow(ctx: ProfileEditContext): void {
  if (ctx.disposed) {
    return
  }
  ctx.authStore.hydrate()

  if (!ctx.authStore.isLoggedIn) {
    ctx.needsLogin.value = true
    resetProfileEditState(ctx)
    ctx.activeSession = null
    return
  }

  ctx.needsLogin.value = false
  syncProfileActiveSession(ctx, getProfileSessionSnapshot(ctx))
  if (!ctx.initialized) {
    initAuthenticatedProfileEdit(ctx)
  }
}

function requestProfileEditLogin(ctx: ProfileEditContext): void {
  ctx.authStore.setPendingRedirect(PROFILE_EDIT_PAGE_URL)
  const onFail = () => {
    ctx.authStore.clearPendingRedirect()
    uni.showToast({ title: '暂时无法打开登录页，请稍后重试', icon: 'none' })
  }
  try {
    uni.navigateTo({ url: buildAuthPageUrl(LOGIN_PAGE_URL, PROFILE_EDIT_PAGE_URL), fail: onFail })
  } catch {
    onFail()
  }
}

function validateProfileEditForm(ctx: ProfileEditContext): boolean {
  if (ctx.nicknameReviewFailed.value) {
    ctx.fieldErrors.nickname = NICKNAME_REVIEW_ERROR
    uni.showToast({ title: NICKNAME_REVIEW_ERROR, icon: 'none' })
    return false
  }
  ctx.fieldErrors.nickname = validateNickname(ctx.form.nickname) ?? ''
  ctx.fieldErrors.bio = validateBio(ctx.form.bio) ?? ''
  const firstError = ctx.fieldErrors.nickname || ctx.fieldErrors.bio
  if (firstError) {
    uni.showToast({ title: firstError, icon: 'none' })
    return false
  }
  return true
}

function resolveFallbackSessionField(
  primary: string | null | undefined,
  fallback: string,
): string {
  return primary || fallback
}

function syncProfileSessionUser(
  ctx: ProfileEditContext,
  avatarValue: string | null,
  nicknameValue: string | null,
  bioValue: string | null,
): void {
  const token = ctx.authStore.token.trim()
  if (!token) {
    return
  }
  const existingUser = ctx.authStore.loginUser
  ctx.authStore.setLoginUser({
    token,
    userId: existingUser?.userId ?? ctx.loadedUserId ?? 0,
    username: resolveFallbackSessionField(existingUser?.username, ctx.username.value),
    email: resolveFallbackSessionField(existingUser?.email, ctx.email.value),
    avatar: avatarValue,
    nickname: nicknameValue,
    bio: bioValue,
    role: existingUser?.role ?? ctx.loadedRole,
  })
}

function isActiveSubmitSession(
  ctx: ProfileEditContext,
  reqSeq: number,
  sessionAtStart: SessionSnapshot | null,
): boolean {
  return (
    !ctx.disposed &&
    reqSeq === ctx.submitSeq &&
    isSameProfileSession(sessionAtStart, getProfileSessionSnapshot(ctx))
  )
}

async function uploadPendingProfileAvatar(
  ctx: ProfileEditContext,
  avatarTempPath: string,
  reqSeq: number,
  sessionAtStart: SessionSnapshot | null,
): Promise<string | null> {
  const uploaded = await uploadUserAvatar(avatarTempPath, { silentError: true })
  if (!isActiveSubmitSession(ctx, reqSeq, sessionAtStart)) {
    return null
  }
  ctx.savedAvatarRaw.value = uploaded.avatar
  ctx.pendingAvatarTempPath.value = ''
  syncProfileSessionUser(
    ctx,
    uploaded.avatar,
    ctx.authStore.loginUser?.nickname ?? (ctx.initialSnapshot.value.nickname.trim() || null),
    ctx.authStore.loginUser?.bio ?? (ctx.initialSnapshot.value.bio.trim() || null),
  )
  ctx.noteFilterStore.markNotesDirty()
  return uploaded.avatar
}

async function submitProfileTextUpdate(
  ctx: ProfileEditContext,
  latestAvatar: string | null,
  reqSeq: number,
  sessionAtStart: SessionSnapshot | null,
): Promise<boolean> {
  const trimmedNickname = ctx.form.nickname.trim()
  const trimmedBio = ctx.form.bio.trim()
  await updateUserProfile({ nickname: trimmedNickname, bio: trimmedBio }, { silentError: true })
  if (!isActiveSubmitSession(ctx, reqSeq, sessionAtStart)) {
    return false
  }
  syncProfileSessionUser(ctx, latestAvatar, trimmedNickname || null, trimmedBio || null)
  ctx.form.nickname = trimmedNickname
  ctx.form.bio = trimmedBio
  ctx.initialSnapshot.value = { nickname: trimmedNickname, bio: trimmedBio }
  ctx.noteFilterStore.markNotesDirty()
  return true
}

function canSubmitProfileEdit(ctx: ProfileEditContext): boolean {
  return (
    !ctx.disposed &&
    !ctx.needsLogin.value &&
    !ctx.loading.value &&
    !ctx.loadError.value &&
    !ctx.submitting.value &&
    !ctx.modalOpen &&
    ctx.authStore.isLoggedIn
  )
}

function handleProfileEditSubmitError(
  ctx: ProfileEditContext,
  reqSeq: number,
  error: unknown,
): void {
  if (ctx.disposed || reqSeq !== ctx.submitSeq) {
    return
  }
  if (!ctx.authStore.isLoggedIn) {
    resetProfileEditState(ctx)
    ctx.activeSession = null
    ctx.needsLogin.value = true
    return
  }
  const message = sanitizeUserSettingsError(error, '个人资料更新失败，请稍后重试')
  ctx.submitError.value = message
  uni.showToast({ title: message, icon: 'none' })
}

async function resolveAvatarForProfileSubmit(
  ctx: ProfileEditContext,
  avatarTempPath: string,
  reqSeq: number,
  sessionAtStart: SessionSnapshot | null,
): Promise<string | null> {
  if (!avatarTempPath) {
    return ctx.savedAvatarRaw.value ?? ctx.authStore.loginUser?.avatar ?? null
  }
  return uploadPendingProfileAvatar(ctx, avatarTempPath, reqSeq, sessionAtStart)
}

async function runProfileMutations(
  ctx: ProfileEditContext,
  reqSeq: number,
  sessionAtStart: SessionSnapshot | null,
): Promise<boolean> {
  const avatarTempPath = ctx.pendingAvatarTempPath.value.trim()
  const hasAvatarUpload = avatarTempPath.length > 0
  const hasProfileTextChanged = isProfileFormDirty(ctx.form, ctx.initialSnapshot.value)

  const latestAvatar = await resolveAvatarForProfileSubmit(
    ctx,
    avatarTempPath,
    reqSeq,
    sessionAtStart,
  )
  if (hasAvatarUpload && !latestAvatar) {
    return false
  }

  if (hasProfileTextChanged || !hasAvatarUpload) {
    const textSaved = await submitProfileTextUpdate(ctx, latestAvatar, reqSeq, sessionAtStart)
    if (!textSaved) {
      return false
    }
  }

  const toastTitle = hasAvatarUpload && !hasProfileTextChanged ? '头像已更新' : '个人资料已更新'
  uni.showToast({ title: toastTitle, icon: 'none' })
  navigateBackToMine()
  return true
}

async function executeProfileEditSubmit(ctx: ProfileEditContext): Promise<boolean> {
  if (!canSubmitProfileEdit(ctx) || !validateProfileEditForm(ctx)) {
    return false
  }

  const sessionAtStart = getProfileSessionSnapshot(ctx)
  const reqSeq = ++ctx.submitSeq
  ctx.submitting.value = true
  ctx.submitError.value = ''

  try {
    return await runProfileMutations(ctx, reqSeq, sessionAtStart)
  } catch (error) {
    handleProfileEditSubmitError(ctx, reqSeq, error)
    return false
  } finally {
    if (!ctx.disposed && reqSeq === ctx.submitSeq) {
      ctx.submitting.value = false
    }
  }
}

function openDiscardChangesModal(
  ctx: ProfileEditContext,
  resolve: (result: boolean) => void,
): void {
  let settled = false
  const finish = (result: boolean) => {
    if (!settled) {
      settled = true
      resolve(result)
    }
  }
  const release = () => {
    ctx.modalOpen = false
  }

  try {
    uni.showModal({
      title: '放弃修改',
      content: '当前有未保存的资料修改，确认放弃并返回吗？',
      confirmText: '放弃修改',
      cancelText: '继续编辑',
      confirmColor: '#b53333',
      success: (res) => {
        release()
        if (!res.confirm || ctx.disposed) {
          finish(false)
          return
        }
        navigateBackToMine()
        finish(true)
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
}

function executeProfileEditCancel(ctx: ProfileEditContext): Promise<boolean> {
  if (ctx.disposed || ctx.submitting.value || ctx.modalOpen) {
    return Promise.resolve(false)
  }
  if (ctx.needsLogin.value || Boolean(ctx.loadError.value) || !ctx.isDirty.value) {
    navigateBackToMine()
    return Promise.resolve(true)
  }

  ctx.modalOpen = true
  return new Promise<boolean>((resolve) => openDiscardChangesModal(ctx, resolve))
}

function resolveProfileAvatarPreview(ctx: ProfileEditContext): string {
  return resolveAvatarUrl(
    ctx.pendingAvatarTempPath.value.trim() ||
      ctx.savedAvatarRaw.value ||
      ctx.authStore.loginUser?.avatar ||
      null,
  )
}

function resolveProfileAvatarInitial(nickname: string, username: string): string {
  const source = nickname.trim() || username.trim()
  const first = Array.from(source)[0] ?? ''
  return first ? first.toUpperCase() : '学'
}

function handleProfileEditUnload(ctx: ProfileEditContext): void {
  if (ctx.disposed) {
    return
  }
  ctx.disposed = true
  ctx.modalOpen = false
  ctx.loadSeq += 1
  ctx.submitSeq += 1
  ctx.submitting.value = false
  ctx.loading.value = false
}

function applyNicknameReviewResult(ctx: ProfileEditContext, passed: boolean): void {
  ctx.nicknameReviewFailed.value = !passed
  if (!passed) {
    ctx.fieldErrors.nickname = NICKNAME_REVIEW_ERROR
  } else if (ctx.fieldErrors.nickname === NICKNAME_REVIEW_ERROR) {
    ctx.fieldErrors.nickname = ''
  }
}

function checkProfileEditDirty(
  hasPendingAvatar: boolean,
  form: ProfileFormSnapshot,
  initialSnapshot: ProfileFormSnapshot,
): boolean {
  return hasPendingAvatar || isProfileFormDirty(form, initialSnapshot)
}

function retryProfileEditLoad(ctx: ProfileEditContext): void {
  if (!ctx.loading.value && ctx.authStore.isLoggedIn) {
    void loadProfileForEdit(ctx)
  }
}

function selectPendingAvatarFile(ctx: ProfileEditContext, filePath: string): void {
  const trimmed = typeof filePath === 'string' ? filePath.trim() : ''
  if (!ctx.disposed && !ctx.loading.value && !ctx.submitting.value && trimmed) {
    ctx.pendingAvatarTempPath.value = trimmed
    ctx.submitError.value = ''
  }
}

function updateProfileNicknameField(ctx: ProfileEditContext, value: string): void {
  if (!ctx.submitting.value) {
    ctx.form.nickname = value
    ctx.nicknameReviewFailed.value = false
    ctx.fieldErrors.nickname = ''
    ctx.submitError.value = ''
  }
}

function updateProfileBioField(ctx: ProfileEditContext, value: string): void {
  if (!ctx.submitting.value) {
    ctx.form.bio = value
    ctx.fieldErrors.bio = ''
    ctx.submitError.value = ''
  }
}

export function useProfileEditPage() {
  const loadError = ref('')
  const username = ref('')
  const savedAvatarRaw = ref<string | null>(null)
  const pendingAvatarTempPath = ref('')
  const form = reactive<ProfileFormSnapshot>({ nickname: '', bio: '' })
  const initialSnapshot = ref<ProfileFormSnapshot>({ nickname: '', bio: '' })

  const hasPendingAvatar = computed(() => pendingAvatarTempPath.value.trim().length > 0)
  const isDirty = computed(() =>
    checkProfileEditDirty(hasPendingAvatar.value, form, initialSnapshot.value),
  )

  const ctx: ProfileEditContext = {
    authStore: useAuthStore(),
    noteFilterStore: useNoteFilterStore(),
    needsLogin: ref(false),
    loading: ref(false),
    loadError,
    submitting: ref(false),
    submitError: ref(''),
    username,
    email: ref(''),
    savedAvatarRaw,
    pendingAvatarTempPath,
    nicknameReviewFailed: ref(false),
    form,
    fieldErrors: reactive<ProfileFormSnapshot>({ nickname: '', bio: '' }),
    initialSnapshot,
    loadErrorRef: loadError,
    isDirty,
    disposed: false,
    initialized: false,
    modalOpen: false,
    activeSession: null,
    loadedUserId: null,
    loadedRole: 0,
    loadSeq: 0,
    submitSeq: 0,
  }

  const nicknameLength = computed(() => getTrimmedLength(form.nickname))
  const bioLength = computed(() => getTrimmedLength(form.bio))
  const isNicknameOverLimit = computed(() => nicknameLength.value > NICKNAME_MAX_LENGTH)
  const isBioOverLimit = computed(() => bioLength.value > BIO_MAX_LENGTH)
  const avatarPreviewUrl = computed(() => resolveProfileAvatarPreview(ctx))
  const avatarInitial = computed(() => resolveProfileAvatarInitial(form.nickname, username.value))

  if (getCurrentScope()) {
    onScopeDispose(() => handleProfileEditUnload(ctx))
  }

  return {
    needsLogin: ctx.needsLogin,
    loading: ctx.loading,
    loadError,
    submitting: ctx.submitting,
    submitError: ctx.submitError,
    username,
    email: ctx.email,
    avatarPreviewUrl,
    avatarInitial,
    hasPendingAvatar,
    form,
    fieldErrors: ctx.fieldErrors,
    nicknameLength,
    bioLength,
    isNicknameOverLimit,
    isBioOverLimit,
    isDirty,
    handleLoad: () => handleProfileEditLoad(ctx),
    handleShow: () => handleProfileEditShow(ctx),
    handleUnload: () => handleProfileEditUnload(ctx),
    handleRequestLogin: () => requestProfileEditLogin(ctx),
    handleRetryLoad: () => retryProfileEditLoad(ctx),
    handleGoBack: navigateBackToMine,
    selectAvatar: (filePath: string) => selectPendingAvatarFile(ctx, filePath),
    updateNickname: (value: string) => updateProfileNicknameField(ctx, value),
    handleNicknameReview: (passed: boolean) => applyNicknameReviewResult(ctx, passed),
    updateBio: (value: string) => updateProfileBioField(ctx, value),
    handleSubmit: () => executeProfileEditSubmit(ctx),
    handleCancel: () => executeProfileEditCancel(ctx),
  }
}

import { computed, getCurrentScope, onScopeDispose, ref, type ComputedRef, type Ref } from 'vue'
import { deleteNote } from '@/api/note'
import { getUserNotes, getUserProfile, getUserStats } from '@/api/user'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import type { NoteListItem } from '@/types/note'
import type { MyNoteCourseOption, UserProfile, UserStats } from '@/types/user'
import {
  DEFAULT_AUTH_REDIRECT,
  LOGIN_PAGE_URL,
  REGISTER_PAGE_URL,
  buildAuthPageUrl,
} from '@/utils/authRedirect'
import { resolveAvatarUrl } from '@/utils/avatar'
import { buildNoteEditorUrl, isValidPositiveId, NOTE_DETAIL_PAGE_URL } from '@/utils/navigation'

export const MINE_PAGE_URL = '/pages/mine/index'
export const PROFILE_EDIT_PAGE_URL = '/subpackages/user/profile-edit'
export const SECURITY_PAGE_URL = '/subpackages/user/security'
export const STATS_PAGE_URL = '/subpackages/user/stats'
export const MINE_NAVIGATE_LOCK_MS = 1000

const FORBIDDEN_TECHNICAL_PATTERN =
  /(?:BUSINESS_ERROR|\b401\b|\b403\b|\b500\b|ECONNABORTED|Network Error|errMsg|ArrayBuffer|\bNaN\b)/i

function sanitizeMineErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) {
    return fallback
  }
  const trimmed = error.message.trim()
  if (!trimmed || FORBIDDEN_TECHNICAL_PATTERN.test(trimmed)) {
    return fallback
  }
  return trimmed
}

interface SessionSnapshot {
  token: string
  userId: number | null
}

interface MinePageContext {
  authStore: ReturnType<typeof useAuthStore>
  noteFilterStore: ReturnType<typeof useNoteFilterStore>
  profile: Ref<UserProfile | null>
  profileLoading: Ref<boolean>
  profileError: Ref<string>
  stats: Ref<UserStats | null>
  statsLoading: Ref<boolean>
  statsError: Ref<string>
  myNotes: Ref<NoteListItem[]>
  notesLoading: Ref<boolean>
  notesError: Ref<string>
  notesInitialized: Ref<boolean>
  selectedCourseId: Ref<number | null>
  selectedCourseFallbackName: Ref<string>
  cachedCourseList: Ref<MyNoteCourseOption[]>
  cachedTotalNotes: Ref<number>
  deletingNoteId: Ref<number | null>
  studentUsername: ComputedRef<string>
  studentDisplayName: ComputedRef<string>
  disposed: boolean
  isNavigating: boolean
  deleteModalOpen: boolean
  navTimer: ReturnType<typeof setTimeout> | undefined
  hasLoadedOnce: boolean
  activeSession: SessionSnapshot | null
  profileSeq: number
  statsSeq: number
  notesSeq: number
  cacheSeq: number
}

function resolveNoteCourseLabel(note: NoteListItem, courseId: number): string {
  const name = typeof note.courseName === 'string' ? note.courseName.trim() : ''
  return name || `课程 #${courseId}`
}

function accumulateCourseOption(courseMap: Map<number, MyNoteCourseOption>, note: NoteListItem): void {
  if (!isValidPositiveId(note.courseId)) {
    return
  }
  const existing = courseMap.get(note.courseId)
  if (existing) {
    existing.count += 1
    return
  }
  courseMap.set(note.courseId, {
    courseId: note.courseId,
    courseName: resolveNoteCourseLabel(note, note.courseId),
    count: 1,
  })
}

function buildCourseOptionsFromNotes(notes: NoteListItem[]): MyNoteCourseOption[] {
  const courseMap = new Map<number, MyNoteCourseOption>()
  for (const note of notes) {
    accumulateCourseOption(courseMap, note)
  }
  return Array.from(courseMap.values()).sort(
    (a, b) => b.count - a.count || (a.courseId ?? 0) - (b.courseId ?? 0),
  )
}

function resolveStudentBio(ctx: MinePageContext): string | null {
  if (ctx.profile.value && ctx.profile.value.bio !== undefined) {
    return ctx.profile.value.bio
  }
  return ctx.authStore.loginUser?.bio ?? null
}

function resolveStudentDisplayName(ctx: MinePageContext): string {
  const profileNickname = ctx.profile.value?.nickname?.trim()
  if (profileNickname) {
    return profileNickname
  }
  const authNickname = ctx.authStore.loginUser?.nickname?.trim()
  if (authNickname) {
    return authNickname
  }
  return ctx.studentUsername.value.trim() || '已登录同学'
}

function buildCoursePickerOptions(ctx: MinePageContext): MyNoteCourseOption[] {
  const base: MyNoteCourseOption[] = [
    { courseId: null, courseName: '全部课程', count: ctx.cachedTotalNotes.value },
    ...ctx.cachedCourseList.value,
  ]
  const activeId = ctx.selectedCourseId.value
  if (activeId !== null && !ctx.cachedCourseList.value.some((item) => item.courseId === activeId)) {
    base.push({
      courseId: activeId,
      courseName: ctx.selectedCourseFallbackName.value || `课程 #${activeId}`,
      count: 0,
    })
  }
  return base
}

function clearMineNavTimer(ctx: MinePageContext): void {
  if (ctx.navTimer !== undefined) {
    clearTimeout(ctx.navTimer)
    ctx.navTimer = undefined
  }
}

function releaseMineNavLock(ctx: MinePageContext): void {
  clearMineNavTimer(ctx)
  ctx.isNavigating = false
}

function getMineSessionSnapshot(ctx: MinePageContext): SessionSnapshot | null {
  if (!ctx.authStore.isLoggedIn) {
    return null
  }
  const uid = ctx.authStore.loginUser?.userId
  return {
    token: ctx.authStore.token.trim(),
    userId: typeof uid === 'number' && Number.isFinite(uid) ? uid : null,
  }
}

function isSameMineSession(a: SessionSnapshot | null, b: SessionSnapshot | null): boolean {
  if (!a || !b) {
    return false
  }
  return a.token === b.token && (a.userId === null || b.userId === null || a.userId === b.userId)
}

function resetMineRuntimeState(ctx: MinePageContext): void {
  ctx.profileSeq += 1
  ctx.statsSeq += 1
  ctx.notesSeq += 1
  ctx.cacheSeq += 1
  ctx.profile.value = null
  ctx.profileLoading.value = false
  ctx.profileError.value = ''
  ctx.stats.value = null
  ctx.statsLoading.value = false
  ctx.statsError.value = ''
  ctx.myNotes.value = []
  ctx.notesLoading.value = false
  ctx.notesError.value = ''
  ctx.notesInitialized.value = false
  ctx.selectedCourseId.value = null
  ctx.selectedCourseFallbackName.value = ''
  ctx.cachedCourseList.value = []
  ctx.cachedTotalNotes.value = 0
  ctx.deletingNoteId.value = null
  ctx.deleteModalOpen = false
  ctx.hasLoadedOnce = false
  ctx.activeSession = null
}

function updateMineCourseCache(ctx: MinePageContext, allNotes: NoteListItem[]): void {
  ctx.cachedTotalNotes.value = allNotes.length
  ctx.cachedCourseList.value = buildCourseOptionsFromNotes(allNotes)
}

function syncLocalAuthToProfile(ctx: MinePageContext): void {
  const loginUser = ctx.authStore.loginUser
  if (!loginUser || !ctx.profile.value || ctx.profile.value.userId !== loginUser.userId) {
    return
  }
  ctx.profile.value = {
    ...ctx.profile.value,
    username: loginUser.username,
    email: loginUser.email ?? '',
    avatar: loginUser.avatar !== undefined ? loginUser.avatar : ctx.profile.value.avatar,
    nickname: loginUser.nickname ?? null,
    bio: loginUser.bio !== undefined ? loginUser.bio : ctx.profile.value.bio,
  }
}

function applyLoadedMineProfile(ctx: MinePageContext, data: UserProfile): void {
  ctx.profile.value = data
  const token = ctx.authStore.token.trim()
  const canBackfill = !ctx.authStore.loginUser || ctx.authStore.loginUser.userId === data.userId
  if (!token || !canBackfill) {
    return
  }
  ctx.authStore.setLoginUser({
    token,
    userId: data.userId,
    username: data.username,
    email: data.email ?? '',
    avatar: data.avatar ?? ctx.authStore.loginUser?.avatar ?? null,
    nickname: data.nickname ?? null,
    bio: data.bio ?? null,
    role: data.role,
  })
}

async function runMineSectionFetch(
  ctx: MinePageContext,
  getSeq: () => number,
  nextSeq: () => number,
  loadingRef: Ref<boolean>,
  errorRef: Ref<string>,
  fallbackError: string,
  task: () => Promise<void>,
): Promise<void> {
  const sessionAtStart = getMineSessionSnapshot(ctx)
  if (ctx.disposed || !sessionAtStart) {
    return
  }
  const reqSeq = nextSeq()
  loadingRef.value = true
  errorRef.value = ''

  try {
    await task()
  } catch (error) {
    if (ctx.disposed) {
      return
    }
    if (!ctx.authStore.isLoggedIn) {
      resetMineRuntimeState(ctx)
      return
    }
    if (reqSeq === getSeq()) {
      errorRef.value = sanitizeMineErrorMessage(error, fallbackError)
    }
  } finally {
    if (!ctx.disposed && reqSeq === getSeq()) {
      loadingRef.value = false
    }
  }
}

function isActiveMineResult(
  ctx: MinePageContext,
  reqSeq: number,
  currentSeq: number,
  sessionAtStart: SessionSnapshot,
): boolean {
  return (
    !ctx.disposed &&
    reqSeq === currentSeq &&
    isSameMineSession(sessionAtStart, getMineSessionSnapshot(ctx))
  )
}

function loadMineProfile(ctx: MinePageContext): Promise<void> {
  const sessionAtStart = getMineSessionSnapshot(ctx)
  if (!sessionAtStart) {
    return Promise.resolve()
  }
  let capturedSeq = 0
  return runMineSectionFetch(
    ctx,
    () => ctx.profileSeq,
    () => {
      capturedSeq = ++ctx.profileSeq
      return capturedSeq
    },
    ctx.profileLoading,
    ctx.profileError,
    '个人资料同步失败',
    async () => {
      const data = await getUserProfile({ silentError: true })
      if (isActiveMineResult(ctx, capturedSeq, ctx.profileSeq, sessionAtStart)) {
        applyLoadedMineProfile(ctx, data)
      }
    },
  )
}

function loadMineStats(ctx: MinePageContext): Promise<void> {
  const sessionAtStart = getMineSessionSnapshot(ctx)
  if (!sessionAtStart) {
    return Promise.resolve()
  }
  let capturedSeq = 0
  return runMineSectionFetch(
    ctx,
    () => ctx.statsSeq,
    () => {
      capturedSeq = ++ctx.statsSeq
      return capturedSeq
    },
    ctx.statsLoading,
    ctx.statsError,
    '学习概览加载失败',
    async () => {
      const data = await getUserStats({ silentError: true })
      if (!isActiveMineResult(ctx, capturedSeq, ctx.statsSeq, sessionAtStart)) {
        return
      }
      ctx.stats.value = {
        totalNotes: typeof data?.totalNotes === 'number' ? data.totalNotes : 0,
        totalViews: typeof data?.totalViews === 'number' ? data.totalViews : 0,
      }
    },
  )
}

function loadMineNotes(ctx: MinePageContext, courseId = ctx.selectedCourseId.value): Promise<void> {
  const sessionAtStart = getMineSessionSnapshot(ctx)
  if (!sessionAtStart) {
    return Promise.resolve()
  }
  let capturedSeq = 0
  return runMineSectionFetch(
    ctx,
    () => ctx.notesSeq,
    () => {
      capturedSeq = ++ctx.notesSeq
      return capturedSeq
    },
    ctx.notesLoading,
    ctx.notesError,
    '我的笔记加载失败，请检查网络后重试',
    async () => {
      const list = await getUserNotes(courseId !== null ? { courseId } : undefined, {
        silentError: true,
      })
      if (!isActiveMineResult(ctx, capturedSeq, ctx.notesSeq, sessionAtStart)) {
        return
      }
      const safeList = Array.isArray(list) ? list : []
      ctx.myNotes.value = safeList
      ctx.notesInitialized.value = true
      if (courseId === null) {
        updateMineCourseCache(ctx, safeList)
      }
    },
  )
}

async function refreshMineCourseCache(ctx: MinePageContext): Promise<void> {
  const sessionAtStart = getMineSessionSnapshot(ctx)
  if (ctx.disposed || !sessionAtStart) {
    return
  }
  const reqSeq = ++ctx.cacheSeq
  try {
    const list = await getUserNotes(undefined, { silentError: true })
    if (isActiveMineResult(ctx, reqSeq, ctx.cacheSeq, sessionAtStart) && Array.isArray(list)) {
      updateMineCourseCache(ctx, list)
    }
  } catch {
    // 保留既有全量选项缓存，不中断主列表渲染
  }
}

async function refreshAllMineSections(ctx: MinePageContext): Promise<void> {
  if (ctx.disposed || !ctx.authStore.isLoggedIn) {
    return
  }
  const activeCourse = ctx.selectedCourseId.value
  const tasks: Promise<unknown>[] = [
    loadMineProfile(ctx),
    loadMineStats(ctx),
    loadMineNotes(ctx, activeCourse),
  ]
  if (activeCourse !== null) {
    tasks.push(refreshMineCourseCache(ctx))
  }
  await Promise.allSettled(tasks)
}

function runMineLockedNavigation(
  ctx: MinePageContext,
  invoke: (done: () => void) => void,
): boolean {
  if (ctx.isNavigating) {
    return false
  }
  ctx.isNavigating = true
  let released = false
  const done = () => {
    if (released) {
      return
    }
    released = true
    releaseMineNavLock(ctx)
  }

  ctx.navTimer = setTimeout(done, MINE_NAVIGATE_LOCK_MS)
  try {
    invoke(done)
    return true
  } catch {
    done()
    return false
  }
}

function navigateMineWithLock(ctx: MinePageContext, url: string): boolean {
  return runMineLockedNavigation(ctx, (done) => {
    uni.navigateTo({ url, fail: done, complete: done })
  })
}

function hasSessionChanged(
  ctx: MinePageContext,
  currentSession: SessionSnapshot | null,
): boolean {
  if (ctx.activeSession !== null && !isSameMineSession(ctx.activeSession, currentSession)) {
    return true
  }
  return Boolean(
    ctx.profile.value !== null &&
    currentSession?.userId !== null &&
    ctx.profile.value.userId !== currentSession?.userId,
  )
}

function handleMinePageShow(ctx: MinePageContext): void {
  releaseMineNavLock(ctx)
  ctx.authStore.hydrate()

  if (!ctx.authStore.isLoggedIn) {
    ctx.noteFilterStore.consumeMineDirty()
    resetMineRuntimeState(ctx)
    return
  }

  const currentSession = getMineSessionSnapshot(ctx)
  const sessionChanged = hasSessionChanged(ctx, currentSession)
  if (sessionChanged) {
    resetMineRuntimeState(ctx)
  } else {
    syncLocalAuthToProfile(ctx)
  }

  const mineDirty = ctx.noteFilterStore.consumeMineDirty()
  const shouldRefresh = !ctx.hasLoadedOnce || mineDirty || sessionChanged || ctx.activeSession === null
  ctx.activeSession = currentSession

  if (shouldRefresh) {
    ctx.hasLoadedOnce = true
    void refreshAllMineSections(ctx)
  }
}

function selectMineCourse(ctx: MinePageContext, courseId: number | null): void {
  if (ctx.notesLoading.value || ctx.deletingNoteId.value !== null || !ctx.authStore.isLoggedIn) {
    return
  }
  if (courseId === ctx.selectedCourseId.value && !ctx.notesError.value) {
    return
  }
  if (courseId !== ctx.selectedCourseId.value) {
    ctx.myNotes.value = []
    ctx.notesError.value = ''
    ctx.notesInitialized.value = false
  }
  const matched =
    courseId !== null ? ctx.cachedCourseList.value.find((item) => item.courseId === courseId) : null
  ctx.selectedCourseFallbackName.value = matched?.courseName || ''
  ctx.selectedCourseId.value = courseId
  void loadMineNotes(ctx, courseId)
}

function applyOptimisticNoteDeletion(ctx: MinePageContext, note: NoteListItem): void {
  ctx.myNotes.value = ctx.myNotes.value.filter((item) => item.id !== note.id)
  ctx.cachedTotalNotes.value = Math.max(0, ctx.cachedTotalNotes.value - 1)
  ctx.cachedCourseList.value = ctx.cachedCourseList.value
    .map((item) =>
      item.courseId === note.courseId ? { ...item, count: Math.max(0, item.count - 1) } : item,
    )
    .filter((item) => item.count > 0 || item.courseId === ctx.selectedCourseId.value)

  if (ctx.stats.value) {
    ctx.stats.value = { ...ctx.stats.value, totalNotes: Math.max(0, ctx.stats.value.totalNotes - 1) }
  }
}

async function executeMineDeleteNote(ctx: MinePageContext, note: NoteListItem): Promise<boolean> {
  const sessionAtStart = getMineSessionSnapshot(ctx)
  if (ctx.disposed || !sessionAtStart) {
    return false
  }

  ctx.deletingNoteId.value = note.id
  try {
    await deleteNote(note.id, { silentError: true })
    if (ctx.disposed || !isSameMineSession(sessionAtStart, getMineSessionSnapshot(ctx))) {
      return false
    }

    applyOptimisticNoteDeletion(ctx, note)
    ctx.noteFilterStore.markNotesDirty({ includeMine: false })
    uni.showToast({ title: '已删除笔记', icon: 'none' })

    const activeCourse = ctx.selectedCourseId.value
    const tasks: Promise<unknown>[] = [loadMineStats(ctx), loadMineNotes(ctx, activeCourse)]
    if (activeCourse !== null) {
      tasks.push(refreshMineCourseCache(ctx))
    }
    await Promise.allSettled(tasks)
    return true
  } catch (error) {
    if (ctx.disposed) {
      return false
    }
    if (!ctx.authStore.isLoggedIn) {
      resetMineRuntimeState(ctx)
      return false
    }
    uni.showToast({
      title: sanitizeMineErrorMessage(error, '删除笔记失败，请稍后重试'),
      icon: 'none',
    })
    return false
  } finally {
    if (!ctx.disposed) {
      ctx.deletingNoteId.value = null
    }
  }
}

function openMineDeleteModal(ctx: MinePageContext, note: NoteListItem): Promise<boolean> {
  if (
    ctx.disposed ||
    ctx.deletingNoteId.value !== null ||
    ctx.deleteModalOpen ||
    !ctx.authStore.isLoggedIn
  ) {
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
        title: '删除笔记',
        content: `确定要删除《${note.title}》吗？删除后该笔记及关联评论将无法恢复。`,
        confirmText: '确认删除',
        cancelText: '保留',
        confirmColor: '#b53333',
        success: (res) => {
          release()
          if (!res.confirm || ctx.disposed) {
            finish(false)
            return
          }
          void executeMineDeleteNote(ctx, note).then(finish)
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

function openMineLogoutModal(ctx: MinePageContext): void {
  uni.showModal({
    title: '退出登录',
    content: '确认退出当前账号吗？退出后仍可继续匿名浏览课程与笔记。',
    confirmText: '退出登录',
    cancelText: '取消',
    confirmColor: '#c96442',
    success: (res) => {
      if (!res.confirm) {
        return
      }
      ctx.authStore.logout()
      resetMineRuntimeState(ctx)
      uni.showToast({ title: '已退出登录', icon: 'none' })
    },
  })
}

function resolveStudentUsername(ctx: MinePageContext): string {
  return ctx.profile.value?.username || ctx.authStore.loginUser?.username || ''
}

function resolveStudentEmail(ctx: MinePageContext): string {
  return ctx.profile.value?.email || ctx.authStore.loginUser?.email || ''
}

function resolveAvatarInitialChar(displayName: string): string {
  const firstChar = Array.from(displayName.trim())[0] ?? ''
  return firstChar ? firstChar.toUpperCase() : '学'
}

function resolveShowCoursePicker(ctx: MinePageContext): boolean {
  return (
    ctx.cachedTotalNotes.value > 0 ||
    ctx.cachedCourseList.value.length > 0 ||
    ctx.selectedCourseId.value !== null
  )
}

function retryMineNotes(ctx: MinePageContext): void {
  if (ctx.notesLoading.value || !ctx.authStore.isLoggedIn) {
    return
  }
  const activeCourse = ctx.selectedCourseId.value
  void loadMineNotes(ctx, activeCourse)
  if (activeCourse !== null) {
    void refreshMineCourseCache(ctx)
  }
}

function openMineNoteById(ctx: MinePageContext, noteId: number, buildUrl: (id: number) => string): boolean {
  return isValidPositiveId(noteId) ? navigateMineWithLock(ctx, buildUrl(noteId)) : false
}

function resolveMineAvatarUrl(ctx: MinePageContext): string {
  const profileAvatar = ctx.profile.value ? ctx.profile.value.avatar : null
  const loginUserAvatar = ctx.authStore.loginUser ? ctx.authStore.loginUser.avatar : null
  return resolveAvatarUrl(profileAvatar ?? loginUserAvatar)
}

function resolveOptionalCount(value: number | null | undefined): number | null {
  return value ?? null
}

function retryMineProfileLoad(ctx: MinePageContext): void {
  if (!ctx.profileLoading.value && ctx.authStore.isLoggedIn) {
    void loadMineProfile(ctx)
  }
}

function retryMineStatsLoad(ctx: MinePageContext): void {
  if (!ctx.statsLoading.value && ctx.authStore.isLoggedIn) {
    void loadMineStats(ctx)
  }
}

function goToCoursesMainTab(ctx: MinePageContext): boolean {
  return runMineLockedNavigation(ctx, (done) => {
    uni.switchTab({ url: DEFAULT_AUTH_REDIRECT, fail: done, complete: done })
  })
}

function openMineNoteDetail(ctx: MinePageContext, noteId: number): boolean {
  return openMineNoteById(ctx, noteId, (id) => `${NOTE_DETAIL_PAGE_URL}?id=${id}`)
}

function openMineEditNote(ctx: MinePageContext, noteId: number): boolean {
  return openMineNoteById(ctx, noteId, (id) => buildNoteEditorUrl({ id }))
}

function disposeMinePage(ctx: MinePageContext): void {
  ctx.disposed = true
  releaseMineNavLock(ctx)
  ctx.deleteModalOpen = false
}

function buildMinePageBindings(
  ctx: MinePageContext,
  studentDisplayName: ComputedRef<string>,
) {
  const studentEmail = computed(() => resolveStudentEmail(ctx))
  const studentBio = computed(() => resolveStudentBio(ctx))
  const avatarInitial = computed(() => resolveAvatarInitialChar(studentDisplayName.value))
  const studentAvatarUrl = computed(() => resolveMineAvatarUrl(ctx))
  const totalNotesCount = computed(() => resolveOptionalCount(ctx.stats.value?.totalNotes))
  const totalViewsCount = computed(() => resolveOptionalCount(ctx.stats.value?.totalViews))
  const coursePickerOptions = computed<MyNoteCourseOption[]>(() => buildCoursePickerOptions(ctx))
  const showCoursePicker = computed(() => resolveShowCoursePicker(ctx))

  if (getCurrentScope()) {
    onScopeDispose(() => disposeMinePage(ctx))
  }

  return {
    authStore: ctx.authStore,
    profile: ctx.profile,
    profileLoading: ctx.profileLoading,
    profileError: ctx.profileError,
    stats: ctx.stats,
    statsLoading: ctx.statsLoading,
    statsError: ctx.statsError,
    myNotes: ctx.myNotes,
    notesLoading: ctx.notesLoading,
    notesError: ctx.notesError,
    notesInitialized: ctx.notesInitialized,
    selectedCourseId: ctx.selectedCourseId,
    cachedTotalNotes: ctx.cachedTotalNotes,
    coursePickerOptions,
    showCoursePicker,
    deletingNoteId: ctx.deletingNoteId,
    studentUsername: ctx.studentUsername,
    studentEmail,
    studentBio,
    studentDisplayName,
    avatarInitial,
    studentAvatarUrl,
    totalNotesCount,
    totalViewsCount,
    handleShow: () => handleMinePageShow(ctx),
    refreshAll: () => refreshAllMineSections(ctx),
    retryProfile: () => retryMineProfileLoad(ctx),
    retryStats: () => retryMineStatsLoad(ctx),
    retryNotes: () => retryMineNotes(ctx),
    selectCourse: (courseId: number | null) => selectMineCourse(ctx, courseId),
    goToLogin: () => navigateMineWithLock(ctx, buildAuthPageUrl(LOGIN_PAGE_URL, MINE_PAGE_URL)),
    goToRegister: () => navigateMineWithLock(ctx, buildAuthPageUrl(REGISTER_PAGE_URL, MINE_PAGE_URL)),
    goToProfileEdit: () => navigateMineWithLock(ctx, PROFILE_EDIT_PAGE_URL),
    goToSecurity: () => navigateMineWithLock(ctx, SECURITY_PAGE_URL),
    goToStats: () => navigateMineWithLock(ctx, STATS_PAGE_URL),
    goToCreateNote: () => navigateMineWithLock(ctx, buildNoteEditorUrl()),
    openNoteDetail: (noteId: number) => openMineNoteDetail(ctx, noteId),
    goToEditNote: (noteId: number) => openMineEditNote(ctx, noteId),
    goToCoursesTab: () => goToCoursesMainTab(ctx),
    handleDeleteNote: (note: NoteListItem) => openMineDeleteModal(ctx, note),
    handleLogout: () => openMineLogoutModal(ctx),
  }
}

export function useMinePage() {
  const authStore = useAuthStore()
  const noteFilterStore = useNoteFilterStore()
  const profile = ref<UserProfile | null>(null)
  const stats = ref<UserStats | null>(null)
  const myNotes = ref<NoteListItem[]>([])
  const selectedCourseId = ref<number | null>(null)
  const selectedCourseFallbackName = ref('')
  const cachedCourseList = ref<MyNoteCourseOption[]>([])
  const cachedTotalNotes = ref(0)

  const studentUsername = computed(() => resolveStudentUsername(ctx))
  const studentDisplayName = computed(() => resolveStudentDisplayName(ctx))

  const ctx: MinePageContext = {
    authStore,
    noteFilterStore,
    profile,
    profileLoading: ref(false),
    profileError: ref(''),
    stats,
    statsLoading: ref(false),
    statsError: ref(''),
    myNotes,
    notesLoading: ref(false),
    notesError: ref(''),
    notesInitialized: ref(false),
    selectedCourseId,
    selectedCourseFallbackName,
    cachedCourseList,
    cachedTotalNotes,
    deletingNoteId: ref<number | null>(null),
    studentUsername,
    studentDisplayName,
    disposed: false,
    isNavigating: false,
    deleteModalOpen: false,
    navTimer: undefined,
    hasLoadedOnce: false,
    activeSession: null,
    profileSeq: 0,
    statsSeq: 0,
    notesSeq: 0,
    cacheSeq: 0,
  }

  return buildMinePageBindings(ctx, studentDisplayName)
}

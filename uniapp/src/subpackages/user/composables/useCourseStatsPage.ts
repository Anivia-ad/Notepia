import { computed, getCurrentScope, onScopeDispose, ref, type Ref } from 'vue'
import { getUserNotes } from '@/api/user'
import { useAuthStore } from '@/stores/auth'
import type { NoteListItem } from '@/types/note'
import { LOGIN_PAGE_URL, buildAuthPageUrl } from '@/utils/authRedirect'
import {
  buildCourseStats,
  sortCourseStatsByShare,
  sortCourseStatsByViews,
} from '@/utils/courseStats'
import { navigateToNoteEditor } from '@/utils/navigation'
import type { CourseStatsMetric } from '../utils/chartTheme'
import { sanitizeUserSettingsError } from '../utils/userValidation'

export const STATS_PAGE_URL = '/subpackages/user/stats'
const MINE_TAB_URL = '/pages/mine/index'

interface SessionSnapshot {
  token: string
  userId: number | null
}

interface CourseStatsContext {
  authStore: ReturnType<typeof useAuthStore>
  needsLogin: Ref<boolean>
  loading: Ref<boolean>
  error: Ref<string>
  initialized: Ref<boolean>
  notes: Ref<NoteListItem[]>
  activeMetric: Ref<CourseStatsMetric>
  disposed: boolean
  hasLoadedOnce: boolean
  refreshOnNextShow: boolean
  activeSession: SessionSnapshot | null
  loadSeq: number
}

function getStatsSessionSnapshot(ctx: CourseStatsContext): SessionSnapshot | null {
  if (!ctx.authStore.isLoggedIn) {
    return null
  }
  const uid = ctx.authStore.loginUser?.userId
  return {
    token: ctx.authStore.token.trim(),
    userId: typeof uid === 'number' && Number.isFinite(uid) ? uid : null,
  }
}

function isSameStatsSession(a: SessionSnapshot | null, b: SessionSnapshot | null): boolean {
  if (!a || !b) {
    return false
  }
  return a.token === b.token && (a.userId === null || b.userId === null || a.userId === b.userId)
}

function resetCourseStatsState(ctx: CourseStatsContext): void {
  ctx.loadSeq += 1
  ctx.hasLoadedOnce = false
  ctx.refreshOnNextShow = false
  ctx.loading.value = false
  ctx.error.value = ''
  ctx.initialized.value = false
  ctx.notes.value = []
  ctx.activeMetric.value = 'share'
}

function isActiveStatsLoad(
  ctx: CourseStatsContext,
  reqSeq: number,
  sessionAtStart: SessionSnapshot,
): boolean {
  return (
    !ctx.disposed &&
    reqSeq === ctx.loadSeq &&
    isSameStatsSession(sessionAtStart, getStatsSessionSnapshot(ctx))
  )
}

function handleStatsLoadFailure(ctx: CourseStatsContext, reqSeq: number, err: unknown): void {
  if (ctx.disposed) {
    return
  }
  if (!ctx.authStore.isLoggedIn) {
    resetCourseStatsState(ctx)
    ctx.activeSession = null
    ctx.needsLogin.value = true
    return
  }
  if (reqSeq === ctx.loadSeq) {
    ctx.error.value = sanitizeUserSettingsError(err, '请检查网络连接后重试。')
  }
}

async function executeLoadStatsData(ctx: CourseStatsContext): Promise<boolean> {
  const sessionAtStart = getStatsSessionSnapshot(ctx)
  if (ctx.disposed || !sessionAtStart) {
    return false
  }

  ctx.refreshOnNextShow = false
  const reqSeq = ++ctx.loadSeq
  ctx.loading.value = true
  ctx.error.value = ''

  try {
    const list = await getUserNotes(undefined, { silentError: true })
    if (!isActiveStatsLoad(ctx, reqSeq, sessionAtStart)) {
      return false
    }
    ctx.notes.value = Array.isArray(list) ? list : []
    ctx.initialized.value = true
    ctx.hasLoadedOnce = true
    return true
  } catch (err) {
    handleStatsLoadFailure(ctx, reqSeq, err)
    return false
  } finally {
    if (!ctx.disposed && reqSeq === ctx.loadSeq) {
      ctx.loading.value = false
    }
  }
}

function handleCourseStatsLoad(ctx: CourseStatsContext): void {
  ctx.disposed = false
  resetCourseStatsState(ctx)
  ctx.authStore.hydrate()

  if (!ctx.authStore.isLoggedIn) {
    ctx.needsLogin.value = true
    ctx.activeSession = null
    return
  }

  ctx.needsLogin.value = false
  ctx.activeSession = getStatsSessionSnapshot(ctx)
  void executeLoadStatsData(ctx)
}

function handleCourseStatsShow(ctx: CourseStatsContext): void {
  if (ctx.disposed) {
    return
  }
  ctx.authStore.hydrate()

  if (!ctx.authStore.isLoggedIn) {
    ctx.needsLogin.value = true
    resetCourseStatsState(ctx)
    ctx.activeSession = null
    return
  }

  ctx.needsLogin.value = false
  const currentSession = getStatsSessionSnapshot(ctx)
  if (ctx.activeSession !== null && !isSameStatsSession(ctx.activeSession, currentSession)) {
    resetCourseStatsState(ctx)
  }
  ctx.activeSession = currentSession

  if ((!ctx.hasLoadedOnce || ctx.refreshOnNextShow) && !ctx.loading.value) {
    void executeLoadStatsData(ctx)
  }
}

function requestStatsLogin(ctx: CourseStatsContext): void {
  ctx.authStore.setPendingRedirect(STATS_PAGE_URL)
  const onFail = () => {
    ctx.authStore.clearPendingRedirect()
    uni.showToast({ title: '暂时无法打开登录页，请稍后重试', icon: 'none' })
  }
  try {
    uni.navigateTo({ url: buildAuthPageUrl(LOGIN_PAGE_URL, STATS_PAGE_URL), fail: onFail })
  } catch {
    onFail()
  }
}

function navigateStatsBackToMine(): void {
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

function handleCourseStatsUnload(ctx: CourseStatsContext): void {
  if (ctx.disposed) {
    return
  }
  ctx.disposed = true
  ctx.loadSeq += 1
  ctx.loading.value = false
}

function resolveStatsFirstItem<T>(list: T[]): T | null {
  return list[0] ?? null
}

function selectActiveCourseStats<T>(metric: CourseStatsMetric, shareList: T[], viewsList: T[]): T[] {
  return metric === 'share' ? shareList : viewsList
}

function isCourseStatsEmpty(ctx: CourseStatsContext, statsCount: number): boolean {
  return ctx.initialized.value && !ctx.loading.value && !ctx.error.value && statsCount === 0
}

function retryLoadCourseStats(ctx: CourseStatsContext): void {
  if (!ctx.loading.value && ctx.authStore.isLoggedIn) {
    void executeLoadStatsData(ctx)
  }
}

function updateStatsActiveMetric(ctx: CourseStatsContext, metric: CourseStatsMetric): void {
  if (ctx.activeMetric.value !== metric) {
    ctx.activeMetric.value = metric
  }
}

function goToStatsCreateNote(ctx: CourseStatsContext): boolean {
  const navigated = navigateToNoteEditor()
  if (navigated) {
    ctx.refreshOnNextShow = true
  }
  return navigated
}

export function useCourseStatsPage() {
  const ctx: CourseStatsContext = {
    authStore: useAuthStore(),
    needsLogin: ref(false),
    loading: ref(false),
    error: ref(''),
    initialized: ref(false),
    notes: ref<NoteListItem[]>([]),
    activeMetric: ref<CourseStatsMetric>('share'),
    disposed: false,
    hasLoadedOnce: false,
    refreshOnNextShow: false,
    activeSession: null,
    loadSeq: 0,
  }

  const courseStats = computed(() => buildCourseStats(ctx.notes.value))
  const shareSortedStats = computed(() => sortCourseStatsByShare(courseStats.value))
  const viewsSortedStats = computed(() => sortCourseStatsByViews(courseStats.value))
  const activeSortedStats = computed(() =>
    selectActiveCourseStats(ctx.activeMetric.value, shareSortedStats.value, viewsSortedStats.value),
  )
  const topViewedCourse = computed(() => resolveStatsFirstItem(viewsSortedStats.value))
  const topSharedCourse = computed(() => resolveStatsFirstItem(shareSortedStats.value))
  const isEmpty = computed(() => isCourseStatsEmpty(ctx, courseStats.value.length))

  if (getCurrentScope()) {
    onScopeDispose(() => handleCourseStatsUnload(ctx))
  }

  return {
    needsLogin: ctx.needsLogin,
    loading: ctx.loading,
    error: ctx.error,
    initialized: ctx.initialized,
    notes: ctx.notes,
    activeMetric: ctx.activeMetric,
    courseStats,
    shareSortedStats,
    viewsSortedStats,
    activeSortedStats,
    topViewedCourse,
    topSharedCourse,
    isEmpty,
    handleLoad: () => handleCourseStatsLoad(ctx),
    handleShow: () => handleCourseStatsShow(ctx),
    handleUnload: () => handleCourseStatsUnload(ctx),
    handleRetry: () => retryLoadCourseStats(ctx),
    setActiveMetric: (metric: CourseStatsMetric) => updateStatsActiveMetric(ctx, metric),
    handleRequestLogin: () => requestStatsLogin(ctx),
    handleGoBack: navigateStatsBackToMine,
    goToCreateNote: () => goToStatsCreateNote(ctx),
  }
}

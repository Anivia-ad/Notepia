import { computed, getCurrentScope, onScopeDispose, ref } from 'vue'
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

export function useCourseStatsPage() {
  const authStore = useAuthStore()

  const needsLogin = ref(false)
  const loading = ref(false)
  const error = ref('')
  const initialized = ref(false)
  const notes = ref<NoteListItem[]>([])
  const activeMetric = ref<CourseStatsMetric>('share')

  let disposed = false
  let hasLoadedOnce = false
  let refreshOnNextShow = false
  let activeSession: SessionSnapshot | null = null
  let loadSeq = 0

  const courseStats = computed(() => buildCourseStats(notes.value))
  const shareSortedStats = computed(() => sortCourseStatsByShare(courseStats.value))
  const viewsSortedStats = computed(() => sortCourseStatsByViews(courseStats.value))

  const activeSortedStats = computed(() =>
    activeMetric.value === 'share' ? shareSortedStats.value : viewsSortedStats.value,
  )

  const topViewedCourse = computed(() => viewsSortedStats.value[0] ?? null)
  const topSharedCourse = computed(() => shareSortedStats.value[0] ?? null)
  const isEmpty = computed(
    () => initialized.value && !loading.value && !error.value && courseStats.value.length === 0,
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
    hasLoadedOnce = false
    refreshOnNextShow = false
    loading.value = false
    error.value = ''
    initialized.value = false
    notes.value = []
    activeMetric.value = 'share'
  }

  async function loadStatsData(): Promise<boolean> {
    const sessionAtStart = getSessionSnapshot()
    if (disposed || !sessionAtStart) {
      return false
    }

    refreshOnNextShow = false
    const reqSeq = ++loadSeq
    loading.value = true
    error.value = ''

    try {
      const list = await getUserNotes(undefined, { silentError: true })
      if (disposed || reqSeq !== loadSeq || !isSameSession(sessionAtStart, getSessionSnapshot())) {
        return false
      }
      notes.value = Array.isArray(list) ? list : []
      initialized.value = true
      hasLoadedOnce = true
      return true
    } catch (err) {
      if (disposed) {
        return false
      }
      if (!authStore.isLoggedIn) {
        hasLoadedOnce = false
        activeSession = null
        return false
      }
      if (reqSeq !== loadSeq) {
        return false
      }
      error.value = sanitizeUserSettingsError(err, '请检查网络连接后重试。')
      return false
    } finally {
      if (!disposed && reqSeq === loadSeq) {
        loading.value = false
      }
    }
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
    activeSession = getSessionSnapshot()
    void loadStatsData()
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
    if (activeSession !== null && !isSameSession(activeSession, currentSession)) {
      resetState()
    }
    activeSession = currentSession

    if ((!hasLoadedOnce || refreshOnNextShow) && !loading.value) {
      void loadStatsData()
    }
  }

  function handleRetry(): void {
    if (loading.value || !authStore.isLoggedIn) {
      return
    }
    void loadStatsData()
  }

  function setActiveMetric(metric: CourseStatsMetric): void {
    if (activeMetric.value === metric) {
      return
    }
    activeMetric.value = metric
  }

  function handleRequestLogin(): void {
    authStore.setPendingRedirect(STATS_PAGE_URL)
    try {
      uni.navigateTo({
        url: buildAuthPageUrl(LOGIN_PAGE_URL, STATS_PAGE_URL),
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

  function goToCreateNote(): boolean {
    const navigated = navigateToNoteEditor()
    if (navigated) {
      refreshOnNextShow = true
    }
    return navigated
  }

  function handleUnload(): void {
    if (disposed) {
      return
    }
    disposed = true
    loadSeq += 1
    loading.value = false
  }

  if (getCurrentScope()) {
    onScopeDispose(handleUnload)
  }

  return {
    needsLogin,
    loading,
    error,
    initialized,
    notes,
    activeMetric,
    courseStats,
    shareSortedStats,
    viewsSortedStats,
    activeSortedStats,
    topViewedCourse,
    topSharedCourse,
    isEmpty,
    handleLoad,
    handleShow,
    handleUnload,
    handleRetry,
    setActiveMetric,
    handleRequestLogin,
    handleGoBack,
    goToCreateNote,
  }
}

import { computed, getCurrentScope, onScopeDispose, ref } from 'vue'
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

function buildCourseOptionsFromNotes(notes: NoteListItem[]): MyNoteCourseOption[] {
  const courseMap = new Map<number, MyNoteCourseOption>()

  for (const note of notes) {
    if (
      typeof note.courseId !== 'number' ||
      !Number.isSafeInteger(note.courseId) ||
      note.courseId <= 0
    ) {
      continue
    }

    const courseId = note.courseId
    const courseName =
      typeof note.courseName === 'string' && note.courseName.trim().length > 0
        ? note.courseName.trim()
        : `课程 #${courseId}`

    const existing = courseMap.get(courseId)
    if (existing) {
      existing.count += 1
    } else {
      courseMap.set(courseId, {
        courseId,
        courseName,
        count: 1,
      })
    }
  }

  return Array.from(courseMap.values()).sort(
    (a, b) => b.count - a.count || (a.courseId ?? 0) - (b.courseId ?? 0),
  )
}

export function useMinePage() {
  const authStore = useAuthStore()
  const noteFilterStore = useNoteFilterStore()

  const profile = ref<UserProfile | null>(null)
  const profileLoading = ref(false)
  const profileError = ref('')

  const stats = ref<UserStats | null>(null)
  const statsLoading = ref(false)
  const statsError = ref('')

  const myNotes = ref<NoteListItem[]>([])
  const notesLoading = ref(false)
  const notesError = ref('')
  const notesInitialized = ref(false)

  const selectedCourseId = ref<number | null>(null)
  const selectedCourseFallbackName = ref('')
  const cachedCourseList = ref<MyNoteCourseOption[]>([])
  const cachedTotalNotes = ref(0)
  const deletingNoteId = ref<number | null>(null)

  let disposed = false
  let isNavigating = false
  let deleteModalOpen = false
  let navTimer: ReturnType<typeof setTimeout> | undefined
  let hasLoadedOnce = false
  let activeSession: SessionSnapshot | null = null
  let profileSeq = 0
  let statsSeq = 0
  let notesSeq = 0
  let cacheSeq = 0

  const studentUsername = computed(
    () => profile.value?.username || authStore.loginUser?.username || '',
  )
  const studentEmail = computed(() => profile.value?.email || authStore.loginUser?.email || '')
  const studentBio = computed(() => {
    if (profile.value && profile.value.bio !== undefined) {
      return profile.value.bio
    }
    return authStore.loginUser?.bio ?? null
  })

  const studentDisplayName = computed(() => {
    const profileNickname = profile.value?.nickname?.trim()
    if (profileNickname) {
      return profileNickname
    }
    const authNickname = authStore.loginUser?.nickname?.trim()
    if (authNickname) {
      return authNickname
    }
    const username = studentUsername.value.trim()
    if (username) {
      return username
    }
    return '已登录同学'
  })

  const avatarInitial = computed(() => {
    const firstChar = Array.from(studentDisplayName.value.trim())[0] ?? ''
    return firstChar ? firstChar.toUpperCase() : '学'
  })

  const studentAvatarUrl = computed(() =>
    resolveAvatarUrl(profile.value?.avatar ?? authStore.loginUser?.avatar ?? null),
  )

  const totalNotesCount = computed(() => stats.value?.totalNotes ?? null)
  const totalViewsCount = computed(() => stats.value?.totalViews ?? null)

  const coursePickerOptions = computed<MyNoteCourseOption[]>(() => {
    const base: MyNoteCourseOption[] = [
      {
        courseId: null,
        courseName: '全部课程',
        count: cachedTotalNotes.value,
      },
      ...cachedCourseList.value,
    ]

    if (
      selectedCourseId.value !== null &&
      !cachedCourseList.value.some((item) => item.courseId === selectedCourseId.value)
    ) {
      base.push({
        courseId: selectedCourseId.value,
        courseName: selectedCourseFallbackName.value || `课程 #${selectedCourseId.value}`,
        count: 0,
      })
    }

    return base
  })

  const showCoursePicker = computed(
    () =>
      cachedTotalNotes.value > 0 ||
      cachedCourseList.value.length > 0 ||
      selectedCourseId.value !== null,
  )

  function clearNavTimer(): void {
    if (navTimer !== undefined) {
      clearTimeout(navTimer)
      navTimer = undefined
    }
  }

  function releaseNavLock(): void {
    clearNavTimer()
    isNavigating = false
  }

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

  function resetMineState(): void {
    profileSeq += 1
    statsSeq += 1
    notesSeq += 1
    cacheSeq += 1

    profile.value = null
    profileLoading.value = false
    profileError.value = ''

    stats.value = null
    statsLoading.value = false
    statsError.value = ''

    myNotes.value = []
    notesLoading.value = false
    notesError.value = ''
    notesInitialized.value = false

    selectedCourseId.value = null
    selectedCourseFallbackName.value = ''
    cachedCourseList.value = []
    cachedTotalNotes.value = 0
    deletingNoteId.value = null
    deleteModalOpen = false
    hasLoadedOnce = false
    activeSession = null
  }

  function updateFullCourseCache(allNotes: NoteListItem[]): void {
    cachedTotalNotes.value = allNotes.length
    cachedCourseList.value = buildCourseOptionsFromNotes(allNotes)
  }

  function syncLocalAuthToProfileSnapshot(): void {
    const loginUser = authStore.loginUser
    if (!loginUser || !profile.value || profile.value.userId !== loginUser.userId) {
      return
    }
    profile.value = {
      ...profile.value,
      username: loginUser.username,
      email: loginUser.email ?? '',
      avatar: loginUser.avatar !== undefined ? loginUser.avatar : profile.value.avatar,
      nickname: loginUser.nickname ?? null,
      bio: loginUser.bio !== undefined ? loginUser.bio : profile.value.bio,
    }
  }

  async function loadProfile(): Promise<void> {
    const sessionAtStart = getSessionSnapshot()
    if (disposed || !sessionAtStart) {
      return
    }
    const reqSeq = ++profileSeq
    profileLoading.value = true
    profileError.value = ''

    try {
      const data = await getUserProfile({ silentError: true })
      if (
        disposed ||
        reqSeq !== profileSeq ||
        !isSameSession(sessionAtStart, getSessionSnapshot())
      ) {
        return
      }
      profile.value = data
      const token = authStore.token.trim()
      if (token && (!authStore.loginUser || authStore.loginUser.userId === data.userId)) {
        authStore.setLoginUser({
          token,
          userId: data.userId,
          username: data.username,
          email: data.email ?? '',
          avatar: data.avatar ?? authStore.loginUser?.avatar ?? null,
          nickname: data.nickname ?? null,
          bio: data.bio ?? null,
          role: data.role,
        })
      }
    } catch (error) {
      if (disposed) {
        return
      }
      if (!authStore.isLoggedIn) {
        hasLoadedOnce = false
        activeSession = null
        return
      }
      if (reqSeq !== profileSeq) {
        return
      }
      profileError.value = sanitizeMineErrorMessage(error, '个人资料同步失败')
    } finally {
      if (!disposed && reqSeq === profileSeq) {
        profileLoading.value = false
      }
    }
  }

  async function loadStats(): Promise<void> {
    const sessionAtStart = getSessionSnapshot()
    if (disposed || !sessionAtStart) {
      return
    }
    const reqSeq = ++statsSeq
    statsLoading.value = true
    statsError.value = ''

    try {
      const data = await getUserStats({ silentError: true })
      if (disposed || reqSeq !== statsSeq || !isSameSession(sessionAtStart, getSessionSnapshot())) {
        return
      }
      stats.value = {
        totalNotes: typeof data?.totalNotes === 'number' ? data.totalNotes : 0,
        totalViews: typeof data?.totalViews === 'number' ? data.totalViews : 0,
      }
    } catch (error) {
      if (disposed) {
        return
      }
      if (!authStore.isLoggedIn) {
        hasLoadedOnce = false
        activeSession = null
        return
      }
      if (reqSeq !== statsSeq) {
        return
      }
      statsError.value = sanitizeMineErrorMessage(error, '学习概览加载失败')
    } finally {
      if (!disposed && reqSeq === statsSeq) {
        statsLoading.value = false
      }
    }
  }

  async function loadNotes(courseId: number | null = selectedCourseId.value): Promise<void> {
    const sessionAtStart = getSessionSnapshot()
    if (disposed || !sessionAtStart) {
      return
    }
    const reqSeq = ++notesSeq
    notesLoading.value = true
    notesError.value = ''

    try {
      const list = await getUserNotes(courseId !== null ? { courseId } : undefined, {
        silentError: true,
      })
      if (disposed || reqSeq !== notesSeq || !isSameSession(sessionAtStart, getSessionSnapshot())) {
        return
      }
      const safeList = Array.isArray(list) ? list : []
      myNotes.value = safeList
      notesInitialized.value = true
      if (courseId === null) {
        updateFullCourseCache(safeList)
      }
    } catch (error) {
      if (disposed) {
        return
      }
      if (!authStore.isLoggedIn) {
        hasLoadedOnce = false
        activeSession = null
        return
      }
      if (reqSeq !== notesSeq) {
        return
      }
      notesError.value = sanitizeMineErrorMessage(error, '我的笔记加载失败，请检查网络后重试')
    } finally {
      if (!disposed && reqSeq === notesSeq) {
        notesLoading.value = false
      }
    }
  }

  async function refreshFullCourseOptionsCache(): Promise<void> {
    const sessionAtStart = getSessionSnapshot()
    if (disposed || !sessionAtStart) {
      return
    }
    const reqSeq = ++cacheSeq
    try {
      const list = await getUserNotes(undefined, { silentError: true })
      if (disposed || reqSeq !== cacheSeq || !isSameSession(sessionAtStart, getSessionSnapshot())) {
        return
      }
      if (Array.isArray(list)) {
        updateFullCourseCache(list)
      }
    } catch {
      // 保留既有全量选项缓存，不中断主列表渲染
    }
  }

  async function refreshAll(): Promise<void> {
    if (disposed || !authStore.isLoggedIn) {
      return
    }
    const activeCourse = selectedCourseId.value
    const tasks: Promise<unknown>[] = [loadProfile(), loadStats(), loadNotes(activeCourse)]
    if (activeCourse !== null) {
      tasks.push(refreshFullCourseOptionsCache())
    }
    await Promise.allSettled(tasks)
  }

  function runLockedNavigation(invoke: (done: () => void) => void): boolean {
    if (isNavigating) {
      return false
    }
    isNavigating = true
    let released = false
    const done = () => {
      if (released) {
        return
      }
      released = true
      releaseNavLock()
    }

    navTimer = setTimeout(done, MINE_NAVIGATE_LOCK_MS)
    try {
      invoke(done)
      return true
    } catch {
      done()
      return false
    }
  }

  function handleShow(): void {
    releaseNavLock()
    authStore.hydrate()

    if (!authStore.isLoggedIn) {
      noteFilterStore.consumeMineDirty()
      resetMineState()
      return
    }

    const currentSession = getSessionSnapshot()
    const sessionChanged = activeSession !== null && !isSameSession(activeSession, currentSession)
    if (sessionChanged) {
      resetMineState()
    } else {
      syncLocalAuthToProfileSnapshot()
    }

    const mineDirty = noteFilterStore.consumeMineDirty()
    const shouldRefresh = !hasLoadedOnce || mineDirty || sessionChanged || activeSession === null
    activeSession = currentSession

    if (shouldRefresh) {
      hasLoadedOnce = true
      void refreshAll()
    }
  }

  function retryProfile(): void {
    if (profileLoading.value || !authStore.isLoggedIn) {
      return
    }
    void loadProfile()
  }

  function retryStats(): void {
    if (statsLoading.value || !authStore.isLoggedIn) {
      return
    }
    void loadStats()
  }

  function retryNotes(): void {
    if (notesLoading.value || !authStore.isLoggedIn) {
      return
    }
    const activeCourse = selectedCourseId.value
    void loadNotes(activeCourse)
    if (activeCourse !== null) {
      void refreshFullCourseOptionsCache()
    }
  }

  function selectCourse(courseId: number | null): void {
    if (notesLoading.value || deletingNoteId.value !== null || !authStore.isLoggedIn) {
      return
    }
    if (courseId === selectedCourseId.value && !notesError.value) {
      return
    }

    if (courseId !== selectedCourseId.value) {
      myNotes.value = []
      notesError.value = ''
      notesInitialized.value = false
    }

    if (courseId !== null) {
      const matched = cachedCourseList.value.find((item) => item.courseId === courseId)
      selectedCourseFallbackName.value = matched?.courseName || ''
    } else {
      selectedCourseFallbackName.value = ''
    }

    selectedCourseId.value = courseId
    void loadNotes(courseId)
  }

  function navigateWithLock(url: string): boolean {
    return runLockedNavigation((done) => {
      uni.navigateTo({
        url,
        fail: done,
        complete: done,
      })
    })
  }

  function goToLogin(): boolean {
    return navigateWithLock(buildAuthPageUrl(LOGIN_PAGE_URL, MINE_PAGE_URL))
  }

  function goToRegister(): boolean {
    return navigateWithLock(buildAuthPageUrl(REGISTER_PAGE_URL, MINE_PAGE_URL))
  }

  function goToProfileEdit(): boolean {
    return navigateWithLock(PROFILE_EDIT_PAGE_URL)
  }

  function goToSecurity(): boolean {
    return navigateWithLock(SECURITY_PAGE_URL)
  }

  function goToStats(): boolean {
    return navigateWithLock(STATS_PAGE_URL)
  }

  function goToCreateNote(): boolean {
    return navigateWithLock(buildNoteEditorUrl())
  }

  function openNoteDetail(noteId: number): boolean {
    if (!isValidPositiveId(noteId)) {
      return false
    }
    return navigateWithLock(`${NOTE_DETAIL_PAGE_URL}?id=${noteId}`)
  }

  function goToEditNote(noteId: number): boolean {
    if (!isValidPositiveId(noteId)) {
      return false
    }
    return navigateWithLock(buildNoteEditorUrl({ id: noteId }))
  }

  function goToCoursesTab(): boolean {
    return runLockedNavigation((done) => {
      uni.switchTab({
        url: DEFAULT_AUTH_REDIRECT,
        fail: done,
        complete: done,
      })
    })
  }

  async function executeDeleteNote(note: NoteListItem): Promise<boolean> {
    const sessionAtStart = getSessionSnapshot()
    if (disposed || !sessionAtStart) {
      return false
    }

    deletingNoteId.value = note.id
    try {
      await deleteNote(note.id, { silentError: true })
      if (disposed || !isSameSession(sessionAtStart, getSessionSnapshot())) {
        return false
      }

      myNotes.value = myNotes.value.filter((item) => item.id !== note.id)
      cachedTotalNotes.value = Math.max(0, cachedTotalNotes.value - 1)
      cachedCourseList.value = cachedCourseList.value
        .map((item) =>
          item.courseId === note.courseId ? { ...item, count: Math.max(0, item.count - 1) } : item,
        )
        .filter((item) => item.count > 0 || item.courseId === selectedCourseId.value)

      if (stats.value) {
        stats.value = {
          ...stats.value,
          totalNotes: Math.max(0, stats.value.totalNotes - 1),
        }
      }

      noteFilterStore.markNotesDirty({ includeMine: false })
      uni.showToast({
        title: '已删除笔记',
        icon: 'none',
      })

      const activeCourse = selectedCourseId.value
      const refreshTasks: Promise<unknown>[] = [loadStats(), loadNotes(activeCourse)]
      if (activeCourse !== null) {
        refreshTasks.push(refreshFullCourseOptionsCache())
      }
      await Promise.allSettled(refreshTasks)
      return true
    } catch (error) {
      if (disposed) {
        return false
      }
      if (!authStore.isLoggedIn) {
        hasLoadedOnce = false
        activeSession = null
        return false
      }
      uni.showToast({
        title: sanitizeMineErrorMessage(error, '删除笔记失败，请稍后重试'),
        icon: 'none',
      })
      return false
    } finally {
      if (!disposed) {
        deletingNoteId.value = null
      }
    }
  }

  function handleDeleteNote(note: NoteListItem): Promise<boolean> {
    if (disposed || deletingNoteId.value !== null || deleteModalOpen || !authStore.isLoggedIn) {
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
          title: '删除笔记',
          content: `确定要删除《${note.title}》吗？删除后该笔记及关联评论将无法恢复。`,
          confirmText: '确认删除',
          cancelText: '保留',
          confirmColor: '#b53333',
          success: (res) => {
            deleteModalOpen = false
            if (!res.confirm || disposed) {
              finish(false)
              return
            }
            void executeDeleteNote(note).then(finish)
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

  function handleLogout(): void {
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
        authStore.logout()
        resetMineState()
        uni.showToast({
          title: '已退出登录',
          icon: 'none',
        })
      },
    })
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      releaseNavLock()
      deleteModalOpen = false
    })
  }

  return {
    authStore,
    profile,
    profileLoading,
    profileError,
    stats,
    statsLoading,
    statsError,
    myNotes,
    notesLoading,
    notesError,
    notesInitialized,
    selectedCourseId,
    cachedTotalNotes,
    coursePickerOptions,
    showCoursePicker,
    deletingNoteId,
    studentUsername,
    studentEmail,
    studentBio,
    studentDisplayName,
    avatarInitial,
    studentAvatarUrl,
    totalNotesCount,
    totalViewsCount,
    handleShow,
    refreshAll,
    retryProfile,
    retryStats,
    retryNotes,
    selectCourse,
    goToLogin,
    goToRegister,
    goToProfileEdit,
    goToSecurity,
    goToStats,
    goToCreateNote,
    openNoteDetail,
    goToEditNote,
    goToCoursesTab,
    handleDeleteNote,
    handleLogout,
  }
}

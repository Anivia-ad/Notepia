import { computed, getCurrentScope, onScopeDispose, ref, watch } from 'vue'
import { listCourse } from '@/api/course'
import { listNote } from '@/api/note'
import { useNoteSearch } from '@/composables/useNoteSearch'
import { type RefreshOptions, usePagination } from '@/composables/usePagination'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import type { Course } from '@/types/course'
import type { NoteListItem, NoteSort } from '@/types/note'
import { LOGIN_PAGE_URL, buildAuthPageUrl } from '@/utils/authRedirect'
import { formatDepartmentShortLabel, getCourseNoteCount } from '@/utils/courseDiscovery'
import {
  buildNoteEditorUrl,
  isValidPositiveId,
  navigateToNoteDetail,
  navigateToNoteEditor,
} from '@/utils/navigation'

export function formatLoadMoreRetryText(errorMessage: string): string {
  const trimmed = errorMessage.trim()
  if (!trimmed) {
    return '加载更多失败，点击重试'
  }
  return trimmed.includes('点击重试') ? trimmed : `${trimmed}，点击重试`
}

export function useNotesPage() {
  const authStore = useAuthStore()
  const noteFilterStore = useNoteFilterStore()

  const courses = ref<Course[]>([])
  const coursesLoading = ref(false)
  const regularListStale = ref(false)
  const sort = ref<NoteSort>('latest')
  const drawerOpen = ref(false)

  let disposed = false
  let publishLoginModalOpen = false
  let coursesSeq = 0
  let inFlightCoursesPromise: Promise<void> | null = null

  const selectedCourseId = computed(() => noteFilterStore.selectedCourseId)

  const selectedCourse = computed<Course | null>(() => {
    if (selectedCourseId.value === null) {
      return null
    }
    return courses.value.find((course) => course.id === selectedCourseId.value) ?? null
  })

  const activeCourseName = computed(() => {
    if (selectedCourseId.value === null) {
      return '全部课程'
    }
    return (
      selectedCourse.value?.name ||
      noteFilterStore.selectedCourseName ||
      `课程 #${selectedCourseId.value}`
    )
  })

  const activeCourseDepartment = computed(() => selectedCourse.value?.department?.trim() || '')

  const activeCourseDepartmentShort = computed(() =>
    activeCourseDepartment.value ? formatDepartmentShortLabel(activeCourseDepartment.value) : '',
  )

  const searchPlaceholder = computed(() =>
    selectedCourseId.value !== null
      ? `在「${activeCourseName.value}」中搜索...`
      : '搜索笔记标题、正文或作者',
  )

  const totalNoteCountFromCourses = computed(() =>
    courses.value.reduce((sum, item) => sum + getCourseNoteCount(item), 0),
  )

  const {
    items: noteItems,
    total: noteTotal,
    loading: noteLoading,
    loadingMore: noteLoadingMore,
    error: noteError,
    loadMoreError: noteLoadMoreError,
    initialized: noteInitialized,
    finished: noteFinished,
    refresh: refreshNotes,
    loadMore: loadMoreNotes,
    reset: resetNotes,
  } = usePagination<NoteListItem>({
    pageSize: 10,
    getItemKey: (item) => item.id,
    fetcher: ({ page, pageSize }) =>
      listNote(
        {
          page,
          pageSize,
          courseId: selectedCourseId.value ?? undefined,
          sort: sort.value,
        },
        { silentError: true },
      ),
  })

  const {
    keyword,
    isSearchActive,
    results: searchResults,
    total: searchTotal,
    loading: searchLoading,
    loadingMore: searchLoadingMore,
    error: searchError,
    loadMoreError: searchLoadMoreError,
    initialized: searchInitialized,
    finished: searchFinished,
    submitSearch,
    refresh: refreshSearch,
    retriggerSearch,
    loadMore: loadMoreSearch,
    clear: clearSearch,
  } = useNoteSearch({
    pageSize: 10,
    debounceMs: 300,
    courseId: () => selectedCourseId.value,
    sort: () => sort.value,
  })

  async function refreshNotesWithFeedback(options: RefreshOptions = {}): Promise<void> {
    await refreshNotes(options)
    if (noteError.value && noteItems.value.length > 0) {
      uni.showToast({
        title: noteError.value,
        icon: 'none',
      })
    }
  }

  async function refreshSearchWithFeedback(): Promise<void> {
    await refreshSearch()
    if (searchError.value && searchResults.value.length > 0) {
      uni.showToast({
        title: searchError.value,
        icon: 'none',
      })
    }
  }

  async function loadCourseOptions(force = false): Promise<void> {
    if (!force && courses.value.length > 0) {
      return
    }
    if (!force && inFlightCoursesPromise) {
      return inFlightCoursesPromise
    }

    coursesSeq += 1
    const seq = coursesSeq
    coursesLoading.value = true

    const currentPromise = (async () => {
      try {
        const result = await listCourse({ silentError: true })
        if (seq !== coursesSeq) {
          return
        }
        courses.value = Array.isArray(result) ? result : []
      } catch {
        // 课程筛选抽屉静默降级，不阻塞笔记列表主流程
      } finally {
        if (seq === coursesSeq) {
          coursesLoading.value = false
          inFlightCoursesPromise = null
        }
      }
    })()

    inFlightCoursesPromise = currentPromise
    return currentPromise
  }

  watch(isSearchActive, (active, prevActive) => {
    if (
      prevActive &&
      !active &&
      (!noteInitialized.value || regularListStale.value) &&
      !noteLoading.value
    ) {
      const shouldClear = regularListStale.value
      regularListStale.value = false
      void refreshNotesWithFeedback({ clearBeforeLoad: shouldClear })
    }
  })

  function handleSelectCourse(courseId: number | null, courseName?: string | null): void {
    if (courseId !== null && !isValidPositiveId(courseId)) {
      return
    }
    drawerOpen.value = false

    const activeError = isSearchActive.value ? searchError.value : noteError.value
    if (selectedCourseId.value === courseId && !activeError) {
      return
    }

    const resolvedName =
      courseId === null
        ? null
        : (courseName ?? courses.value.find((course) => course.id === courseId)?.name ?? null)
    noteFilterStore.setSelectedCourseId(courseId, resolvedName)

    if (isSearchActive.value) {
      regularListStale.value = true
      resetNotes()
      void retriggerSearch()
      return
    }

    regularListStale.value = false
    void refreshNotes({ clearBeforeLoad: true })
  }

  function handleChangeSort(nextSort: NoteSort): void {
    const activeError = isSearchActive.value ? searchError.value : noteError.value
    if (sort.value === nextSort && !activeError) {
      return
    }

    sort.value = nextSort
    if (isSearchActive.value) {
      regularListStale.value = true
      resetNotes()
      void retriggerSearch()
      return
    }

    regularListStale.value = false
    void refreshNotes({ clearBeforeLoad: true })
  }

  function handleExpandSearchToAllCourses(): void {
    drawerOpen.value = false
    noteFilterStore.setSelectedCourseId(null, null)

    if (isSearchActive.value) {
      regularListStale.value = true
      resetNotes()
      void retriggerSearch()
      return
    }

    regularListStale.value = false
    void refreshNotes({ clearBeforeLoad: true })
  }

  function handleOpenCourseDrawer(): void {
    drawerOpen.value = true
    if (courses.value.length === 0 && !coursesLoading.value) {
      void loadCourseOptions()
    }
  }

  function handleCloseCourseDrawer(): void {
    drawerOpen.value = false
  }

  function handleRetryNotes(): void {
    void loadCourseOptions()
    void refreshNotes()
  }

  function handleSearchSubmit(confirmedValue?: string): void {
    if (typeof confirmedValue === 'string' && confirmedValue !== keyword.value) {
      keyword.value = confirmedValue
    }
    void submitSearch()
  }

  function handleClearSearch(): void {
    clearSearch()
    if ((!noteInitialized.value || regularListStale.value) && !noteLoading.value) {
      const shouldClear = regularListStale.value
      regularListStale.value = false
      void refreshNotesWithFeedback({ clearBeforeLoad: shouldClear })
    }
  }

  function handleOpenNoteDetail(noteId: number): boolean {
    return navigateToNoteDetail(noteId)
  }

  function handlePublishNote(): boolean {
    if (disposed) {
      return false
    }

    authStore.hydrate()
    const courseIdForCreate = isValidPositiveId(selectedCourseId.value)
      ? selectedCourseId.value
      : undefined
    const targetUrl = buildNoteEditorUrl({ courseId: courseIdForCreate })

    if (authStore.isLoggedIn) {
      return navigateToNoteEditor({ courseId: courseIdForCreate })
    }

    if (publishLoginModalOpen) {
      return false
    }

    publishLoginModalOpen = true
    const releaseModalLock = () => {
      publishLoginModalOpen = false
    }

    try {
      uni.showModal({
        title: '提示',
        content: '发布笔记需要登录账号，是否前往登录？',
        confirmText: '去登录',
        cancelText: '取消',
        confirmColor: '#c96442',
        success: (res) => {
          releaseModalLock()
          if (!res.confirm || disposed) {
            return
          }
          authStore.setPendingRedirect(targetUrl)
          try {
            uni.navigateTo({
              url: buildAuthPageUrl(LOGIN_PAGE_URL, targetUrl),
              fail: () => {
                authStore.clearPendingRedirect()
                uni.showToast({
                  title: '暂时无法打开登录页，请稍后重试',
                  icon: 'none',
                })
              },
            })
          } catch {
            authStore.clearPendingRedirect()
            uni.showToast({
              title: '暂时无法打开登录页，请稍后重试',
              icon: 'none',
            })
          }
        },
        fail: releaseModalLock,
        complete: releaseModalLock,
      })
    } catch {
      releaseModalLock()
    }

    return false
  }

  function handleShow(): void {
    drawerOpen.value = false

    const pendingCourseId = noteFilterStore.consumePendingCourseId()
    if (pendingCourseId !== undefined) {
      const isDirty = noteFilterStore.consumeNotesDirty()
      regularListStale.value = false
      clearSearch()
      void loadCourseOptions(isDirty)
      void refreshNotes({ clearBeforeLoad: true })
      return
    }

    const isDirty = noteFilterStore.consumeNotesDirty()
    if (isDirty) {
      void loadCourseOptions(true)
      if (isSearchActive.value) {
        regularListStale.value = true
        resetNotes()
        void refreshSearchWithFeedback()
      } else {
        regularListStale.value = false
        void refreshNotesWithFeedback()
      }
      return
    }

    void loadCourseOptions()

    if (
      (!noteInitialized.value || regularListStale.value) &&
      !noteLoading.value &&
      !isSearchActive.value
    ) {
      const shouldClear = regularListStale.value
      regularListStale.value = false
      void refreshNotesWithFeedback({ clearBeforeLoad: shouldClear })
    }
  }

  async function handlePullDownRefresh(): Promise<void> {
    try {
      if (isSearchActive.value) {
        await Promise.all([loadCourseOptions(true), refreshSearchWithFeedback()])
      } else {
        await Promise.all([loadCourseOptions(true), refreshNotesWithFeedback({ isPullDown: true })])
      }
    } finally {
      uni.stopPullDownRefresh()
    }
  }

  function handleReachBottom(): void {
    if (isSearchActive.value) {
      if (!searchLoadMoreError.value) {
        void loadMoreSearch()
      }
      return
    }
    if (!noteLoadMoreError.value) {
      void loadMoreNotes()
    }
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      disposed = true
      publishLoginModalOpen = false
      coursesSeq += 1
    })
  }

  return {
    courses,
    coursesLoading,
    selectedCourseId,
    selectedCourse,
    activeCourseName,
    activeCourseDepartment,
    activeCourseDepartmentShort,
    searchPlaceholder,
    totalNoteCountFromCourses,
    sort,
    drawerOpen,
    regularListStale,
    noteItems,
    noteTotal,
    noteLoading,
    noteLoadingMore,
    noteError,
    noteLoadMoreError,
    noteInitialized,
    noteFinished,
    refreshNotes,
    loadMoreNotes,
    keyword,
    isSearchActive,
    searchResults,
    searchTotal,
    searchLoading,
    searchLoadingMore,
    searchError,
    searchLoadMoreError,
    searchInitialized,
    searchFinished,
    loadMoreSearch,
    loadCourseOptions,
    handleSelectCourse,
    handleChangeSort,
    handleExpandSearchToAllCourses,
    handleOpenCourseDrawer,
    handleCloseCourseDrawer,
    handleRetryNotes,
    handleSearchSubmit,
    handleClearSearch,
    handleOpenNoteDetail,
    handlePublishNote,
    handleShow,
    handlePullDownRefresh,
    handleReachBottom,
  }
}

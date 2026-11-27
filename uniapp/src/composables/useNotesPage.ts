import { computed, getCurrentScope, onScopeDispose, ref, watch } from 'vue'
import { listCourse } from '@/api/course'
import { listNote } from '@/api/note'
import { useNoteSearch } from '@/composables/useNoteSearch'
import { type RefreshOptions, usePagination } from '@/composables/usePagination'
import { useAuthStore } from '@/stores/auth'
import { useNoteFilterStore } from '@/stores/noteFilter'
import type { Course } from '@/types/course'
import type { NoteListItem } from '@/types/note'
import { LOGIN_PAGE_URL, buildAuthPageUrl } from '@/utils/authRedirect'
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

  let disposed = false
  let publishLoginModalOpen = false
  let coursesSeq = 0
  let inFlightCoursesPromise: Promise<void> | null = null

  const selectedCourseId = computed(() => noteFilterStore.selectedCourseId)

  const activeCourseName = computed(() => {
    if (selectedCourseId.value === null) {
      return '全部课程'
    }
    const matched = courses.value.find((course) => course.id === selectedCourseId.value)
    return matched?.name || noteFilterStore.selectedCourseName || `课程 #${selectedCourseId.value}`
  })

  const scrollIntoCourseId = computed(() =>
    selectedCourseId.value === null ? 'course-pill-all' : `course-pill-${selectedCourseId.value}`,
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
  } = usePagination<NoteListItem>({
    pageSize: 10,
    getItemKey: (item) => item.id,
    fetcher: ({ page, pageSize }) =>
      listNote(
        {
          page,
          pageSize,
          courseId: selectedCourseId.value ?? undefined,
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
    loadMore: loadMoreSearch,
    clear: clearSearch,
  } = useNoteSearch({
    pageSize: 10,
    debounceMs: 300,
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
        // 课程筛选条静默降级，不阻塞笔记列表主流程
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
      regularListStale.value = false
      void refreshNotes()
    }
  })

  function handleSelectCourse(courseId: number | null, courseName?: string | null): void {
    if (courseId !== null && !isValidPositiveId(courseId)) {
      return
    }
    if (selectedCourseId.value === courseId && !noteError.value) {
      return
    }

    const resolvedName =
      courseId === null
        ? null
        : (courseName ?? courses.value.find((course) => course.id === courseId)?.name ?? null)
    noteFilterStore.setSelectedCourseId(courseId, resolvedName)
    regularListStale.value = false
    void refreshNotes({ clearBeforeLoad: true })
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
      regularListStale.value = false
      void refreshNotes()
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
    const courseIdForCreate =
      !isSearchActive.value && isValidPositiveId(selectedCourseId.value)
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
    void loadCourseOptions()

    const pendingCourseId = noteFilterStore.consumePendingCourseId()
    if (pendingCourseId !== undefined) {
      noteFilterStore.consumeNotesDirty()
      regularListStale.value = false
      clearSearch()
      void refreshNotes({ clearBeforeLoad: true })
      return
    }

    const isDirty = noteFilterStore.consumeNotesDirty()
    if (isDirty) {
      if (isSearchActive.value) {
        regularListStale.value = true
        void refreshSearchWithFeedback()
      } else {
        regularListStale.value = false
        void refreshNotesWithFeedback()
      }
      return
    }

    if (
      (!noteInitialized.value || regularListStale.value) &&
      !noteLoading.value &&
      !isSearchActive.value
    ) {
      regularListStale.value = false
      void refreshNotes()
    }
  }

  async function handlePullDownRefresh(): Promise<void> {
    try {
      if (isSearchActive.value) {
        await refreshSearchWithFeedback()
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
    activeCourseName,
    scrollIntoCourseId,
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

import {
  computed,
  getCurrentScope,
  onScopeDispose,
  ref,
  watch,
  type ComputedRef,
  type Ref,
} from 'vue'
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

interface NotesPageContext {
  authStore: ReturnType<typeof useAuthStore>
  noteFilterStore: ReturnType<typeof useNoteFilterStore>
  courses: Ref<Course[]>
  coursesLoading: Ref<boolean>
  regularListStale: Ref<boolean>
  sort: Ref<NoteSort>
  drawerOpen: Ref<boolean>
  selectedCourseId: ComputedRef<number | null>
  disposed: boolean
  publishLoginModalOpen: boolean
  coursesSeq: number
  inFlightCoursesPromise: Promise<void> | null
  noteItems: Ref<NoteListItem[]>
  noteLoading: Ref<boolean>
  noteError: Ref<string>
  noteLoadMoreError: Ref<string>
  noteInitialized: Ref<boolean>
  refreshNotes: (options?: RefreshOptions) => Promise<void>
  loadMoreNotes: () => Promise<void>
  resetNotes: () => void
  keyword: Ref<string>
  isSearchActive: ComputedRef<boolean>
  searchResults: Ref<unknown[]>
  searchError: Ref<string>
  searchLoadMoreError: Ref<string>
  refreshSearch: () => Promise<void>
  retriggerSearch: () => Promise<void>
  loadMoreSearch: () => Promise<void>
  clearSearch: () => void
  submitSearch: () => Promise<void>
}

function resolveSelectedCourse(ctx: NotesPageContext): Course | null {
  if (ctx.selectedCourseId.value === null) {
    return null
  }
  return ctx.courses.value.find((course) => course.id === ctx.selectedCourseId.value) ?? null
}

function resolveActiveCourseName(
  ctx: NotesPageContext,
  selectedCourse: Course | null,
): string {
  if (ctx.selectedCourseId.value === null) {
    return '全部课程'
  }
  return (
    selectedCourse?.name ||
    ctx.noteFilterStore.selectedCourseName ||
    `课程 #${ctx.selectedCourseId.value}`
  )
}

async function refreshListWithToast(
  refreshFn: () => Promise<void>,
  getError: () => string,
  getCount: () => number,
): Promise<void> {
  await refreshFn()
  const msg = getError()
  if (msg && getCount() > 0) {
    uni.showToast({ title: msg, icon: 'none' })
  }
}

function refreshNotesWithFeedback(
  ctx: NotesPageContext,
  options: RefreshOptions = {},
): Promise<void> {
  return refreshListWithToast(
    () => ctx.refreshNotes(options),
    () => ctx.noteError.value,
    () => ctx.noteItems.value.length,
  )
}

function refreshSearchWithFeedback(ctx: NotesPageContext): Promise<void> {
  return refreshListWithToast(
    () => ctx.refreshSearch(),
    () => ctx.searchError.value,
    () => ctx.searchResults.value.length,
  )
}

async function executeLoadCourseOptions(ctx: NotesPageContext, force = false): Promise<void> {
  if (!force && ctx.courses.value.length > 0) {
    return
  }
  if (!force && ctx.inFlightCoursesPromise) {
    return ctx.inFlightCoursesPromise
  }

  const seq = ++ctx.coursesSeq
  ctx.coursesLoading.value = true

  const currentPromise = (async () => {
    try {
      const result = await listCourse({ silentError: true })
      if (seq === ctx.coursesSeq) {
        ctx.courses.value = Array.isArray(result) ? result : []
      }
    } catch {
      // 课程筛选抽屉静默降级，不阻塞笔记列表主流程
    } finally {
      if (seq === ctx.coursesSeq) {
        ctx.coursesLoading.value = false
        ctx.inFlightCoursesPromise = null
      }
    }
  })()

  ctx.inFlightCoursesPromise = currentPromise
  return currentPromise
}

function syncStaleRegularListIfNeeded(ctx: NotesPageContext): void {
  if ((!ctx.noteInitialized.value || ctx.regularListStale.value) && !ctx.noteLoading.value) {
    const shouldClear = ctx.regularListStale.value
    ctx.regularListStale.value = false
    void refreshNotesWithFeedback(ctx, { clearBeforeLoad: shouldClear })
  }
}

function reloadAfterFilterMutation(ctx: NotesPageContext): void {
  if (ctx.isSearchActive.value) {
    ctx.regularListStale.value = true
    ctx.resetNotes()
    void ctx.retriggerSearch()
    return
  }
  ctx.regularListStale.value = false
  void ctx.refreshNotes({ clearBeforeLoad: true })
}

function handleSelectNotesCourse(
  ctx: NotesPageContext,
  courseId: number | null,
  courseName?: string | null,
): void {
  if (courseId !== null && !isValidPositiveId(courseId)) {
    return
  }
  ctx.drawerOpen.value = false

  const activeError = ctx.isSearchActive.value ? ctx.searchError.value : ctx.noteError.value
  if (ctx.selectedCourseId.value === courseId && !activeError) {
    return
  }

  const resolvedName =
    courseId === null
      ? null
      : (courseName ?? ctx.courses.value.find((course) => course.id === courseId)?.name ?? null)
  ctx.noteFilterStore.setSelectedCourseId(courseId, resolvedName)
  reloadAfterFilterMutation(ctx)
}

function handleChangeNotesSort(ctx: NotesPageContext, nextSort: NoteSort): void {
  const activeError = ctx.isSearchActive.value ? ctx.searchError.value : ctx.noteError.value
  if (ctx.sort.value === nextSort && !activeError) {
    return
  }
  ctx.sort.value = nextSort
  reloadAfterFilterMutation(ctx)
}

function navigateToLoginFromNotes(ctx: NotesPageContext, targetUrl: string): void {
  ctx.authStore.setPendingRedirect(targetUrl)
  const onFail = () => {
    ctx.authStore.clearPendingRedirect()
    uni.showToast({ title: '暂时无法打开登录页，请稍后重试', icon: 'none' })
  }
  try {
    uni.navigateTo({
      url: buildAuthPageUrl(LOGIN_PAGE_URL, targetUrl),
      fail: onFail,
    })
  } catch {
    onFail()
  }
}

function openPublishLoginModal(ctx: NotesPageContext, targetUrl: string): void {
  if (ctx.publishLoginModalOpen) {
    return
  }
  ctx.publishLoginModalOpen = true
  const releaseModalLock = () => {
    ctx.publishLoginModalOpen = false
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
        if (res.confirm && !ctx.disposed) {
          navigateToLoginFromNotes(ctx, targetUrl)
        }
      },
      fail: releaseModalLock,
      complete: releaseModalLock,
    })
  } catch {
    releaseModalLock()
  }
}

function executePublishNote(ctx: NotesPageContext): boolean {
  if (ctx.disposed) {
    return false
  }

  ctx.authStore.hydrate()
  const courseIdForCreate = isValidPositiveId(ctx.selectedCourseId.value)
    ? ctx.selectedCourseId.value
    : undefined

  if (ctx.authStore.isLoggedIn) {
    return navigateToNoteEditor({ courseId: courseIdForCreate })
  }

  openPublishLoginModal(ctx, buildNoteEditorUrl({ courseId: courseIdForCreate }))
  return false
}

function handleNotesDirtyRefresh(ctx: NotesPageContext): void {
  void executeLoadCourseOptions(ctx, true)
  if (ctx.isSearchActive.value) {
    ctx.regularListStale.value = true
    ctx.resetNotes()
    void refreshSearchWithFeedback(ctx)
    return
  }
  ctx.regularListStale.value = false
  void refreshNotesWithFeedback(ctx)
}

function handleNotesPageShow(ctx: NotesPageContext): void {
  ctx.drawerOpen.value = false

  const pendingCourseId = ctx.noteFilterStore.consumePendingCourseId()
  if (pendingCourseId !== undefined) {
    const isDirty = ctx.noteFilterStore.consumeNotesDirty()
    ctx.regularListStale.value = false
    ctx.clearSearch()
    void executeLoadCourseOptions(ctx, isDirty)
    void ctx.refreshNotes({ clearBeforeLoad: true })
    return
  }

  if (ctx.noteFilterStore.consumeNotesDirty()) {
    handleNotesDirtyRefresh(ctx)
    return
  }

  void executeLoadCourseOptions(ctx)
  if (!ctx.isSearchActive.value) {
    syncStaleRegularListIfNeeded(ctx)
  }
}

async function executeNotesPullDown(ctx: NotesPageContext): Promise<void> {
  try {
    const listTask = ctx.isSearchActive.value
      ? refreshSearchWithFeedback(ctx)
      : refreshNotesWithFeedback(ctx, { isPullDown: true })
    await Promise.all([executeLoadCourseOptions(ctx, true), listTask])
  } finally {
    uni.stopPullDownRefresh()
  }
}

function executeNotesReachBottom(ctx: NotesPageContext): void {
  if (ctx.isSearchActive.value) {
    if (!ctx.searchLoadMoreError.value) {
      void ctx.loadMoreSearch()
    }
    return
  }
  if (!ctx.noteLoadMoreError.value) {
    void ctx.loadMoreNotes()
  }
}

function resolveSearchPlaceholder(selectedCourseId: number | null, activeCourseName: string): string {
  return selectedCourseId !== null
    ? `在「${activeCourseName}」中搜索...`
    : '搜索笔记标题、正文或作者'
}

function submitConfirmedSearch(ctx: NotesPageContext, confirmedValue?: string): void {
  if (typeof confirmedValue === 'string' && confirmedValue !== ctx.keyword.value) {
    ctx.keyword.value = confirmedValue
  }
  void ctx.submitSearch()
}

function openNotesCourseDrawer(ctx: NotesPageContext): void {
  ctx.drawerOpen.value = true
  if (ctx.courses.value.length === 0 && !ctx.coursesLoading.value) {
    void executeLoadCourseOptions(ctx)
  }
}

export function useNotesPage() {
  const authStore = useAuthStore()
  const noteFilterStore = useNoteFilterStore()

  const courses = ref<Course[]>([])
  const coursesLoading = ref(false)
  const regularListStale = ref(false)
  const sort = ref<NoteSort>('latest')
  const drawerOpen = ref(false)
  const selectedCourseId = computed(() => noteFilterStore.selectedCourseId)

  const pagination = usePagination<NoteListItem>({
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

  const search = useNoteSearch({
    pageSize: 10,
    debounceMs: 300,
    courseId: () => selectedCourseId.value,
    sort: () => sort.value,
  })

  const ctx: NotesPageContext = {
    authStore,
    noteFilterStore,
    courses,
    coursesLoading,
    regularListStale,
    sort,
    drawerOpen,
    selectedCourseId,
    disposed: false,
    publishLoginModalOpen: false,
    coursesSeq: 0,
    inFlightCoursesPromise: null,
    noteItems: pagination.items,
    noteLoading: pagination.loading,
    noteError: pagination.error,
    noteLoadMoreError: pagination.loadMoreError,
    noteInitialized: pagination.initialized,
    refreshNotes: pagination.refresh,
    loadMoreNotes: pagination.loadMore,
    resetNotes: pagination.reset,
    keyword: search.keyword,
    isSearchActive: search.isSearchActive,
    searchResults: search.results,
    searchError: search.error,
    searchLoadMoreError: search.loadMoreError,
    refreshSearch: search.refresh,
    retriggerSearch: search.retriggerSearch,
    loadMoreSearch: search.loadMore,
    clearSearch: search.clear,
    submitSearch: search.submitSearch,
  }

  const selectedCourse = computed<Course | null>(() => resolveSelectedCourse(ctx))
  const activeCourseName = computed(() => resolveActiveCourseName(ctx, selectedCourse.value))
  const activeCourseDepartment = computed(() => selectedCourse.value?.department?.trim() || '')
  const activeCourseDepartmentShort = computed(() =>
    activeCourseDepartment.value ? formatDepartmentShortLabel(activeCourseDepartment.value) : '',
  )
  const searchPlaceholder = computed(() =>
    resolveSearchPlaceholder(selectedCourseId.value, activeCourseName.value),
  )
  const totalNoteCountFromCourses = computed(() =>
    courses.value.reduce((sum, item) => sum + getCourseNoteCount(item), 0),
  )

  watch(search.isSearchActive, (active, prevActive) => {
    if (prevActive && !active) {
      syncStaleRegularListIfNeeded(ctx)
    }
  })

  if (getCurrentScope()) {
    onScopeDispose(() => {
      ctx.disposed = true
      ctx.publishLoginModalOpen = false
      ctx.coursesSeq += 1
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
    noteItems: pagination.items,
    noteTotal: pagination.total,
    noteLoading: pagination.loading,
    noteLoadingMore: pagination.loadingMore,
    noteError: pagination.error,
    noteLoadMoreError: pagination.loadMoreError,
    noteInitialized: pagination.initialized,
    noteFinished: pagination.finished,
    refreshNotes: pagination.refresh,
    loadMoreNotes: pagination.loadMore,
    keyword: search.keyword,
    isSearchActive: search.isSearchActive,
    searchResults: search.results,
    searchTotal: search.total,
    searchLoading: search.loading,
    searchLoadingMore: search.loadingMore,
    searchError: search.error,
    searchLoadMoreError: search.loadMoreError,
    searchInitialized: search.initialized,
    searchFinished: search.finished,
    loadMoreSearch: search.loadMore,
    loadCourseOptions: (force = false) => executeLoadCourseOptions(ctx, force),
    handleSelectCourse: (courseId: number | null, courseName?: string | null) =>
      handleSelectNotesCourse(ctx, courseId, courseName),
    handleChangeSort: (nextSort: NoteSort) => handleChangeNotesSort(ctx, nextSort),
    handleExpandSearchToAllCourses: () => {
      ctx.drawerOpen.value = false
      ctx.noteFilterStore.setSelectedCourseId(null, null)
      reloadAfterFilterMutation(ctx)
    },
    handleOpenCourseDrawer: () => openNotesCourseDrawer(ctx),
    handleCloseCourseDrawer: () => {
      ctx.drawerOpen.value = false
    },
    handleRetryNotes: () => {
      void executeLoadCourseOptions(ctx)
      void ctx.refreshNotes()
    },
    handleSearchSubmit: (confirmedValue?: string) => submitConfirmedSearch(ctx, confirmedValue),
    handleClearSearch: () => {
      ctx.clearSearch()
      syncStaleRegularListIfNeeded(ctx)
    },
    handleOpenNoteDetail: (noteId: number) => navigateToNoteDetail(noteId),
    handlePublishNote: () => executePublishNote(ctx),
    handleShow: () => handleNotesPageShow(ctx),
    handlePullDownRefresh: () => executeNotesPullDown(ctx),
    handleReachBottom: () => executeNotesReachBottom(ctx),
  }
}

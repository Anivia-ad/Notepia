import { computed, getCurrentScope, onScopeDispose, ref, type Ref } from 'vue'
import { listCourse } from '@/api/course'
import { useNoteFilterStore } from '@/stores/noteFilter'
import type { Course } from '@/types/course'
import {
  buildDepartmentOptions,
  filterCourses,
  formatDepartmentLabel,
} from '@/utils/courseDiscovery'
import { isValidPositiveId, switchToNotesTab } from '@/utils/navigation'

interface CoursesPageContext {
  noteFilterStore: ReturnType<typeof useNoteFilterStore>
  courses: Ref<Course[]>
  keyword: Ref<string>
  selectedDepartment: Ref<string | null>
  loading: Ref<boolean>
  errorMessage: Ref<string>
  initialized: Ref<boolean>
  loadSeq: number
}

function syncSelectedDepartment(ctx: CoursesPageContext, nextCourses: Course[]): void {
  if (ctx.selectedDepartment.value === null) {
    return
  }
  const exists = nextCourses.some(
    (course) => formatDepartmentLabel(course.department) === ctx.selectedDepartment.value,
  )
  if (!exists) {
    ctx.selectedDepartment.value = null
  }
}

async function executeLoadCourses(
  ctx: CoursesPageContext,
  options: { isPullDown?: boolean } = {},
): Promise<void> {
  const seq = ++ctx.loadSeq
  if (!options.isPullDown || ctx.courses.value.length === 0) {
    ctx.loading.value = true
  }
  ctx.errorMessage.value = ''

  try {
    const result = await listCourse({ silentError: ctx.courses.value.length === 0 })
    if (seq !== ctx.loadSeq) {
      return
    }
    const nextCourses = Array.isArray(result) ? result : []
    ctx.courses.value = nextCourses
    syncSelectedDepartment(ctx, nextCourses)
    ctx.initialized.value = true
  } catch (error) {
    if (seq !== ctx.loadSeq) {
      return
    }
    ctx.errorMessage.value =
      error instanceof Error && error.message.trim() ? error.message : '课程加载失败，请稍后重试'
  } finally {
    if (seq === ctx.loadSeq) {
      ctx.loading.value = false
    }
  }
}

function handleCoursesPageShow(ctx: CoursesPageContext): void {
  if (ctx.noteFilterStore.consumeCoursesDirty()) {
    void executeLoadCourses(ctx, { isPullDown: ctx.courses.value.length > 0 }).then(() => {
      if (ctx.errorMessage.value) {
        ctx.noteFilterStore.markCoursesDirty()
      }
    })
    return
  }

  if (!ctx.initialized.value && !ctx.loading.value && ctx.errorMessage.value) {
    void executeLoadCourses(ctx)
  }
}

async function handleCoursesPullDown(ctx: CoursesPageContext): Promise<void> {
  try {
    await executeLoadCourses(ctx, { isPullDown: true })
  } finally {
    uni.stopPullDownRefresh()
  }
}

function handleSelectCourseCard(ctx: CoursesPageContext, course: Course): boolean {
  if (!isValidPositiveId(course.id)) {
    uni.showToast({
      title: '课程编号无效',
      icon: 'none',
    })
    return false
  }

  ctx.noteFilterStore.setPendingCourseId(course.id, course.name)
  return switchToNotesTab({
    onFail: () => ctx.noteFilterStore.clearPendingCourseId(course.id),
  })
}

export function useCoursesPage() {
  const ctx: CoursesPageContext = {
    noteFilterStore: useNoteFilterStore(),
    courses: ref<Course[]>([]),
    keyword: ref(''),
    selectedDepartment: ref<string | null>(null),
    loading: ref(false),
    errorMessage: ref(''),
    initialized: ref(false),
    loadSeq: 0,
  }

  const totalCourseCount = computed(() => ctx.courses.value.length)
  const isSearching = computed(() => ctx.keyword.value.trim().length > 0)
  const departmentOptions = computed(() => buildDepartmentOptions(ctx.courses.value))
  const filteredCourses = computed(() =>
    filterCourses(ctx.courses.value, {
      keyword: ctx.keyword.value,
      department: ctx.selectedDepartment.value,
    }),
  )

  if (getCurrentScope()) {
    onScopeDispose(() => {
      ctx.loadSeq += 1
    })
  }

  return {
    courses: ctx.courses,
    keyword: ctx.keyword,
    selectedDepartment: ctx.selectedDepartment,
    totalCourseCount,
    isSearching,
    departmentOptions,
    filteredCourses,
    loading: ctx.loading,
    errorMessage: ctx.errorMessage,
    initialized: ctx.initialized,
    loadCourses: (options: { isPullDown?: boolean } = {}) => executeLoadCourses(ctx, options),
    handleSelectDepartment: (department: string | null) => {
      ctx.keyword.value = ''
      ctx.selectedDepartment.value = department
    },
    handleClearSearch: () => {
      ctx.keyword.value = ''
    },
    handleResetFilters: () => {
      ctx.keyword.value = ''
      ctx.selectedDepartment.value = null
    },
    handleShow: () => handleCoursesPageShow(ctx),
    handlePullDownRefresh: () => handleCoursesPullDown(ctx),
    handleSelectCourse: (course: Course) => handleSelectCourseCard(ctx, course),
  }
}

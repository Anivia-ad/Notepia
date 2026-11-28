import { computed, getCurrentScope, onScopeDispose, ref } from 'vue'
import { listCourse } from '@/api/course'
import { useNoteFilterStore } from '@/stores/noteFilter'
import type { Course } from '@/types/course'
import {
  buildDepartmentOptions,
  filterCourses,
  formatDepartmentLabel,
} from '@/utils/courseDiscovery'
import { isValidPositiveId, switchToNotesTab } from '@/utils/navigation'

export function useCoursesPage() {
  const noteFilterStore = useNoteFilterStore()

  const courses = ref<Course[]>([])
  const keyword = ref('')
  const selectedDepartment = ref<string | null>(null)
  const loading = ref(false)
  const errorMessage = ref('')
  const initialized = ref(false)

  let loadSeq = 0

  const totalCourseCount = computed(() => courses.value.length)
  const isSearching = computed(() => keyword.value.trim().length > 0)
  const departmentOptions = computed(() => buildDepartmentOptions(courses.value))
  const filteredCourses = computed(() =>
    filterCourses(courses.value, {
      keyword: keyword.value,
      department: selectedDepartment.value,
    }),
  )

  async function loadCourses(options: { isPullDown?: boolean } = {}): Promise<void> {
    loadSeq += 1
    const seq = loadSeq

    if (!options.isPullDown || courses.value.length === 0) {
      loading.value = true
    }
    errorMessage.value = ''

    try {
      const result = await listCourse({ silentError: courses.value.length === 0 })
      if (seq !== loadSeq) {
        return
      }
      const nextCourses = Array.isArray(result) ? result : []
      courses.value = nextCourses
      if (
        selectedDepartment.value !== null &&
        !nextCourses.some(
          (course) => formatDepartmentLabel(course.department) === selectedDepartment.value,
        )
      ) {
        selectedDepartment.value = null
      }
      initialized.value = true
    } catch (error) {
      if (seq !== loadSeq) {
        return
      }
      errorMessage.value =
        error instanceof Error && error.message.trim() ? error.message : '课程加载失败，请稍后重试'
    } finally {
      if (seq === loadSeq) {
        loading.value = false
      }
    }
  }

  function handleSelectDepartment(department: string | null): void {
    keyword.value = ''
    selectedDepartment.value = department
  }

  function handleClearSearch(): void {
    keyword.value = ''
  }

  function handleResetFilters(): void {
    keyword.value = ''
    selectedDepartment.value = null
  }

  function handleShow(): void {
    if (noteFilterStore.consumeCoursesDirty()) {
      void loadCourses({ isPullDown: courses.value.length > 0 }).then(() => {
        if (errorMessage.value) {
          noteFilterStore.markCoursesDirty()
        }
      })
      return
    }

    if (!initialized.value && !loading.value && errorMessage.value) {
      void loadCourses()
    }
  }

  async function handlePullDownRefresh(): Promise<void> {
    try {
      await loadCourses({ isPullDown: true })
    } finally {
      uni.stopPullDownRefresh()
    }
  }

  function handleSelectCourse(course: Course): boolean {
    if (!isValidPositiveId(course.id)) {
      uni.showToast({
        title: '课程编号无效',
        icon: 'none',
      })
      return false
    }

    noteFilterStore.setPendingCourseId(course.id, course.name)
    return switchToNotesTab({
      onFail: () => {
        noteFilterStore.clearPendingCourseId(course.id)
      },
    })
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      loadSeq += 1
    })
  }

  return {
    courses,
    keyword,
    selectedDepartment,
    totalCourseCount,
    isSearching,
    departmentOptions,
    filteredCourses,
    loading,
    errorMessage,
    initialized,
    loadCourses,
    handleSelectDepartment,
    handleClearSearch,
    handleResetFilters,
    handleShow,
    handlePullDownRefresh,
    handleSelectCourse,
  }
}

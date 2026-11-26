import { getCurrentScope, onScopeDispose, ref } from 'vue'
import { listCourse } from '@/api/course'
import { useNoteFilterStore } from '@/stores/noteFilter'
import type { Course } from '@/types/course'
import { isValidPositiveId, switchToNotesTab } from '@/utils/navigation'

export function useCoursesPage() {
  const noteFilterStore = useNoteFilterStore()

  const courses = ref<Course[]>([])
  const loading = ref(false)
  const errorMessage = ref('')
  const initialized = ref(false)

  let loadSeq = 0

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
      courses.value = Array.isArray(result) ? result : []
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

  function handleShow(): void {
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
    loading,
    errorMessage,
    initialized,
    loadCourses,
    handleShow,
    handlePullDownRefresh,
    handleSelectCourse,
  }
}

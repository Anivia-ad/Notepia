import { ref } from 'vue'
import { defineStore } from 'pinia'
import { isValidPositiveId } from '@/utils/navigation'

function isValidCourseFilterValue(value: number | null): boolean {
  return value === null || isValidPositiveId(value)
}

export interface MarkNotesDirtyOptions {
  includeMine?: boolean
}

/**
 * 笔记列表跨 Tab 筛选与刷新脏标记 Store（维护独立的 notesDirty 与 mineDirty）。
 */
export const useNoteFilterStore = defineStore('noteFilter', () => {
  const selectedCourseId = ref<number | null>(null)
  const selectedCourseName = ref<string | null>(null)
  const pendingCourseId = ref<number | null | undefined>(undefined)
  const pendingCourseName = ref<string | null | undefined>(undefined)
  const notesDirty = ref(false)
  const mineDirty = ref(false)
  const coursesDirty = ref(false)

  function setPendingCourseId(courseId: number | null, courseName?: string | null): void {
    if (!isValidCourseFilterValue(courseId)) {
      return
    }
    pendingCourseId.value = courseId
    pendingCourseName.value = courseId === null ? null : courseName?.trim() || null
  }

  function consumePendingCourseId(): number | null | undefined {
    const pending = pendingCourseId.value
    const pendingName = pendingCourseName.value
    pendingCourseId.value = undefined
    pendingCourseName.value = undefined
    if (pending !== undefined) {
      selectedCourseId.value = pending
      selectedCourseName.value = pending === null ? null : pendingName || null
    }
    return pending
  }

  function clearPendingCourseId(expectedId?: number | null): void {
    if (expectedId !== undefined && pendingCourseId.value !== expectedId) {
      return
    }
    pendingCourseId.value = undefined
    pendingCourseName.value = undefined
  }

  function setSelectedCourseId(courseId: number | null, courseName?: string | null): void {
    if (!isValidCourseFilterValue(courseId)) {
      return
    }
    selectedCourseId.value = courseId
    selectedCourseName.value = courseId === null ? null : courseName?.trim() || null
  }

  function markNotesDirty(options?: MarkNotesDirtyOptions): void {
    notesDirty.value = true
    coursesDirty.value = true
    if (options?.includeMine !== false) {
      mineDirty.value = true
    }
  }

  function consumeNotesDirty(): boolean {
    const dirty = notesDirty.value
    notesDirty.value = false
    return dirty
  }

  function consumeCoursesDirty(): boolean {
    const dirty = coursesDirty.value
    coursesDirty.value = false
    return dirty
  }

  function markMineDirty(): void {
    mineDirty.value = true
  }

  function markCoursesDirty(): void {
    coursesDirty.value = true
  }

  function consumeMineDirty(): boolean {
    const dirty = mineDirty.value
    mineDirty.value = false
    return dirty
  }

  function reset(): void {
    selectedCourseId.value = null
    selectedCourseName.value = null
    pendingCourseId.value = undefined
    pendingCourseName.value = undefined
    notesDirty.value = false
    mineDirty.value = false
    coursesDirty.value = false
  }

  return {
    selectedCourseId,
    selectedCourseName,
    pendingCourseId,
    pendingCourseName,
    notesDirty,
    mineDirty,
    coursesDirty,
    setPendingCourseId,
    consumePendingCourseId,
    clearPendingCourseId,
    setSelectedCourseId,
    markNotesDirty,
    consumeNotesDirty,
    markMineDirty,
    consumeMineDirty,
    markCoursesDirty,
    consumeCoursesDirty,
    reset,
  }
})

import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { useNoteFilterStore } from '@/stores/noteFilter'

describe('useNoteFilterStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('consumes pendingCourseId and pendingCourseName once and synchronizes selected state', () => {
    const store = useNoteFilterStore()
    expect(store.selectedCourseId).toBeNull()
    expect(store.selectedCourseName).toBeNull()
    expect(store.consumePendingCourseId()).toBeUndefined()

    store.setPendingCourseId(5, '  高等数学  ')
    expect(store.consumePendingCourseId()).toBe(5)
    expect(store.selectedCourseId).toBe(5)
    expect(store.selectedCourseName).toBe('高等数学')
    expect(store.consumePendingCourseId()).toBeUndefined()

    store.setPendingCourseId(null)
    expect(store.consumePendingCourseId()).toBeNull()
    expect(store.selectedCourseId).toBeNull()
    expect(store.selectedCourseName).toBeNull()
  })

  it('clearPendingCourseId rolls back matching pending id without clobbering selected state', () => {
    const store = useNoteFilterStore()
    store.setSelectedCourseId(2, '离散数学')
    store.setPendingCourseId(7, '数据库')

    store.clearPendingCourseId(99)
    expect(store.pendingCourseId).toBe(7)

    store.clearPendingCourseId(7)
    expect(store.pendingCourseId).toBeUndefined()
    expect(store.pendingCourseName).toBeUndefined()
    expect(store.selectedCourseId).toBe(2)
    expect(store.selectedCourseName).toBe('离散数学')
  })

  it('ignores invalid course ids without mutating state', () => {
    const store = useNoteFilterStore()
    store.setSelectedCourseId(3, '计算机网络')
    store.setSelectedCourseId(0)
    store.setSelectedCourseId(-2)
    store.setSelectedCourseId(3.14)
    store.setSelectedCourseId(Number.NaN)
    expect(store.selectedCourseId).toBe(3)
    expect(store.selectedCourseName).toBe('计算机网络')

    store.setPendingCourseId(0)
    store.setPendingCourseId(-1)
    expect(store.consumePendingCourseId()).toBeUndefined()
    expect(store.selectedCourseId).toBe(3)
  })

  it('isolates notesDirty and mineDirty so pages do not swallow each other dirty flags', () => {
    const store = useNoteFilterStore()
    expect(store.consumeNotesDirty()).toBe(false)
    expect(store.consumeMineDirty()).toBe(false)

    // 默认 markNotesDirty 同时标记广场、课程与我的
    store.markNotesDirty()
    expect(store.notesDirty).toBe(true)
    expect(store.coursesDirty).toBe(true)
    expect(store.mineDirty).toBe(true)

    // 广场消费不影响 mineDirty 与 coursesDirty
    expect(store.consumeNotesDirty()).toBe(true)
    expect(store.consumeNotesDirty()).toBe(false)
    expect(store.coursesDirty).toBe(true)
    expect(store.consumeCoursesDirty()).toBe(true)
    expect(store.consumeCoursesDirty()).toBe(false)
    expect(store.mineDirty).toBe(true)
    expect(store.consumeMineDirty()).toBe(true)
    expect(store.consumeMineDirty()).toBe(false)

    // { includeMine: false } 仅标记广场与课程脏，不触发个人中心冗余刷新
    store.markNotesDirty({ includeMine: false })
    expect(store.notesDirty).toBe(true)
    expect(store.coursesDirty).toBe(true)
    expect(store.mineDirty).toBe(false)
    expect(store.consumeNotesDirty()).toBe(true)
    expect(store.consumeCoursesDirty()).toBe(true)

    store.markMineDirty()
    expect(store.notesDirty).toBe(false)
    expect(store.consumeMineDirty()).toBe(true)

    store.markCoursesDirty()
    expect(store.coursesDirty).toBe(true)
    expect(store.consumeCoursesDirty()).toBe(true)
    expect(store.consumeCoursesDirty()).toBe(false)

    store.setPendingCourseId(8, '编译原理')
    store.setSelectedCourseId(4, '软件工程')
    store.markNotesDirty()
    store.reset()

    expect(store.selectedCourseId).toBeNull()
    expect(store.selectedCourseName).toBeNull()
    expect(store.consumePendingCourseId()).toBeUndefined()
    expect(store.consumeNotesDirty()).toBe(false)
    expect(store.consumeCoursesDirty()).toBe(false)
    expect(store.consumeMineDirty()).toBe(false)
  })
})

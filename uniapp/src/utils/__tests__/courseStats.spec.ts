import { describe, expect, it } from 'vitest'
import type { NoteListItem } from '@/types/note'
import {
  buildCourseStats,
  resolveCourseName,
  sortCourseStatsByShare,
  sortCourseStatsByViews,
  truncateCourseLabel,
} from '@/utils/courseStats'

function makeNote(partial: Partial<NoteListItem>): NoteListItem {
  return {
    id: 1,
    title: '笔记',
    courseId: 10,
    courseName: '数据结构',
    userId: 9,
    username: 'linxi',
    nickname: '林溪',
    viewCount: 10,
    createTime: '2026-11-20 10:00:00',
    ...partial,
  }
}

describe('courseStats utils', () => {
  it('resolves course names cleanly with fallbacks', () => {
    expect(resolveCourseName(makeNote({ courseId: 5, courseName: '  操作系统  ' }))).toBe(
      '操作系统',
    )
    expect(resolveCourseName(makeNote({ courseId: 5, courseName: '   ' }))).toBe('课程 #5')
    expect(resolveCourseName(makeNote({ courseId: 0, courseName: '' }))).toBe('未命名课程')
    expect(resolveCourseName(makeNote({ courseId: 1.5, courseName: '' }))).toBe('未命名课程')
  })

  it('aggregates notes by courseId, guards invalid viewCounts, and sorts by share and views', () => {
    const notes: NoteListItem[] = [
      makeNote({ id: 1, courseId: 2, courseName: '操作系统', viewCount: 100 }),
      makeNote({ id: 2, courseId: 1, courseName: '数据结构', viewCount: 20 }),
      makeNote({ id: 3, courseId: 1, courseName: '数据结构', viewCount: 30 }),
      makeNote({ id: 4, courseId: 1, courseName: '数据结构', viewCount: -5 }),
      makeNote({ id: 5, courseId: 3, courseName: '计算机网络', viewCount: 50 }),
      makeNote({ id: 6, courseId: 3, courseName: '计算机网络', viewCount: Number.NaN }),
      makeNote({ id: 7, courseId: 1.5, courseName: '无效小数课程', viewCount: 10 }),
    ]

    const stats = buildCourseStats(notes)
    expect(stats).toHaveLength(4)
    expect(stats.find((item) => item.courseId === 0)?.noteCount).toBe(1)

    const byShare = sortCourseStatsByShare(stats)
    expect(byShare.map((item) => item.courseId)).toEqual([1, 3, 2, 0])
    expect(byShare[0]).toEqual({
      courseId: 1,
      courseName: '数据结构',
      noteCount: 3,
      totalViews: 50,
    })

    const byViews = sortCourseStatsByViews(stats)
    expect(byViews.map((item) => item.courseId)).toEqual([2, 1, 3, 0])
    expect(byViews[0]?.totalViews).toBe(100)
  })

  it('truncates long course labels safely without splitting surrogate pairs', () => {
    expect(truncateCourseLabel('  操作系统  ')).toBe('操作系统')
    expect(truncateCourseLabel('计算机组成原理')).toBe('计算机组成原…')
    expect(truncateCourseLabel('🎓高等数学与线代', 6)).toBe('🎓高等数学与…')
    expect(truncateCourseLabel('   ')).toBe('未命名')
  })
})

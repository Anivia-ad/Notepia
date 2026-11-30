import type { NoteListItem } from '@/types/note'

export interface CourseStatItem {
  courseId: number
  courseName: string
  noteCount: number
  totalViews: number
}

function isValidCourseId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export function resolveCourseName(note: NoteListItem): string {
  const courseName = typeof note.courseName === 'string' ? note.courseName.trim() : ''
  if (courseName) {
    return courseName
  }

  return isValidCourseId(note.courseId) ? `课程 #${note.courseId}` : '未命名课程'
}

export function buildCourseStats(notes: NoteListItem[]): CourseStatItem[] {
  const courseMap = new Map<number, CourseStatItem>()

  for (const note of notes) {
    const safeCourseId = isValidCourseId(note.courseId) ? note.courseId : 0
    const safeViews =
      typeof note.viewCount === 'number' && Number.isFinite(note.viewCount)
        ? Math.max(0, note.viewCount)
        : 0
    const current = courseMap.get(safeCourseId)

    if (current) {
      current.noteCount += 1
      current.totalViews += safeViews
    } else {
      courseMap.set(safeCourseId, {
        courseId: safeCourseId,
        courseName: resolveCourseName(note),
        noteCount: 1,
        totalViews: safeViews,
      })
    }
  }

  return Array.from(courseMap.values())
}

export function sortCourseStatsByShare(stats: CourseStatItem[]): CourseStatItem[] {
  return [...stats].sort(
    (a, b) => b.noteCount - a.noteCount || b.totalViews - a.totalViews || a.courseId - b.courseId,
  )
}

export function sortCourseStatsByViews(stats: CourseStatItem[]): CourseStatItem[] {
  return [...stats].sort(
    (a, b) => b.totalViews - a.totalViews || b.noteCount - a.noteCount || a.courseId - b.courseId,
  )
}

export function truncateCourseLabel(courseName: string, maxChars = 6): string {
  const trimmed = courseName.trim()
  if (!trimmed) {
    return '未命名'
  }
  const chars = Array.from(trimmed)
  if (chars.length <= maxChars) {
    return trimmed
  }
  return `${chars.slice(0, maxChars).join('')}…`
}

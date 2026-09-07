import type { NoteListItem } from '@/types/note'

export interface CourseStatItem {
  courseId: number
  courseName: string
  noteCount: number
  totalViews: number
}

export function resolveCourseName(note: NoteListItem) {
  const courseName = note.courseName?.trim()

  if (courseName) {
    return courseName
  }

  return note.courseId > 0 ? `课程 #${note.courseId}` : '未命名课程'
}

export function buildCourseStats(notes: NoteListItem[]) {
  const courseMap = new Map<number, CourseStatItem>()

  for (const note of notes) {
    const current = courseMap.get(note.courseId)

    if (current) {
      current.noteCount += 1
      current.totalViews += note.viewCount
    } else {
      courseMap.set(note.courseId, {
        courseId: note.courseId,
        courseName: resolveCourseName(note),
        noteCount: 1,
        totalViews: note.viewCount,
      })
    }
  }

  return Array.from(courseMap.values())
}

export function sortCourseStatsByShare(stats: CourseStatItem[]) {
  return [...stats].sort((a, b) => b.noteCount - a.noteCount || b.totalViews - a.totalViews)
}

export function sortCourseStatsByViews(stats: CourseStatItem[]) {
  return [...stats].sort((a, b) => b.totalViews - a.totalViews || b.noteCount - a.noteCount)
}

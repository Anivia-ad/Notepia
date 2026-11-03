import type { NoteListItem } from '@/types/note'
import type { PageResult } from '@/types/pageResult'
import { del, get, post, put } from '@/utils/request'
import type {
  AdminCommentItem,
  AdminStats,
  AdminStatsContentHealth,
  AdminStatsTimelinePoint,
  AdminStatsTopUser,
  AdminTimelineRange,
} from '@/types/admin'
import type { Course } from '@/types/course'

export interface AdminListNoteParams {
  page?: number
  pageSize?: number
  courseId?: number
  username?: string
}

export interface AdminListCommentParams {
  page?: number
  pageSize?: number
  noteTitle?: string
}

export interface AdminListCourseParams {
  page?: number
  pageSize?: number
  name?: string
}

export interface AddCourseParams {
  name: string
  department: string
}

export const adminListNote = (params: AdminListNoteParams) =>
  get<PageResult<NoteListItem>>('/note', { params })

export const adminDeleteNote = (id: number) => del<void>(`/admin/note/${id}`)

export const getAdminStats = () => get<AdminStats>('/admin/stats')

export const getAdminStatsTimeline = (range: AdminTimelineRange) =>
  get<AdminStatsTimelinePoint[]>('/admin/stats/timeline', { params: { range } })

export const getAdminStatsTopUsers = (limit = 5) =>
  get<AdminStatsTopUser[]>('/admin/stats/top-users', { params: { limit } })

export const getAdminStatsContentHealth = () =>
  get<AdminStatsContentHealth>('/admin/stats/content-health')

export const adminListComment = (params: AdminListCommentParams) =>
  get<PageResult<AdminCommentItem>>('/admin/comment', { params })

export const adminListCommentNoteTitles = () => get<string[]>('/admin/comment/note-titles')

export const adminDeleteComment = (id: number) => del<void>(`/admin/comment/${id}`)

export const adminListCourse = (params: AdminListCourseParams) =>
  get<PageResult<Course>>('/admin/course', { params })

export const adminListCourseDepartments = () => get<string[]>('/admin/course/departments')

export const adminAddCourse = (data: AddCourseParams) => post<void>('/admin/course/add', data)

export const adminUpdateCourse = (id: number, data: AddCourseParams) =>
  put<void>(`/admin/course/${id}`, data)

export const adminDeleteCourse = (id: number) =>
  del<void>(`/admin/course/${id}`, { silentError: true })

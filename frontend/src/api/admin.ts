import type { NoteListItem } from '@/types/note'
import type { PageResult } from '@/types/pageResult'
import { del, get } from '@/utils/request'
import type { AdminCommentItem, AdminStats } from '@/types/admin'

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

export const adminListNote = (params: AdminListNoteParams) =>
  get<PageResult<NoteListItem>>('/note', { params })

export const adminDeleteNote = (id: number) => del<void>(`/admin/note/${id}`)

export const getAdminStats = () => get<AdminStats>('/admin/stats')

export const adminListComment = (params: AdminListCommentParams) =>
  get<PageResult<AdminCommentItem>>('/admin/comment', { params })

export const adminListCommentNoteTitles = () => get<string[]>('/admin/comment/note-titles')

export const adminDeleteComment = (id: number) => del<void>(`/admin/comment/${id}`)

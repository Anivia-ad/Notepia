import type { NoteListItem } from '@/types/note'
import type { PageResult } from '@/types/pageResult'
import type { AdminStats } from '@/types/admin'
import { del, get } from '@/utils/request'

export interface AdminListNoteParams {
  page?: number
  pageSize?: number
  courseId?: number
  username?: string
}

export const adminListNote = (params: AdminListNoteParams) =>
  get<PageResult<NoteListItem>>('/note', { params })

export const adminDeleteNote = (id: number) => del<void>(`/admin/note/${id}`)

export const getAdminStats = () => get<AdminStats>('/admin/stats')

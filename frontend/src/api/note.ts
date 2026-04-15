import type { NoteDetail, NoteListItem } from '@/types/note'
import type { PageResult } from '@/types/pageResult'
import { get } from '@/utils/request'

export interface ListNoteParams {
  page?: number
  pageSize?: number
  courseId?: number
}

export const listNote = (params: ListNoteParams) =>
  get<PageResult<NoteListItem>>('/note', { params })

export const getNoteDetail = (id: number) => get<NoteDetail>(`/note/${id}`)

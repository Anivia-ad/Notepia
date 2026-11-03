import type {
  NoteDetail,
  NoteListItem,
  NoteSearchItem,
  NoteCreateRequest,
  NoteCreateResponse,
  NoteUpdateRequest,
} from '@/types/note'
import type { PageResult } from '@/types/pageResult'
import { get, post, put, del } from '@/utils/request'

export interface ListNoteParams {
  page?: number
  pageSize?: number
  courseId?: number
}

export interface SearchNoteParams {
  keyword: string
  page?: number
  pageSize?: number
}

export const listNote = (params: ListNoteParams) =>
  get<PageResult<NoteListItem>>('/note', { params })

export const searchNote = (params: SearchNoteParams) =>
  get<PageResult<NoteSearchItem>>('/note/search', { params })

export const getNoteDetail = (id: number) => get<NoteDetail>(`/note/${id}`)

export const createNote = (data: NoteCreateRequest) =>
  post<NoteCreateResponse, NoteCreateRequest>('/user/note', data)

export const getNoteEditDetail = (id: number) => get<NoteDetail>(`/user/note/${id}/edit`)

export const updateNote = (id: number, data: NoteUpdateRequest) => put(`/user/note/${id}`, data)

export const deleteNote = (id: number) => del<void>(`/user/note/${id}`)

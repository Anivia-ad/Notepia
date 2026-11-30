import type {
  NoteCreateRequest,
  NoteCreateResponse,
  NoteDetail,
  NoteUpdateRequest,
} from '@/types/note'
import { get, post, put, type RequestConfig } from '@/utils/request'

export function createNote(
  data: NoteCreateRequest,
  config?: RequestConfig,
): Promise<NoteCreateResponse> {
  return post<NoteCreateResponse, NoteCreateRequest>('/user/note', data, config)
}

export function getNoteEditDetail(id: number, config?: RequestConfig): Promise<NoteDetail> {
  return get<NoteDetail>(`/user/note/${id}/edit`, config)
}

export function updateNote(
  id: number,
  data: NoteUpdateRequest,
  config?: RequestConfig,
): Promise<void> {
  return put<void, NoteUpdateRequest>(`/user/note/${id}`, data, config)
}

import type { NoteDetail, NoteListItem, NoteSearchItem, NoteSort } from '@/types/note'
import type { PageResult } from '@/types/pageResult'
import { del, get, type QueryParamValue, type RequestConfig } from '@/utils/request'

export interface ListNoteParams {
  page?: number
  pageSize?: number
  courseId?: number
  sort?: NoteSort
}

export interface SearchNoteParams {
  keyword: string
  page?: number
  pageSize?: number
  courseId?: number
  sort?: NoteSort
}

function compactQueryParams(
  params: Record<string, QueryParamValue>,
): Record<string, QueryParamValue> {
  const compacted: Record<string, QueryParamValue> = {}
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      compacted[key] = value
    }
  }
  return compacted
}

export function listNote(
  params: ListNoteParams = {},
  config?: RequestConfig,
): Promise<PageResult<NoteListItem>> {
  const query = compactQueryParams({
    page: params.page,
    pageSize: params.pageSize,
    courseId: params.courseId,
    sort: params.sort,
  })
  return get<PageResult<NoteListItem>>('/note', {
    ...config,
    params: { ...config?.params, ...query },
  })
}

export function searchNote(
  params: SearchNoteParams,
  config?: RequestConfig,
): Promise<PageResult<NoteSearchItem>> {
  const trimmedKeyword = params.keyword.trim()
  if (!trimmedKeyword) {
    return Promise.resolve({ total: 0, rows: [] })
  }

  const query = compactQueryParams({
    keyword: trimmedKeyword,
    page: params.page,
    pageSize: params.pageSize,
    courseId: params.courseId,
    sort: params.sort,
  })
  return get<PageResult<NoteSearchItem>>('/note/search', {
    ...config,
    params: { ...config?.params, ...query },
  })
}

export function getNoteDetail(id: number, config?: RequestConfig): Promise<NoteDetail> {
  return get<NoteDetail>(`/note/${id}`, config)
}

export function deleteNote(id: number, config?: RequestConfig): Promise<void> {
  return del<void>(`/user/note/${id}`, config)
}

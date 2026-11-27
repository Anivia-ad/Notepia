import type { CommentCreateRequest, CommentItem } from '@/types/comment'
import { get, post, type RequestConfig } from '@/utils/request'

export function getNoteComments(noteId: number, config?: RequestConfig): Promise<CommentItem[]> {
  return get<CommentItem[]>(`/note/${noteId}/comments`, config)
}

export function createComment(
  data: CommentCreateRequest,
  config?: RequestConfig,
): Promise<CommentItem> {
  return post<CommentItem, CommentCreateRequest>('/user/comments', data, config)
}
